import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import {
  ConversationStatus,
  IdentityKind,
  IntegrationEvent,
  IntegrationSource,
  Lead,
  LeadChannel,
  LeadStage,
  MessageDirection,
  MessageSender,
  Prisma,
  SocialPlatform,
  WhatsappLine,
  WhatsappLineCode,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { N8nClientService } from '../integrations/n8n/n8n-client.service';
import { InboundQueueService } from '../internal/inbound-queue.service';
import { AlertRepliesService } from './alert-replies.service';
import { CaptureCoreService } from './capture-core.service';
import { ClientFlowService } from './client-flow.service';
import { ContactGuardService } from './contact-guard.service';
import { KeywordMatcherService } from './keyword-matcher.service';
import { OutreachRepliesService } from './outreach-replies.service';
import { SHARED_POST_TYPE, SharedPostService } from './shared-post.service';
import { WhatsappLinesService } from './whatsapp-lines.service';
import type { ChatwootEventData } from './dto/chatwoot.dto';
import { toE164 } from './utils/phone';
import { findRefCode } from './utils/ref-code';

const STATUS: Record<string, ConversationStatus> = {
  open: ConversationStatus.OPEN,
  pending: ConversationStatus.PENDING,
  resolved: ConversationStatus.RESOLVED,
  snoozed: ConversationStatus.SNOOZED,
};

const HUMAN_LABEL = 'humano';

/**
 * ¿El bot queda pausado en una conversación de las bandejas de Meta?
 * - La etiqueta "humano" pausa cuando APARECE (la pone el asesor). Si el equipo
 *   reactiva el bot desde la plataforma, la etiqueta que ya estaba no lo vuelve a pausar; para pausarlo
 *   otra vez, se quita y se vuelve a poner, o se usa "Pausar asistente".
 * - Devuelta a "pending" o resuelta: el bot retoma (la próxima vez que el cliente escriba, responde).
 * - Cualquier otro estado (open, snoozed): sigue como estaba. Una pausa vigente se mantiene solo si un asesor
 *   respondió o la etiqueta sigue puesta. El estado "open" por sí solo NO pausa: Chatwoot crea las
 *   conversaciones abiertas cuando la bandeja no tiene bot, y las reabre así cuando el cliente vuelve a escribir.
 */
export function chatwootBotPaused(input: {
  labelPresent: boolean;
  /** La etiqueta ya estaba la última vez que se vio la conversación. */
  labelSeen: boolean;
  status: string | undefined;
  current: boolean;
  humanReplied: boolean;
}): boolean {
  if (input.labelPresent && !input.labelSeen) return true;
  if (input.status === 'pending' || input.status === 'resolved') return false;
  return input.current && (input.humanReplied || input.labelPresent);
}

/**
 * Eventos de Chatwoot (BRE-30, ya releídos en la API de Chatwoot por n8n).
 * - Bandejas de Meta (WhatsApp Cloud, Messenger, Instagram): conversación, mensajes, lead y bot.
 *   El bot responde salvo que la conversación tenga la etiqueta "humano" o que un asesor haya respondido
 *   en ella (ver chatwootBotPaused). Retoma al devolverla a "pending" o al resolverla.
 * - Bandejas espejo de Evolution (líneas ADMIN/ASESOR): si el asesor responde desde Chatwoot,
 *   se envía por Evolution (BRE-36 "send"). Lo publicado por el propio espejo se ignora (anti-bucle).
 */
@Injectable()
export class ChatwootProcessor implements OnModuleInit {
  private readonly logger = new Logger(ChatwootProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: InboundQueueService,
    private readonly lines: WhatsappLinesService,
    private readonly guard: ContactGuardService,
    private readonly core: CaptureCoreService,
    private readonly matcher: KeywordMatcherService,
    private readonly clientFlow: ClientFlowService,
    private readonly n8n: N8nClientService,
    private readonly alertReplies: AlertRepliesService,
    private readonly outreachReplies: OutreachRepliesService,
    private readonly sharedPosts: SharedPostService,
  ) {}

  onModuleInit(): void {
    this.queue.register(IntegrationSource.CHATWOOT, (event) => this.handle(event));
  }

  async handle(event: IntegrationEvent): Promise<void | 'IGNORED'> {
    const data = event.payload as unknown as ChatwootEventData;
    if (!data?.conversation?.id || !data.conversation.inboxId) return 'IGNORED';
    const line = await this.lines.byChatwootInbox(data.conversation.inboxId);

    // Bandeja espejo de una línea de Evolution
    if (line && line.provider === 'EVOLUTION') return this.handleMirrorInbox(line, data);

    const channel = this.channelOf(data.conversation.channelType, line);
    if (!channel) {
      // Sin línea asociada a la bandeja: el evento se descarta. Se avisa solo en mensajes (no en cambios de estado).
      if (data.event === 'message_created') {
        this.logger.warn(
          `Chatwoot: mensaje ${data.message?.id ?? '?'} de la bandeja ${data.conversation.inboxId} ignorado: ninguna línea de WhatsApp tiene ese ID de bandeja (Configuración → Líneas de WhatsApp).`,
        );
      }
      return 'IGNORED';
    }

    if (data.event === 'message_created') return this.handleMessage(channel, line, data);
    return this.handleConversationChange(data);
  }

  private channelOf(channelType: string | undefined, line: WhatsappLine | null): LeadChannel | null {
    if (line?.code === WhatsappLineCode.EMPRESA) return LeadChannel.WHATSAPP_CLOUD;
    switch (channelType) {
      case 'Channel::Whatsapp':
        return LeadChannel.WHATSAPP_CLOUD;
      case 'Channel::FacebookPage':
        return LeadChannel.MESSENGER;
      case 'Channel::Instagram':
        return LeadChannel.INSTAGRAM;
      case 'Channel::WebWidget':
        return LeadChannel.WEB_CHAT;
      default:
        return null;
    }
  }

  private identityFor(channel: LeadChannel, data: ChatwootEventData): { kind: IdentityKind; externalId: string } | null {
    const c = data.contact;
    if (!c) return null;
    if (channel === LeadChannel.WHATSAPP_CLOUD) {
      const phone = toE164(c.phone) ?? toE164(c.sourceId ? `+${c.sourceId}` : null);
      return phone ? { kind: IdentityKind.PHONE, externalId: phone } : null;
    }
    if (channel === LeadChannel.WEB_CHAT) {
      // El teléfono o el correo del formulario del chat NO identifican a la persona: cualquiera puede escribir
      // el número de otro y vería su historial. Se identifica al visitante por su sesión del chat (source_id).
      const visitor = c.sourceId || (c.id ? `cw-contact:${c.id}` : null);
      return visitor ? { kind: IdentityKind.WEB_VISITOR, externalId: String(visitor) } : null;
    }
    const id = c.sourceId || c.identifier;
    if (!id) return null;
    return {
      kind: channel === LeadChannel.INSTAGRAM ? IdentityKind.INSTAGRAM_IGSID : IdentityKind.MESSENGER_PSID,
      externalId: String(id),
    };
  }

  /**
   * Chat de la web: el nombre, teléfono y correo que el visitante dejó en el formulario del chat se guardan en el
   * lead (si aún no los tiene) para no volver a pedirlos. No se usan para unirlo con otros leads.
   */
  private webContactData(channel: LeadChannel, lead: Lead, data: ChatwootEventData): Prisma.LeadUpdateInput {
    if (channel !== LeadChannel.WEB_CHAT) return {};
    const out: Prisma.LeadUpdateInput = {};
    const phone = toE164(data.contact?.phone ?? null);
    const email = String(data.contact?.email ?? '').trim().toLowerCase();
    if (!lead.phone && phone) out.phone = phone;
    if (!lead.email && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) out.email = email;
    return out;
  }

  private async handleMessage(
    channel: LeadChannel,
    line: WhatsappLine | null,
    data: ChatwootEventData,
  ): Promise<void | 'IGNORED'> {
    const msg = data.message;
    if (!msg || msg.private || msg.messageType === 'activity') return 'IGNORED';
    const identityRef = this.identityFor(channel, data);
    if (!identityRef) {
      this.logger.warn(
        `Chatwoot: mensaje ${msg.id ?? '?'} de ${this.channelLabel(channel)} ignorado: el contacto ${data.contact?.id ?? '?'} no trae ` +
          (channel === LeadChannel.WHATSAPP_CLOUD ? 'teléfono' : 'sourceId (PSID/IGSID): revisa el nodo "Releer contacto" de BRE-30'),
      );
      return 'IGNORED';
    }

    const incoming = msg.messageType === 'incoming';
    if (incoming && identityRef.kind === IdentityKind.PHONE && (await this.guard.isBlacklisted(identityRef.externalId))) {
      return 'IGNORED';
    }

    const identity = await this.core.upsertIdentity({
      ...identityRef,
      displayName: incoming ? data.contact?.name ?? null : null,
    });
    if (data.contact?.id && identity.chatwootContactId !== data.contact.id) {
      await this.prisma.contactIdentity.update({ where: { id: identity.id }, data: { chatwootContactId: data.contact.id } });
    }

    let conversation = await this.core.upsertConversation({
      channel,
      externalThreadId: `cw:${data.conversation.id}`,
      lineCode: line?.code ?? null,
      chatwootConversationId: data.conversation.id,
      chatwootInboxId: data.conversation.inboxId,
    });

    const sentAt = this.toDate(msg.createdAt);
    const commentDmRef = incoming ? null : this.commentDmRef(channel, msg);
    const senderType = incoming
      ? MessageSender.CONTACT
      : msg.senderType === 'agent_bot' || commentDmRef
        ? MessageSender.BOT
        : MessageSender.AGENT;
    const content = (msg.content ?? '').trim() || msg.transcription?.trim() || this.attachmentLabel(msg) || null;
    const attachments = (msg.attachments ?? []).map((a) => ({
      type: a.fileType ?? 'file',
      url: a.dataUrl ?? null,
      transcription: msg.transcription ?? null,
    }));
    const { message, created } = await this.core.addMessage({
      conversationId: conversation.id,
      externalId: `cw:${msg.id}`,
      direction: incoming ? MessageDirection.IN : MessageDirection.OUT,
      senderType,
      content,
      attachments: attachments.length ? attachments : undefined,
      sentAt,
    });
    if (!created) return 'IGNORED';

    // Lead: el del código de referencia (une comentario de FB/IG/TikTok con este chat) o el de la persona.
    let lead: Lead;
    let leadCreated = false;
    const linked = await this.core.linkByRefCode(identity, incoming ? findRefCode(content) : commentDmRef, channel);
    const known = linked ?? (incoming ? null : await this.core.farewellLead(conversation, identity.id, sentAt));
    if (known) {
      lead = known;
    } else {
      const ensured = await this.core.ensureLead({
        identity,
        source: channel,
        stage: incoming ? LeadStage.NUEVO : LeadStage.CONTACTADO,
        assignedUserId: line?.ownerUserId ?? null,
        firstContactAt: sentAt,
      });
      lead = ensured.lead;
      leadCreated = ensured.created;
    }

    const leadUpdate: Prisma.LeadUpdateInput = {
      lastMessageAt: sentAt,
      chatwootConversationId: data.conversation.id,
      ...(incoming ? this.webContactData(channel, lead, data) : {}),
    };
    if (!incoming && senderType === MessageSender.AGENT && !lead.firstResponseAt) leadUpdate.firstResponseAt = sentAt;
    if (!incoming && senderType === MessageSender.BOT && !lead.firstResponseAt) leadUpdate.firstResponseAt = sentAt;

    // Publicación compartida (enlace, post o reel): manda sobre la propiedad anterior, porque ahora pregunta por esta.
    const shared = incoming
      ? await this.sharedPosts.identify({
          text: msg.content,
          attachments: msg.attachments?.map((a) => ({ fileType: a.fileType, url: a.dataUrl, title: a.title })),
        })
      : null;
    if (shared) {
      await this.prisma.message.update({
        where: { id: message.id },
        data: {
          attachments: [
            ...attachments,
            { type: SHARED_POST_TYPE, url: shared.url, title: shared.title, propertyId: shared.propertyId },
          ],
        },
      });
      await this.core.addEvent(
        lead.id,
        'publicacion_compartida',
        { url: shared.url, titulo: shared.title, propertyId: shared.propertyId, via: shared.via },
        'sistema',
      );
    }
    if (shared?.propertyId) {
      leadUpdate.property = { connect: { id: shared.propertyId } };
      if (shared.socialPostId) leadUpdate.socialPost = { connect: { id: shared.socialPostId } };
    } else if (incoming && !lead.propertyId && content) {
      const match = await this.matcher.matchWhatsApp({
        lineCode: line?.code ?? WhatsappLineCode.EMPRESA,
        text: [content, shared?.title].filter(Boolean).join(' '),
        referralSourceId: msg.referralSourceId,
      });
      if (match.propertyId) {
        leadUpdate.property = { connect: { id: match.propertyId } };
        if (match.socialPostId) leadUpdate.socialPost = { connect: { id: match.socialPostId } };
        await this.core.addEvent(lead.id, 'palabra_clave', match, 'sistema');
      } else if (!shared && (channel === LeadChannel.MESSENGER || channel === LeadChannel.INSTAGRAM)) {
        const platform = channel === LeadChannel.INSTAGRAM ? SocialPlatform.INSTAGRAM : SocialPlatform.FACEBOOK;
        const commented = await this.sharedPosts.fromRecentComment(platform, identityRef.externalId);
        if (commented?.propertyId) {
          leadUpdate.property = { connect: { id: commented.propertyId } };
          if (commented.socialPostId) leadUpdate.socialPost = { connect: { id: commented.socialPostId } };
          await this.core.addEvent(lead.id, 'publicacion_comentada', commented, 'sistema');
        }
      }
    }
    lead = await this.prisma.lead.update({ where: { id: lead.id }, data: leadUpdate });

    // Respuesta a un aviso de nueva propiedad (botones de la plantilla o texto libre en 7 días).
    if (incoming && channel === LeadChannel.WHATSAPP_CLOUD && identityRef.kind === IdentityKind.PHONE) {
      const reply = await this.alertReplies.onIncoming({
        phone: identityRef.externalId,
        content,
        lead,
        leadCreated,
        messageId: `cw:${msg.id}`,
      });
      // Botones del recordatorio de visita o del seguimiento (fase 8).
      const outreach = reply
        ? null
        : await this.outreachReplies.onIncoming({ phone: identityRef.externalId, content, lead, messageId: `cw:${msg.id}` });
      if (reply || outreach) lead = await this.prisma.lead.findUniqueOrThrow({ where: { id: lead.id } });
    }

    // Lead nuevo de alguien cuyo lead anterior se cerró: la pausa era de aquella atención.
    const resume = incoming && (await this.core.endsPauseOfClosedLead(conversation, lead.id));
    const paused = await this.isPausedByState(data, resume ? { ...conversation, botPaused: false } : conversation);
    const labelPresent = (data.conversation.labels ?? []).includes(HUMAN_LABEL);
    conversation = await this.prisma.conversation.update({
      where: { id: conversation.id },
      data: {
        leadId: lead.id,
        status: STATUS[data.conversation.status] ?? conversation.status,
        assigneeName: data.conversation.assigneeName ?? conversation.assigneeName,
        ...(incoming && !paused ? { botPaused: false } : {}),
        humanLabel: labelPresent,
      },
    });
    // Un humano respondió (no el bot) o apareció la etiqueta: el bot se pausa en esta conversación.
    if (senderType === MessageSender.AGENT) {
      await this.core.pauseConversation(conversation.id, lead.id, 'asesor_chatwoot');
      conversation = { ...conversation, botPaused: true };
    } else if (paused && !conversation.botPaused) {
      await this.core.pauseConversation(conversation.id, lead.id, 'etiqueta_humano');
      conversation = { ...conversation, botPaused: true };
    }

    if (leadCreated && incoming) {
      const who = identity.displayName || identity.externalId;
      await this.core.notifyOwnerOrAdmins(
        line?.ownerUserId,
        `Nuevo lead – ${this.channelLabel(channel)}`,
        `${who}: "${(content ?? '').slice(0, 120)}"`,
        lead,
        { push: true },
      );
    }

    if (incoming) await this.clientFlow.onIncoming({ line, conversation, lead });
  }

  /** Ver chatwootBotPaused. Solo consulta los mensajes cuando hace falta confirmar una pausa vigente. */
  private async isPausedByState(
    data: ChatwootEventData,
    conversation: { id: string; leadId: string | null; botPaused: boolean; humanLabel: boolean },
  ): Promise<boolean> {
    const labelPresent = (data.conversation.labels ?? []).includes(HUMAN_LABEL);
    const status = data.conversation.status;
    const current = conversation.botPaused;
    const needsCheck = current && !labelPresent && status !== 'pending' && status !== 'resolved';
    const humanReplied = needsCheck
      ? (await this.prisma.message.count({ where: { conversationId: conversation.id, senderType: MessageSender.AGENT } })) > 0
      : false;
    // Sin lead todavía (persona nueva, o un lead que se borró): la etiqueta que ya estaba en Chatwoot viene de
    // una atención anterior y no pausa al lead nuevo.
    const labelSeen = conversation.humanLabel || !conversation.leadId;
    return chatwootBotPaused({ labelPresent, labelSeen, status, current, humanReplied });
  }

  private async handleConversationChange(data: ChatwootEventData): Promise<void | 'IGNORED'> {
    const conversation = await this.prisma.conversation.findUnique({
      where: { chatwootConversationId: data.conversation.id },
    });
    if (!conversation) return 'IGNORED';
    const paused = await this.isPausedByState(data, conversation);
    await this.prisma.conversation.update({
      where: { id: conversation.id },
      data: {
        status: STATUS[data.conversation.status] ?? conversation.status,
        assigneeName: data.conversation.assigneeName ?? conversation.assigneeName,
        ...(paused ? {} : { botPaused: false }),
        humanLabel: (data.conversation.labels ?? []).includes(HUMAN_LABEL),
      },
    });
    // Aquí solo la etiqueta puede pausar a un asistente que estaba activo.
    if (paused) await this.core.pauseConversation(conversation.id, conversation.leadId, 'etiqueta_humano');
    // El bot retoma (pending, resuelta o sin motivo para seguir pausado): también a nivel de lead.
    // Solo al pasar de pausado a activo, para no registrar "bot_reactivado" en cada cambio de la conversación.
    if (conversation.botPaused && !paused && conversation.leadId) {
      await this.prisma.lead.update({ where: { id: conversation.leadId }, data: { botPaused: false } });
      await this.core.addEvent(conversation.leadId, 'bot_reactivado', { chatwoot: data.conversation.id }, 'sistema');
    }
  }

  /** Bandejas API "WhatsApp Asesor" / "WhatsApp Admin – clientes". */
  private async handleMirrorInbox(line: WhatsappLine, data: ChatwootEventData): Promise<void | 'IGNORED'> {
    const conversation = await this.prisma.conversation.findUnique({
      where: { chatwootConversationId: data.conversation.id },
      include: { lead: { include: { identity: true } } },
    });

    // En el espejo, el estado de Chatwoot no manda; solo la etiqueta "humano" pausa al bot, y solo cuando APARECE:
    // cada mensaje (también los del bot) genera una actualización, y la etiqueta que ya estaba no debe re-pausarlo.
    if (conversation) {
      const labelPresent = (data.conversation.labels ?? []).includes(HUMAN_LABEL);
      if (labelPresent !== conversation.humanLabel) {
        await this.prisma.conversation.update({ where: { id: conversation.id }, data: { humanLabel: labelPresent } });
        if (labelPresent) await this.core.pauseConversation(conversation.id, conversation.leadId, 'etiqueta_humano');
      }
    }
    if (data.event !== 'message_created') return 'IGNORED';

    const msg = data.message;
    const isHumanReply =
      msg &&
      msg.messageType === 'outgoing' &&
      !msg.private &&
      msg.senderType === 'user' &&
      !(msg.externalId ?? '').startsWith('evo:');
    if (!isHumanReply || !msg?.content?.trim()) {
      // Una respuesta saliente que NO se envía debe poder explicarse en el log (los espejos del bot y los
      // mensajes entrantes son descartes normales y no se avisan).
      if (msg?.messageType === 'outgoing' && !(msg.externalId ?? '').startsWith('evo:')) {
        const why = msg.private
          ? 'es una nota privada (usa "Responder", no "Nota privada")'
          : msg.senderType !== 'user'
            ? `el remitente es "${msg.senderType ?? 'desconocido'}" y se espera "user" (un agente humano)`
            : 'no tiene texto';
        this.logger.warn(`Chatwoot: respuesta ${msg.id} no enviada por WhatsApp: ${why}.`);
      }
      return 'IGNORED';
    }

    const phone =
      (conversation?.lead?.identity.kind === IdentityKind.PHONE ? conversation.lead.identity.externalId : null) ??
      toE164(data.contact?.phone);
    if (!phone || !line.evolutionInstance) {
      this.logger.warn(
        `Chatwoot: respuesta ${msg.id} no enviada: ${!phone ? 'no se encontró el teléfono del contacto' : `la línea ${line.code} no tiene instancia de Evolution`}.`,
      );
      return 'IGNORED';
    }

    const result = await this.n8n.call('bre-36-espejo-evolution', {
      action: 'send',
      instance: line.evolutionInstance,
      phone,
      text: msg.content.trim(),
      chatwootMessageId: msg.id,
      senderType: 'AGENT',
    });
    if (!result.ok) throw new Error(`No se pudo enviar por Evolution: ${result.error ?? result.status}`);
    this.logger.log(`Chatwoot: respuesta ${msg.id} enviada por WhatsApp (${line.evolutionInstance}) a ${phone.slice(0, 6)}***`);
    if (conversation) await this.core.pauseConversation(conversation.id, conversation.leadId, 'asesor_chatwoot');
  }

  /**
   * El DM automático que BRE-11 envía a quien comentó vuelve por Chatwoot como un mensaje de la página sin autor.
   * Su enlace de WhatsApp trae el ref del lead del comentario: une este chat con ese lead (y su propiedad), y evita
   * confundirlo con la respuesta de un asesor, que pausaría al bot.
   */
  private commentDmRef(channel: LeadChannel, msg: NonNullable<ChatwootEventData['message']>): string | null {
    if (channel !== LeadChannel.MESSENGER && channel !== LeadChannel.INSTAGRAM) return null;
    const text = msg.content ?? '';
    if (msg.senderType || !text.includes('wa.me/')) return null;
    return findRefCode(text.replace(/%20/g, ' '));
  }

  private toDate(value: number | string | undefined): Date {
    if (typeof value === 'number') return new Date(value * 1000);
    const d = value ? new Date(value) : new Date();
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }

  private attachmentLabel(msg: NonNullable<ChatwootEventData['message']>): string | null {
    const type = msg.attachments?.[0]?.fileType;
    return type ? `[${type}]` : null;
  }

  private channelLabel(channel: LeadChannel): string {
    return channel === LeadChannel.MESSENGER
      ? 'Messenger'
      : channel === LeadChannel.INSTAGRAM
        ? 'Instagram'
        : channel === LeadChannel.WEB_CHAT
          ? 'Chat de la web'
          : 'WhatsApp Empresa';
  }
}
