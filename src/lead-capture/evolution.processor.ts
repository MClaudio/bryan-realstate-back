import { Inject, Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import type Redis from 'ioredis';
import {
  IdentityKind,
  IntegrationEvent,
  IntegrationSource,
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
import { CaptureCoreService } from './capture-core.service';
import { REDIS_CLIENT } from '../redis/redis.module';
import { agentLockKey, ClientFlowService } from './client-flow.service';
import { ContactGuardService } from './contact-guard.service';
import { KeywordMatcherService } from './keyword-matcher.service';
import { WhatsappLinesService } from './whatsapp-lines.service';
import type { EvolutionMessageDataDto } from './dto/evolution.dto';
import { isGroupOrBroadcastJid, phoneFromJid, toE164 } from './utils/phone';
import { findRefCode } from './utils/ref-code';
import { SHARED_POST_TYPE, SharedPostService } from './shared-post.service';

export type EvolutionRoute = 'polo' | 'client' | 'ignored';

export interface RouteDecision {
  route: EvolutionRoute;
  reason?: string;
}

/** Retraso para mensajes propios (fromMe): da tiempo a que n8n registre los que envió el bot. */
export const FROM_ME_DELAY_MS = 4000;

/**
 * Mensajes de las 2 instancias de Evolution (líneas ADMIN y ASESOR).
 * - Línea ADMIN: SOLO Polo. Remitente ADMIN verificado → Polo (no se guarda: es uso interno);
 *   cualquier otro remitente se ignora (los clientes no se atienden por este número).
 * - Línea ASESOR: flujo de cliente: se guarda, se crea el lead, se refleja en Chatwoot y responde
 *   el agente por la misma línea.
 */
@Injectable()
export class EvolutionProcessor implements OnModuleInit {
  private readonly logger = new Logger(EvolutionProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: InboundQueueService,
    private readonly lines: WhatsappLinesService,
    private readonly guard: ContactGuardService,
    private readonly core: CaptureCoreService,
    private readonly matcher: KeywordMatcherService,
    private readonly clientFlow: ClientFlowService,
    private readonly n8n: N8nClientService,
    @Optional() @Inject(REDIS_CLIENT) private readonly redis?: Redis,
    /** Opcional: en pruebas unitarias no se inyecta. */
    @Optional() private readonly sharedPosts?: SharedPostService,
  ) {}

  /**
   * Mientras el agente IA responde, n8n envía todos sus mensajes por Evolution y recién después los
   * registra (`registerOutbound`). El eco `fromMe` de cada envío llega antes de ese registro y parecía
   * una respuesta del asesor: pausaba el bot solo. Se espera a que termine la respuesta (el lock del
   * dispatcher) para que el eco ya figure como duplicado. Tope: 130 s (TTL del lock + margen).
   */
  private async waitForBotDispatch(conversationId: string): Promise<void> {
    if (!this.redis) return;
    const key = agentLockKey(conversationId);
    const deadline = Date.now() + 130_000;
    let waited = false;
    try {
      while (Date.now() < deadline && (await this.redis.exists(key)) === 1) {
        waited = true;
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
      if (waited) await new Promise((resolve) => setTimeout(resolve, 1500));
    } catch (error) {
      this.logger.warn(`No se pudo consultar el lock del agente: ${error instanceof Error ? error.message : error}`);
    }
  }

  onModuleInit(): void {
    this.queue.register(IntegrationSource.EVOLUTION, (event) => this.handle(event));
  }

  resolvePhone(data: Pick<EvolutionMessageDataDto, 'phone' | 'remoteJid'>): string | null {
    return toE164(data.phone) ?? phoneFromJid(data.remoteJid);
  }

  /** Decisión síncrona (n8n la necesita para saber si continúa con Polo). */
  async decideRoute(data: EvolutionMessageDataDto): Promise<RouteDecision> {
    const line = await this.lines.byInstance(data.instance);
    if (!line || !line.isActive) return { route: 'ignored', reason: 'linea_desconocida' };
    if (isGroupOrBroadcastJid(data.remoteJid)) return { route: 'ignored', reason: 'grupo_o_difusion' };
    const phone = this.resolvePhone(data);
    if (!phone) return { route: 'ignored', reason: 'sin_telefono' };

    // La línea ADMIN es SOLO para Polo: un ADMIN que escribe → Polo; todo lo demás
    // (respuestas de Polo, clientes u otros números) se ignora y no se atiende por aquí.
    if (line.code === WhatsappLineCode.ADMIN) {
      if (!data.fromMe && (await this.guard.isActiveAdmin(phone))) return { route: 'polo' };
      return { route: 'ignored', reason: data.fromMe ? 'respuesta_polo' : 'linea_solo_admin' };
    }
    if (!data.fromMe && (await this.guard.isBlacklisted(phone))) {
      return { route: 'ignored', reason: 'lista_negra' };
    }
    return { route: 'client' };
  }

  /** Procesa un evento de cliente ya guardado en integration_events. */
  async handle(event: IntegrationEvent): Promise<void | 'IGNORED'> {
    const data = event.payload as unknown as EvolutionMessageDataDto;
    const line = await this.lines.byInstance(data.instance);
    const phone = this.resolvePhone(data);
    if (!line || !phone) return 'IGNORED';

    const isImport = data.import === true;
    const channel =
      line.code === WhatsappLineCode.ADMIN
        ? LeadChannel.WHATSAPP_ADMIN
        : line.code === WhatsappLineCode.ASESOR
          ? LeadChannel.WHATSAPP_ASESOR
          : LeadChannel.WHATSAPP_CLOUD;
    const sentAt = new Date((data.timestamp || Math.floor(Date.now() / 1000)) * 1000);

    const identity = await this.core.upsertIdentity({
      kind: IdentityKind.PHONE,
      externalId: phone,
      displayName: data.fromMe ? null : data.pushName ?? null,
    });

    const conversation = await this.core.upsertConversation({
      channel,
      externalThreadId: `${data.instance}:${phone}`,
      lineCode: line.code,
      chatwootInboxId: line.chatwootInboxId,
    });

    // Eco de un envío del bot: se deja que el bot termine y registre sus mensajes antes de decidir si es un humano.
    if (data.fromMe && !isImport) await this.waitForBotDispatch(conversation.id);

    const content = this.messageContent(data);
    const { message, created } = await this.core.addMessage({
      conversationId: conversation.id,
      externalId: `evo:${data.instance}:${data.messageId}`,
      direction: data.fromMe ? MessageDirection.OUT : MessageDirection.IN,
      senderType: data.fromMe ? MessageSender.AGENT : MessageSender.CONTACT,
      content,
      attachments: data.mediaType
        ? ([{ type: data.mediaType, transcription: data.transcription ?? null }] as Prisma.InputJsonValue)
        : undefined,
      sentAt,
    });
    // Duplicado, o eco de un mensaje que el bot/Chatwoot ya registró al enviarlo.
    if (!created) return 'IGNORED';

    // Código de referencia (TK-/FB-/IG-…): une a quien comentó en redes con este chat.
    const linked =
      !data.fromMe && !isImport ? await this.core.linkByRefCode(identity, findRefCode(content), channel) : null;
    const known =
      linked ?? (data.fromMe && !isImport ? await this.core.farewellLead(conversation, identity.id, sentAt) : null);
    const ensured = known
      ? { lead: known, created: false }
      : await this.core.ensureLead({
          identity,
          source: channel,
          stage: data.fromMe || isImport ? LeadStage.CONTACTADO : LeadStage.NUEVO,
          assignedUserId: line.ownerUserId,
          firstContactAt: sentAt,
        });
    const { lead, created: leadCreated } = ensured;

    const leadUpdate: Prisma.LeadUpdateInput = { lastMessageAt: sentAt };
    if (data.fromMe && !lead.firstResponseAt) leadUpdate.firstResponseAt = sentAt;
    // El chat pasa al lead vigente: si el anterior se cerró (ganado o perdido), este es otro lead y el asistente retoma.
    if (!conversation.leadId || (!isImport && conversation.leadId !== lead.id)) {
      const resume = !data.fromMe && (await this.core.endsPauseOfClosedLead(conversation, lead.id));
      await this.prisma.conversation.update({
        where: { id: conversation.id },
        data: { lead: { connect: { id: lead.id } }, ...(resume ? { botPaused: false } : {}) },
      });
    }
    // El asesor escribió desde su celular: el humano tomó el control de esta conversación.
    if (data.fromMe && !isImport) {
      await this.core.pauseConversation(conversation.id, lead.id, 'asesor_whatsapp');
    }

    // Enlace de una publicación nuestra: manda sobre la propiedad anterior, porque ahora pregunta por esta.
    const shared =
      !data.fromMe && !isImport ? ((await this.sharedPosts?.identify({ text: data.text })) ?? null) : null;
    if (shared) {
      await this.prisma.message.update({
        where: { id: message.id },
        data: {
          attachments: [
            // La captura que acompaña al enlace se conserva: si no se identifica la publicación, la revisa una persona.
            ...(data.mediaType ? [{ type: data.mediaType, transcription: data.transcription ?? null }] : []),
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

    // Palabra clave / estado / anuncio / código: solo en mensajes del cliente y si aún no hay propiedad.
    if (shared?.propertyId) {
      leadUpdate.property = { connect: { id: shared.propertyId } };
      if (shared.socialPostId) leadUpdate.socialPost = { connect: { id: shared.socialPostId } };
    } else if (!data.fromMe && !lead.propertyId && content) {
      const match = await this.matcher.matchWhatsApp({
        lineCode: line.code,
        text: content,
        quotedStanzaId: data.quotedStanzaId,
      });
      if (match.propertyId) {
        leadUpdate.property = { connect: { id: match.propertyId } };
        if (match.socialPostId) leadUpdate.socialPost = { connect: { id: match.socialPostId } };
        await this.recordKeywordInteraction(data, phone, match, lead.id, sentAt);
        await this.core.addEvent(lead.id, 'palabra_clave', { ...match, line: line.code }, 'sistema');
      } else if (match.ambiguousPropertyIds.length) {
        await this.core.addEvent(
          lead.id,
          'palabra_clave_ambigua',
          { propertyIds: match.ambiguousPropertyIds, line: line.code },
          'sistema',
        );
      }
    }
    const updatedLead = await this.prisma.lead.update({ where: { id: lead.id }, data: leadUpdate });

    if (isImport) return;

    if (leadCreated && !data.fromMe) {
      const who = identity.displayName ? `${identity.displayName} (${phone})` : phone;
      await this.core.notifyOwnerOrAdmins(
        line.ownerUserId,
        `Nuevo lead – ${line.displayName}`,
        `${who} escribió por ${line.displayName}: "${(content ?? '').slice(0, 120)}"`,
        updatedLead,
        { push: true },
      );
    }

    const mirrored = this.queueMirror(line, conversation.id, identity.displayName, phone, message.id, {
      content,
      fromMe: data.fromMe,
      externalId: message.externalId,
      sentAt,
    });
    // En el primer contacto se espera la copia: la nota interna para el asesor necesita el chat de Chatwoot.
    if (!conversation.chatwootConversationId) await mirrored;

    if (!data.fromMe) {
      const freshConversation = await this.prisma.conversation.findUniqueOrThrow({
        where: { id: conversation.id },
      });
      await this.clientFlow.onIncoming({ line, conversation: freshConversation, lead: updatedLead });
    }
    await mirrored;
  }

  /**
   * Registra un mensaje que n8n envió por Evolution, para que el eco fromMe no pause al bot.
   * Si lo envió el bot, también se refleja en la bandeja de Chatwoot (el eco fromMe se descarta
   * por duplicado y por eso no lo refleja). Lo que responde un asesor desde Chatwoot NO se
   * refleja: ya nació ahí.
   */
  async registerOutbound(input: {
    instance: string;
    messageId: string;
    phone: string;
    text?: string;
    mediaType?: string;
    /** Texto para el espejo de Chatwoot en lugar de `text`; null = no reflejar. */
    mirrorText?: string | null;
    senderType: 'BOT' | 'AGENT';
    sentAt?: string;
  }): Promise<{ registered: boolean }> {
    const line = await this.lines.byInstance(input.instance);
    const phone = toE164(input.phone);
    if (!line || !phone) return { registered: false };
    const channel =
      line.code === WhatsappLineCode.ADMIN ? LeadChannel.WHATSAPP_ADMIN : LeadChannel.WHATSAPP_ASESOR;
    const conversation = await this.core.upsertConversation({
      channel,
      externalThreadId: `${input.instance}:${phone}`,
      lineCode: line.code,
    });
    const { message, created } = await this.core.addMessage({
      conversationId: conversation.id,
      externalId: `evo:${input.instance}:${input.messageId}`,
      direction: MessageDirection.OUT,
      senderType: input.senderType === 'BOT' ? MessageSender.BOT : MessageSender.AGENT,
      content: input.text ?? null,
      attachments: input.mediaType ? [{ type: input.mediaType }] : undefined,
      sentAt: input.sentAt ? new Date(input.sentAt) : new Date(),
    });
    // Estos envíos no pasan por handle() (su eco se descarta): sin esto, el lead seguiría "sin atender".
    if (created && conversation.leadId) {
      await this.prisma.lead.updateMany({
        where: { id: conversation.leadId, firstResponseAt: null },
        data: { firstResponseAt: message.sentAt },
      });
    }
    // AGENT solo llega de BRE-36: es lo que un asesor respondió desde Chatwoot.
    if (input.senderType === 'AGENT') {
      await this.core.pauseConversation(conversation.id, conversation.leadId, 'asesor_chatwoot');
    }
    if (created && input.senderType === 'BOT' && input.mirrorText !== null) {
      // Sin esperar: BRE-31 no envía el siguiente mensaje hasta recibir esta respuesta.
      void this.queueMirror(line, conversation.id, null, phone, message.id, {
        content: input.mirrorText ?? input.text ?? null,
        fromMe: true,
        externalId: message.externalId,
        sentAt: message.sentAt,
      });
    }
    return { registered: created };
  }

  private messageContent(data: EvolutionMessageDataDto): string | null {
    const text = (data.text ?? '').trim();
    if (text) return text;
    if (data.transcription) return data.transcription.trim();
    return data.mediaType ? `[${data.mediaType}]` : null;
  }

  private async recordKeywordInteraction(
    data: EvolutionMessageDataDto,
    phone: string,
    match: { propertyId: string | null; socialPostId: string | null; keyword: string | null },
    leadId: string,
    sentAt: Date,
  ): Promise<void> {
    try {
      await this.prisma.socialComment.create({
        data: {
          platform: SocialPlatform.WHATSAPP,
          externalCommentId: `${data.instance}:${data.messageId}`,
          externalPostId: data.quotedStanzaId ?? null,
          socialPostId: match.socialPostId,
          authorExternalId: phone,
          authorName: data.pushName ?? null,
          text: (data.text ?? '').slice(0, 2000),
          matchedKeyword: match.keyword,
          propertyId: match.propertyId,
          status: 'RECEIVED',
          leadId,
          commentedAt: sentAt,
        },
      });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) {
        throw error;
      }
    }
  }

  /** Copias en curso por conversación: van una detrás de otra para que en Chatwoot queden en orden. */
  private readonly mirrors = new Map<string, Promise<void>>();

  /** Agrega la copia a la fila de su conversación. La promesa nunca se rechaza: un fallo solo se registra. */
  private queueMirror(...args: Parameters<EvolutionProcessor['mirrorToChatwoot']>): Promise<void> {
    const conversationId = args[1];
    const next = (this.mirrors.get(conversationId) ?? Promise.resolve())
      .then(() => this.mirrorToChatwoot(...args))
      .catch((error: unknown) =>
        this.logger.warn(
          `No se pudo copiar a Chatwoot: ${error instanceof Error ? error.message : String(error)}`,
        ),
      )
      .finally(() => {
        if (this.mirrors.get(conversationId) === next) this.mirrors.delete(conversationId);
      });
    this.mirrors.set(conversationId, next);
    return next;
  }

  /** Espejo en la bandeja API de Chatwoot de la línea (BRE-36). */
  private async mirrorToChatwoot(
    line: WhatsappLine,
    conversationId: string,
    displayName: string | null,
    phone: string,
    messageId: string,
    message: { content: string | null; fromMe: boolean; externalId: string; sentAt: Date },
  ): Promise<void> {
    if (!line.chatwootInboxId || !this.n8n.enabled) return;
    const result = await this.n8n.call<{
      chatwootConversationId?: number;
      chatwootContactId?: number;
    }>('bre-36-espejo-evolution', {
      action: 'mirror',
      line: line.code,
      inboxId: line.chatwootInboxId,
      contact: { phone, name: displayName },
      message: {
        id: messageId,
        externalId: message.externalId,
        content: message.content,
        direction: message.fromMe ? 'outgoing' : 'incoming',
        sentAt: message.sentAt.toISOString(),
      },
    });
    const cwConversationId = Number(result.data?.chatwootConversationId);
    if (result.ok && Number.isInteger(cwConversationId) && cwConversationId > 0) {
      // Primera vez que se vincula: si en Chatwoot ya tenía la etiqueta "humano" (de una atención anterior), no
      // cuenta como nueva y no pausa. Si no la tenía, el siguiente evento de Chatwoot lo corrige.
      await this.prisma.conversation
        .updateMany({
          where: {
            id: conversationId,
            OR: [{ chatwootConversationId: null }, { chatwootConversationId: { not: cwConversationId } }],
          },
          data: { chatwootConversationId: cwConversationId, humanLabel: true },
        })
        .catch(() => undefined);
    }
    const cwContactId = Number(result.data?.chatwootContactId);
    if (result.ok && Number.isInteger(cwContactId) && cwContactId > 0) {
      await this.prisma.contactIdentity
        .update({
          where: { kind_externalId: { kind: IdentityKind.PHONE, externalId: phone } },
          data: { chatwootContactId: cwContactId },
        })
        .catch(() => undefined);
    }
  }
}
