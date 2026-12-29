import { Injectable, Logger } from '@nestjs/common';
import {
  ContactIdentity,
  Conversation,
  IdentityKind,
  Lead,
  LeadChannel,
  LeadStage,
  Message,
  MessageDirection,
  MessageSender,
  NotificationActionType,
  Prisma,
  UserType,
  WhatsappLineCode,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { phoneTail } from './utils/phone';
import { generateRefCode } from './utils/ref-code';

/** Etapas que cierran un lead: si la persona vuelve a escribir, se abre uno nuevo. */
export const CLOSED_STAGES: LeadStage[] = [LeadStage.GANADO, LeadStage.PERDIDO];

export interface UpsertIdentityInput {
  kind: IdentityKind;
  externalId: string;
  displayName?: string | null;
  username?: string | null;
}

export interface EnsureLeadInput {
  identity: ContactIdentity;
  source: LeadChannel;
  stage?: LeadStage;
  assignedUserId?: string | null;
  propertyId?: string | null;
  socialPostId?: string | null;
  firstContactAt?: Date;
}

export interface AddMessageInput {
  conversationId: string;
  externalId: string;
  direction: MessageDirection;
  senderType: MessageSender;
  content: string | null;
  attachments?: Prisma.InputJsonValue;
  sentAt: Date;
}

/** Por qué se pausó el asistente sin que nadie usara "Pausar asistente". Se muestra en el historial del lead. */
export type PauseReason =
  | 'asesor_chatwoot'
  | 'asesor_whatsapp'
  | 'etiqueta_humano'
  | 'quiere_vender'
  | 'oferta_concreta';

/** Traspasos que dejan al asistente en espera en todo el lead: los sigue solo una persona. */
export type HoldReason = Extract<
  PauseReason,
  'quiere_vender' | 'oferta_concreta'
>;

/** Tras cerrar un lead, lo que el equipo escriba en este plazo es la despedida: no abre otro lead. */
const FAREWELL_MS = 24 * 3600_000;

/** Operaciones comunes de captación: persona, lead, conversación y mensajes (todas idempotentes). */
@Injectable()
export class CaptureCoreService {
  private readonly logger = new Logger(CaptureCoreService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async upsertIdentity(input: UpsertIdentityInput): Promise<ContactIdentity> {
    const identity = await this.prisma.contactIdentity.upsert({
      where: { kind_externalId: { kind: input.kind, externalId: input.externalId } },
      create: {
        kind: input.kind,
        externalId: input.externalId,
        displayName: input.displayName ?? null,
        username: input.username ?? null,
      },
      update: {
        ...(input.displayName ? { displayName: input.displayName } : {}),
        ...(input.username ? { username: input.username } : {}),
      },
    });
    if (!identity.clientId && identity.kind === IdentityKind.PHONE) {
      return this.linkClientByPhone(identity);
    }
    return identity;
  }

  /** Une la identidad con un Client existente que tenga el mismo teléfono (últimos 9 dígitos). */
  private async linkClientByPhone(identity: ContactIdentity): Promise<ContactIdentity> {
    const tail = phoneTail(identity.externalId);
    if (tail.length < 9) return identity;
    const client = await this.prisma.client.findFirst({
      where: { phone: { endsWith: tail } },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });
    if (!client) return identity;
    return this.prisma.contactIdentity.update({
      where: { id: identity.id },
      data: { clientId: client.id },
    });
  }

  /** Lead abierto más reciente de la persona. */
  findOpenLead(identityId: string): Promise<Lead | null> {
    return this.prisma.lead.findFirst({
      where: { identityId, stage: { notIn: CLOSED_STAGES } },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Devuelve el lead abierto o crea uno nuevo. `created` indica si se creó ahora.
   *
   * Si la misma persona escribe dos mensajes seguidos, la cola los procesa en paralelo: sin protección, los
   * dos buscarían un lead abierto, no encontrarían ninguno y crearían uno cada uno (leads duplicados). Por eso
   * "buscar o crear" se hace dentro de una transacción con un bloqueo por persona: el segundo espera al primero
   * y encuentra el lead ya creado.
   */
  async ensureLead(input: EnsureLeadInput): Promise<{ lead: Lead; created: boolean }> {
    const identityId = input.identity.id;
    const result = await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`bre:lead:${identityId}`}))`;
        const existing = await tx.lead.findFirst({
          where: { identityId, stage: { notIn: CLOSED_STAGES } },
          orderBy: { createdAt: 'desc' },
        });
        if (existing) return { lead: existing, created: false };

        // El ref_code es único: se elige uno libre (la colisión es muy improbable) sin dejar la transacción.
        let refCode = generateRefCode(input.source);
        for (let attempt = 0; attempt < 5; attempt += 1) {
          if (!(await tx.lead.findUnique({ where: { refCode }, select: { id: true } }))) break;
          refCode = generateRefCode(input.source);
        }
        const lead = await tx.lead.create({
          data: {
            identityId,
            clientId: input.identity.clientId,
            source: input.source,
            stage: input.stage ?? LeadStage.NUEVO,
            refCode,
            assignedUserId: input.assignedUserId ?? null,
            propertyId: input.propertyId ?? null,
            socialPostId: input.socialPostId ?? null,
            firstContactAt: input.firstContactAt ?? new Date(),
            lastMessageAt: input.firstContactAt ?? new Date(),
          },
        });
        return { lead, created: true };
      },
      { timeout: 10_000 },
    );
    if (result.created) await this.addEvent(result.lead.id, 'lead_creado', { source: input.source }, 'sistema');
    return result;
  }

  /**
   * Si el texto trae un código de referencia (FB-/IG-/TK-/WA-XXXXX) de otro lead, une a esta persona
   * con ese lead (p. ej. alguien que comentó en TikTok y ahora escribe por WhatsApp).
   * - Si la persona no tiene lead abierto: el lead del ref pasa a esta identidad (el teléfono es la
   *   identidad más estable) y se devuelve.
   * - Si ya tiene uno abierto: se le copian la propiedad y la publicación del ref, y se devuelve null.
   */
  async linkByRefCode(identity: ContactIdentity, refCode: string | null, channel: LeadChannel): Promise<Lead | null> {
    if (!refCode) return null;
    const refLead = await this.prisma.lead.findUnique({ where: { refCode } });
    if (!refLead || refLead.identityId === identity.id) return null;
    const open = await this.findOpenLead(identity.id);
    if (!open) {
      const lead = await this.prisma.lead.update({
        where: { id: refLead.id },
        data: {
          identityId: identity.id,
          ...(identity.clientId && !refLead.clientId ? { clientId: identity.clientId } : {}),
        },
      });
      await this.addEvent(lead.id, 'enlace_ref', { ref: refCode, canal: channel }, 'sistema');
      return lead;
    }
    await this.prisma.lead.update({
      where: { id: open.id },
      data: {
        propertyId: open.propertyId ?? refLead.propertyId,
        socialPostId: open.socialPostId ?? refLead.socialPostId,
      },
    });
    await this.addEvent(open.id, 'enlace_ref', { ref: refCode, leadOrigen: refLead.id, canal: channel }, 'sistema');
    return null;
  }

  /**
   * Lead ya cerrado (GANADO/PERDIDO) al que pertenece un mensaje del equipo escrito al despedirse ("gracias por su
   * compra"). Sin esto, la despedida abriría un lead nuevo y dejaría callado al asistente cuando el cliente vuelva.
   * null si no está cerrado, si pasó el plazo o si la persona ya tiene otro lead abierto.
   */
  async farewellLead(conversation: { leadId: string | null }, identityId: string, sentAt: Date): Promise<Lead | null> {
    if (!conversation.leadId) return null;
    const lead = await this.prisma.lead.findUnique({ where: { id: conversation.leadId } });
    if (!lead || !CLOSED_STAGES.includes(lead.stage)) return null;
    const closedAt = await this.closedAt(lead.id);
    if (!closedAt || sentAt.getTime() > closedAt.getTime() + FAREWELL_MS) return null;
    return (await this.findOpenLead(identityId)) ? null : lead;
  }

  /**
   * El cliente vuelve a escribir y el chat venía de un lead cerrado: ¿se quita la pausa de esa atención anterior?
   * Sí, salvo que un asesor haya retomado el chat por su cuenta después de la despedida.
   */
  async endsPauseOfClosedLead(
    conversation: { id: string; leadId: string | null; botPaused: boolean },
    leadId: string,
  ): Promise<boolean> {
    if (!conversation.botPaused || !conversation.leadId || conversation.leadId === leadId) return false;
    const previous = await this.prisma.lead.findUnique({ where: { id: conversation.leadId }, select: { stage: true } });
    if (!previous || !CLOSED_STAGES.includes(previous.stage)) return false;
    const closedAt = await this.closedAt(conversation.leadId);
    if (!closedAt) return true;
    const resumed = await this.prisma.message.count({
      where: {
        conversationId: conversation.id,
        senderType: MessageSender.AGENT,
        sentAt: { gt: new Date(closedAt.getTime() + FAREWELL_MS) },
      },
    });
    return resumed === 0;
  }

  /** Último cambio de etapa: en un lead cerrado, cuándo se cerró. */
  private async closedAt(leadId: string): Promise<Date | null> {
    const event = await this.prisma.leadEvent.findFirst({
      where: { leadId, type: 'etapa' },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    return event?.createdAt ?? null;
  }

  addEvent(leadId: string, type: string, detail: unknown, actor: string) {
    return this.prisma.leadEvent.create({
      data: {
        leadId,
        type,
        detail: (detail as Prisma.InputJsonValue) ?? undefined,
        actor,
      },
    });
  }

  /**
   * Pausa al asistente en una conversación y lo deja escrito en el historial del lead. Si ya estaba pausada no
   * hace nada, así que varios mensajes seguidos de un asesor dejan un solo evento.
   */
  async pauseConversation(
    conversationId: string,
    leadId: string | null,
    motivo: PauseReason,
  ): Promise<boolean> {
    const { count } = await this.prisma.conversation.updateMany({
      where: { id: conversationId, botPaused: false },
      data: { botPaused: true },
    });
    if (!count) return false;
    if (leadId)
      await this.addEvent(leadId, 'bot_pausado', { motivo }, 'sistema');
    return true;
  }

  /**
   * Pausa al asistente en todo el lead, como "Pausar asistente". A diferencia de la pausa de una conversación, no la
   * quita un cambio de estado en Chatwoot (el traspaso abre la conversación) antes de que responda un asesor.
   */
  async pauseLead(leadId: string, motivo: PauseReason): Promise<boolean> {
    const { count } = await this.prisma.lead.updateMany({
      where: { id: leadId, botPaused: false },
      data: { botPaused: true },
    });
    if (!count) return false;
    await this.addEvent(leadId, 'bot_pausado', { motivo }, 'sistema');
    return true;
  }

  async upsertConversation(input: {
    channel: LeadChannel;
    externalThreadId: string;
    lineCode?: WhatsappLineCode | null;
    leadId?: string | null;
    chatwootConversationId?: number | null;
    chatwootInboxId?: number | null;
  }): Promise<Conversation> {
    return this.prisma.conversation.upsert({
      where: {
        channel_externalThreadId: {
          channel: input.channel,
          externalThreadId: input.externalThreadId,
        },
      },
      create: {
        channel: input.channel,
        externalThreadId: input.externalThreadId,
        lineCode: input.lineCode ?? null,
        leadId: input.leadId ?? null,
        chatwootConversationId: input.chatwootConversationId ?? null,
        chatwootInboxId: input.chatwootInboxId ?? null,
      },
      update: {
        ...(input.leadId ? { leadId: input.leadId } : {}),
        ...(input.chatwootConversationId
          ? { chatwootConversationId: input.chatwootConversationId }
          : {}),
        ...(input.chatwootInboxId ? { chatwootInboxId: input.chatwootInboxId } : {}),
      },
    });
  }

  /** Inserta el mensaje una sola vez por externalId (anti-duplicados y anti-eco). */
  async addMessage(
    input: AddMessageInput,
  ): Promise<{ message: Message; created: boolean }> {
    const existing = await this.prisma.message.findUnique({
      where: { externalId: input.externalId },
    });
    if (existing) return { message: existing, created: false };
    try {
      const message = await this.prisma.message.create({ data: input });
      await this.prisma.conversation.update({
        where: { id: input.conversationId },
        data: { lastMessageAt: input.sentAt },
      });
      return { message, created: true };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const message = await this.prisma.message.findUniqueOrThrow({
          where: { externalId: input.externalId },
        });
        return { message, created: false };
      }
      throw error;
    }
  }

  /**
   * Avisa al dueño de la línea; si no tiene, a los ADMIN activos.
   * opts.push: también como notificación del navegador, solo si va a un asesor concreto (lead asignado).
   */
  async notifyOwnerOrAdmins(
    ownerUserId: string | null | undefined,
    title: string,
    message: string,
    lead: Lead,
    opts: { push?: boolean } = {},
  ): Promise<boolean> {
    let delivered = false;
    const recipients = ownerUserId
      ? [ownerUserId]
      : (
          await this.prisma.user.findMany({
            where: { type: UserType.ADMIN, isActive: true },
            select: { id: true },
          })
        ).map((u) => u.id);
    for (const userId of recipients) {
      try {
        await this.notifications.createForUser({
          userId,
          title,
          message,
          path: `/admin/leads/${lead.id}`,
          actionType: NotificationActionType.NAVIGATE,
          entityType: 'lead',
          entityId: lead.id,
          push: !!opts.push && !!ownerUserId,
        });
        delivered = true;
      } catch (error) {
        this.logger.warn(
          `No se pudo notificar a ${userId}: ${error instanceof Error ? error.message : error}`,
        );
      }
    }
    return delivered;
  }

  /**
   * Cambio de etapa de un lead: avisa (también por el navegador) al asesor del lead o, si no tiene, a los ADMIN
   * activos. Nunca a quien hizo el cambio (actorUserId; null = el asistente, el cliente o el sistema).
   */
  async notifyStageChange(
    lead: { id: string; refCode: string; firstName: string | null; lastName?: string | null; assignedUserId: string | null },
    from: LeadStage,
    to: LeadStage,
    actorUserId: string | null,
    reason?: string | null,
  ): Promise<void> {
    if (from === to) return;
    const recipients = (
      lead.assignedUserId
        ? [lead.assignedUserId]
        : (await this.prisma.user.findMany({ where: { type: UserType.ADMIN, isActive: true }, select: { id: true } })).map((u) => u.id)
    ).filter((id) => id !== actorUserId);
    const who = [lead.firstName, lead.lastName].filter(Boolean).join(' ') || lead.refCode;
    for (const userId of recipients) {
      try {
        await this.notifications.createForUser({
          userId,
          title: `Lead ${who}: ${STAGE_LABEL[to]}`,
          message: `Pasó de ${STAGE_LABEL[from]} a ${STAGE_LABEL[to]}${reason ? ` (${reason})` : ''}.`,
          path: `/admin/leads/${lead.id}`,
          actionType: NotificationActionType.NAVIGATE,
          entityType: 'lead',
          entityId: lead.id,
          push: true,
        });
      } catch (error) {
        this.logger.warn(`No se pudo notificar el cambio de etapa a ${userId}: ${error instanceof Error ? error.message : error}`);
      }
    }
  }
}

/** Nombre de cada etapa (igual que frontend/src/utils/leadLabels.ts). */
export const STAGE_LABEL: Record<LeadStage, string> = {
  NUEVO: 'Nuevo',
  CONTACTADO: 'Contactado',
  INTERESADO: 'Interesado',
  CITA_AGENDADA: 'Cita agendada',
  VISITA_REALIZADA: 'Visita realizada',
  NEGOCIACION: 'Negociación',
  GANADO: 'Ganado',
  PERDIDO: 'Perdido',
};
