import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  IdentityKind,
  LeadStage,
  NotificationActionType,
  Prisma,
  WhatsappLineCode,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ClientsService } from '../clients/clients.service';
import { NotificationsService } from '../notifications/notifications.service';
import { N8nClientService } from '../integrations/n8n/n8n-client.service';
import {
  CLOSED_STAGES,
  CaptureCoreService,
} from '../lead-capture/capture-core.service';
import {
  ClientProfile,
  renderProfile,
  upsertAssistantBlock,
} from '../agent/client-profile';
import type { CreateClientDto } from '../clients/dto/create-client.dto';
import { ConvertLeadDto, ListLeadsQuery, UpdateLeadDto } from './dto/leads.dto';
import { humanQueueRows, humanQueueState } from './human-queue';
import { LeadAttention, leadsNeedingAttention } from './lead-attention';

const ANSWERED_LIMIT = 100;
const CHATWOOT_DELETE_TIMEOUT_MS = 30_000;

const LIST_INCLUDE = {
  identity: {
    select: { kind: true, externalId: true, displayName: true, username: true },
  },
  client: {
    select: { id: true, firstName: true, lastName: true, phone: true },
  },
  property: { select: { id: true, code: true } },
  assignedUser: { select: { id: true, firstName: true, lastName: true } },
  socialPost: { select: { id: true, platform: true, permalink: true } },
} satisfies Prisma.LeadInclude;

/** Gestión del embudo de captación (módulo "Leads"). */
@Injectable()
export class LeadsService {
  private readonly logger = new Logger(LeadsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly clients: ClientsService,
    private readonly notifications: NotificationsService,
    private readonly core: CaptureCoreService,
    private readonly n8n: N8nClientService,
  ) {}

  /** `attention`: hace falta solo si el filtro "Sin atender" está puesto. */
  private where(
    q: ListLeadsQuery,
    attention?: Map<string, LeadAttention>,
  ): Prisma.LeadWhereInput {
    const text = q.q?.trim();
    const digits = text?.replace(/\D/g, '');
    return {
      ...(q.stage ? { stage: q.stage } : {}),
      ...(q.source ? { source: q.source } : {}),
      ...(q.propertyId ? { propertyId: q.propertyId } : {}),
      ...(q.assignedUserId === 'none'
        ? { assignedUserId: null }
        : q.assignedUserId
          ? { assignedUserId: q.assignedUserId }
          : {}),
      ...(q.from || q.to
        ? {
            firstContactAt: {
              ...(q.from ? { gte: new Date(q.from) } : {}),
              ...(q.to ? { lte: new Date(q.to) } : {}),
            },
          }
        : {}),
      ...(q.unattended === 'true'
        ? { id: { in: [...(attention?.keys() ?? [])] } }
        : {}),
      ...(text
        ? {
            OR: [
              { refCode: { contains: text, mode: 'insensitive' } },
              { firstName: { contains: text, mode: 'insensitive' } },
              { lastName: { contains: text, mode: 'insensitive' } },
              { email: { contains: text, mode: 'insensitive' } },
              {
                identity: {
                  displayName: { contains: text, mode: 'insensitive' },
                },
              },
              ...(digits && digits.length >= 4
                ? [{ identity: { externalId: { contains: digits } } }]
                : []),
              { property: { code: { contains: text, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
  }

  async list(q: ListLeadsQuery) {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 50;
    const attention = await leadsNeedingAttention(this.prisma);
    const where = this.where(q, attention);
    const [total, rows] = await Promise.all([
      this.prisma.lead.count({ where }),
      this.prisma.lead.findMany({
        where,
        include: {
          ...LIST_INCLUDE,
          conversations: {
            where: { botPaused: true },
            select: { assigneeName: true },
            orderBy: { lastMessageAt: { sort: 'desc', nulls: 'last' } },
            take: 1,
          },
        },
        orderBy: [
          { lastMessageAt: { sort: 'desc', nulls: 'last' } },
          { createdAt: 'desc' },
        ],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    // Último mensaje de cada lead (vista previa)
    const last = rows.length
      ? await this.prisma.message.findMany({
          where: { conversation: { leadId: { in: rows.map((r) => r.id) } } },
          orderBy: { sentAt: 'desc' },
          distinct: ['conversationId'],
          select: {
            content: true,
            direction: true,
            sentAt: true,
            conversation: { select: { leadId: true } },
          },
        })
      : [];
    return {
      total,
      page,
      pageSize,
      items: rows.map(({ conversations, ...r }) => {
        const msg = last
          .filter((m) => m.conversation.leadId === r.id)
          .sort((a, b) => +b.sentAt - +a.sentAt)[0];
        return {
          ...r,
          // Lo habitual es que la pausa esté en la conversación (un asesor respondió), no en el lead.
          botPaused: r.botPaused || conversations.length > 0,
          // Quién lleva el chat: el asignado en Chatwoot o, si no hay, el asesor del lead.
          advisorName:
            conversations[0]?.assigneeName?.trim() ||
            r.assignedUser?.firstName ||
            null,
          displayName: this.displayName(r),
          lastMessage: msg
            ? {
                content: msg.content?.slice(0, 140) ?? null,
                direction: msg.direction,
                sentAt: msg.sentAt,
              }
            : null,
          attention: attention.get(r.id) ?? null,
          unattended: attention.has(r.id),
        };
      }),
    };
  }

  /**
   * Chats que lleva un asesor: los pendientes de contestar y los ya contestados. Usa los mismos filtros que
   * la lista. En los pendientes va primero el mensaje más reciente del cliente.
   */
  async humanQueue(q: ListLeadsQuery) {
    const states = new Map(
      (await humanQueueRows(this.prisma)).map((row) => [
        row.leadId,
        { row, ...humanQueueState(row) },
      ]),
    );
    const [leads, chatwootBase, attention] = await Promise.all([
      this.prisma.lead.findMany({
        where: {
          AND: [
            this.where({ ...q, unattended: undefined }),
            { id: { in: [...states.keys()] } },
          ],
        },
        include: LIST_INCLUDE,
      }),
      this.chatwootBase(),
      leadsNeedingAttention(this.prisma),
    ]);
    const all = leads
      .map((lead) => ({ lead, ...states.get(lead.id)! }))
      .sort(
        (a, b) =>
          +(b.row.lastClientAt ?? b.lead.lastMessageAt ?? 0) -
          +(a.row.lastClientAt ?? a.lead.lastMessageAt ?? 0),
      );
    const pending = all.filter((x) => x.pending);
    const answered = all.filter((x) => !x.pending && x.row.paused);

    const waiting = pending
      .filter((x) => x.awaitingHandoff)
      .map((x) => x.lead.id);
    const handoffs = waiting.length
      ? await this.prisma.leadEvent.findMany({
          where: { leadId: { in: waiting }, type: 'traspaso' },
          orderBy: { createdAt: 'desc' },
          distinct: ['leadId'],
          select: { leadId: true, detail: true },
        })
      : [];

    const toItem = ({ lead, row, waitingSince }: (typeof all)[number]) => {
      const detail = handoffs.find((h) => h.leadId === lead.id)?.detail as {
        motivo?: string;
        resumen?: string;
        pregunta?: string | null;
      } | null;
      return {
        id: lead.id,
        refCode: lead.refCode,
        stage: lead.stage,
        displayName: this.displayName(lead),
        property: lead.property,
        assignedUser: lead.assignedUser,
        channel: row.channel ?? lead.source,
        botPaused: row.paused,
        waitingSince,
        attention: attention.get(lead.id) ?? null,
        clientMessage: row.clientMessage,
        lastClientAt: row.lastClientAt,
        handoff: detail
          ? {
              reason: detail.motivo ?? null,
              summary: detail.resumen ?? null,
              question: detail.pregunta ?? null,
            }
          : null,
        chatwootUrl: this.chatwootUrl(chatwootBase, row.chatwootConversationId),
      };
    };
    return {
      pendingCount: pending.length,
      answeredCount: answered.length,
      /** Chats del equipo que llevan más de 2 horas quietos, contestados o no. */
      attentionCount: [...pending, ...answered].filter((x) =>
        attention.has(x.lead.id),
      ).length,
      pending: pending.map(toItem),
      answered: answered.slice(0, ANSWERED_LIMIT).map(toItem),
    };
  }

  private async chatwootBase(): Promise<string | null> {
    const settings = await this.prisma.leadCaptureSettings.findFirst({
      select: { chatwootBaseUrl: true, chatwootAccountId: true },
    });
    return settings?.chatwootBaseUrl && settings.chatwootAccountId
      ? `${settings.chatwootBaseUrl.replace(/\/+$/, '')}/app/accounts/${settings.chatwootAccountId}/conversations/`
      : null;
  }

  private chatwootUrl(base: string | null, conversationId: number | null) {
    return base && conversationId ? `${base}${conversationId}` : null;
  }

  async detail(id: string) {
    const lead = await this.prisma.lead.findUnique({
      where: { id },
      include: {
        ...LIST_INCLUDE,
        client: true,
        property: {
          select: {
            id: true,
            code: true,
            address: true,
            propertyType: true,
            referenceSector: true,
            price: true,
            city: { select: { name: true } },
          },
        },
        events: { orderBy: { createdAt: 'desc' }, take: 200 },
        conversations: {
          orderBy: { lastMessageAt: { sort: 'desc', nulls: 'last' } },
          select: {
            id: true,
            channel: true,
            lineCode: true,
            chatwootConversationId: true,
            status: true,
            botPaused: true,
            assigneeName: true,
            lastMessageAt: true,
            _count: { select: { messages: true } },
          },
        },
        appointments: {
          orderBy: { startsAt: 'desc' },
          include: { property: { select: { code: true } } },
        },
        comments: {
          orderBy: { commentedAt: 'desc' },
          take: 20,
          select: {
            id: true,
            platform: true,
            text: true,
            status: true,
            matchedKeyword: true,
            commentedAt: true,
            error: true,
          },
        },
        alerts: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: { property: { select: { code: true } } },
        },
      },
    });
    if (!lead) throw new NotFoundException('Lead no encontrado');
    const otherIdentities = lead.clientId
      ? await this.prisma.contactIdentity.findMany({
          where: { clientId: lead.clientId, id: { not: lead.identityId } },
        })
      : [];
    const chatwootBase = await this.chatwootBase();
    return {
      ...lead,
      displayName: this.displayName(lead),
      profileText: lead.profile
        ? renderProfile(lead.profile as ClientProfile)
        : null,
      otherIdentities,
      conversations: lead.conversations.map((c) => ({
        ...c,
        chatwootUrl: this.chatwootUrl(chatwootBase, c.chatwootConversationId),
      })),
    };
  }

  async messages(leadId: string, conversationId?: string) {
    const lead = await this.prisma.lead.findUnique({
      where: { id: leadId },
      select: { id: true },
    });
    if (!lead) throw new NotFoundException('Lead no encontrado');
    return this.prisma.message.findMany({
      where: {
        conversation: {
          leadId,
          ...(conversationId ? { id: conversationId } : {}),
        },
      },
      orderBy: { sentAt: 'asc' },
      take: 1000,
      select: {
        id: true,
        conversationId: true,
        direction: true,
        senderType: true,
        content: true,
        attachments: true,
        sentAt: true,
      },
    });
  }

  /** Propiedades para elegir la de interés: por código, dirección, sector o cantón (sin las eliminadas). */
  propertyOptions(q: string) {
    const term = q.trim().slice(0, 60);
    const contains = { contains: term, mode: 'insensitive' as const };
    return this.prisma.property.findMany({
      where: {
        deletedAt: null,
        ...(term
          ? {
              OR: [
                { code: contains },
                { address: contains },
                { referenceSector: contains },
                { city: { name: contains } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        code: true,
        address: true,
        propertyType: true,
        referenceSector: true,
        price: true,
        isPublic: true,
        status: true,
        city: { select: { name: true } },
      },
      orderBy: [{ isPublic: 'desc' }, { createdAt: 'desc' }],
      take: 10,
    });
  }

  async update(id: string, dto: UpdateLeadDto, userId: string) {
    const lead = await this.prisma.lead.findUnique({ where: { id } });
    if (!lead) throw new NotFoundException('Lead no encontrado');
    const actor = `usuario:${userId}`;
    const data: Prisma.LeadUpdateInput = {};

    if (dto.stage && dto.stage !== lead.stage) {
      data.stage = dto.stage;
      if (dto.stage === LeadStage.PERDIDO)
        data.lostReason = dto.lostReason ?? lead.lostReason;
      await this.core.addEvent(
        id,
        'etapa',
        { de: lead.stage, a: dto.stage, motivo: dto.lostReason ?? null },
        actor,
      );
    }
    if (
      dto.assignedUserId !== undefined &&
      dto.assignedUserId !== lead.assignedUserId
    ) {
      if (dto.assignedUserId) {
        const user = await this.prisma.user.findFirst({
          where: { id: dto.assignedUserId, isActive: true },
          select: { id: true },
        });
        if (!user)
          throw new BadRequestException('El asesor no existe o está inactivo');
      }
      data.assignedUser = dto.assignedUserId
        ? { connect: { id: dto.assignedUserId } }
        : { disconnect: true };
      await this.core.addEvent(
        id,
        'asignacion',
        { de: lead.assignedUserId, a: dto.assignedUserId },
        actor,
      );
      if (dto.assignedUserId && dto.assignedUserId !== userId) {
        await this.notifications.createForUser({
          userId: dto.assignedUserId,
          title: 'Te asignaron un lead',
          message: `Lead ${lead.refCode}${lead.firstName ? ` – ${lead.firstName}` : ''}`,
          path: `/admin/leads/${id}`,
          actionType: NotificationActionType.NAVIGATE,
          entityType: 'lead',
          entityId: id,
          push: true,
        });
      }
    }
    if (dto.propertyId !== undefined && dto.propertyId !== lead.propertyId) {
      const property = dto.propertyId
        ? await this.prisma.property.findFirst({
            where: { id: dto.propertyId, deletedAt: null },
            select: { code: true },
          })
        : null;
      if (dto.propertyId && !property)
        throw new BadRequestException('La propiedad no existe');
      data.property = dto.propertyId
        ? { connect: { id: dto.propertyId } }
        : { disconnect: true };
      await this.core.addEvent(
        id,
        'propiedad',
        { a: dto.propertyId, codigo: property?.code ?? null },
        actor,
      );
    }
    const closing =
      !!data.stage && CLOSED_STAGES.includes(data.stage as LeadStage);
    if (closing && dto.botPaused === undefined) {
      // La atención terminó: si el cliente vuelve a escribir abre otro lead y lo atiende el asistente.
      data.botPaused = false;
      await this.prisma.conversation.updateMany({
        where: { leadId: id },
        data: { botPaused: false },
      });
      await this.core.addEvent(
        id,
        'bot_reactivado',
        { motivo: 'lead_cerrado' },
        actor,
      );
    }
    if (dto.botPaused !== undefined) {
      if (dto.botPaused !== lead.botPaused) data.botPaused = dto.botPaused;
      if (!dto.botPaused) {
        // Reactivar también libera las conversaciones del lead, aunque el lead ya no estuviera pausado:
        // lo habitual es que la pausa esté en la conversación (un asesor respondió desde Chatwoot o el celular).
        await this.prisma.conversation.updateMany({
          where: { leadId: id },
          data: { botPaused: false },
        });
        await this.core.addEvent(id, 'bot_reactivado', null, actor);
      } else if (dto.botPaused !== lead.botPaused) {
        await this.core.addEvent(id, 'bot_pausado', null, actor);
      }
    }
    if (dto.lostReason !== undefined && !data.lostReason)
      data.lostReason = dto.lostReason;
    if (dto.firstName !== undefined) data.firstName = dto.firstName || null;
    if (dto.lastName !== undefined) data.lastName = dto.lastName || null;
    if (dto.email !== undefined) data.email = dto.email || null;

    const updated = await this.prisma.lead.update({
      where: { id },
      data,
      include: LIST_INCLUDE,
    });
    if (dto.stage && dto.stage !== lead.stage) {
      // Al asesor del lead (o a los admin), salvo a quien hizo el cambio. Si en la misma edición se reasignó,
      // avisa al nuevo asesor.
      await this.core.notifyStageChange(
        {
          ...lead,
          assignedUserId:
            dto.assignedUserId !== undefined
              ? dto.assignedUserId
              : lead.assignedUserId,
        },
        lead.stage,
        dto.stage,
        userId,
        dto.stage === LeadStage.PERDIDO ? (dto.lostReason ?? null) : null,
      );
    }
    return updated;
  }

  /** Convierte el lead en Cliente (o lo vincula si ya existe uno con ese teléfono). */
  async convert(id: string, dto: ConvertLeadDto, userId: string) {
    const lead = await this.prisma.lead.findUnique({
      where: { id },
      include: { identity: true },
    });
    if (!lead) throw new NotFoundException('Lead no encontrado');
    if (lead.clientId)
      throw new BadRequestException('Este lead ya está vinculado a un cliente');

    const tail = dto.phone.replace(/\D/g, '').slice(-9);
    const existing =
      tail.length >= 9
        ? await this.prisma.client.findFirst({
            where: { phone: { endsWith: tail } },
            select: { id: true },
          })
        : null;

    let clientId: string;
    if (existing) {
      clientId = existing.id;
      if (lead.profile) {
        const current = await this.prisma.client.findUnique({
          where: { id: clientId },
          select: { interestDescription: true },
        });
        await this.prisma.client.update({
          where: { id: clientId },
          data: {
            interestDescription: upsertAssistantBlock(
              current?.interestDescription,
              lead.profile as ClientProfile,
            ),
          },
        });
      }
    } else {
      const created = await this.clients.create({
        firstName: dto.firstName,
        lastName: dto.lastName,
        phone: dto.phone,
        ...(dto.email ? { email: dto.email } : {}),
        userId: lead.assignedUserId ?? userId,
        // Campos que ClientsService pasa directo al modelo:
        interestDescription: lead.profile
          ? upsertAssistantBlock(null, lead.profile as ClientProfile)
          : undefined,
        contactPreferences:
          (lead.contactPreferences as Prisma.InputJsonValue) ?? undefined,
      } as unknown as CreateClientDto);
      clientId = created.id;
    }

    await this.prisma.lead.update({
      where: { id },
      data: {
        client: { connect: { id: clientId } },
        firstName: lead.firstName ?? dto.firstName,
        lastName: lead.lastName ?? dto.lastName,
        email: lead.email ?? dto.email ?? null,
      },
    });
    if (lead.identity.kind === IdentityKind.PHONE || !lead.identity.clientId) {
      await this.prisma.contactIdentity.update({
        where: { id: lead.identityId },
        data: { clientId },
      });
    }
    await this.core.addEvent(
      id,
      'cliente_creado',
      { clientId, existente: !!existing },
      `usuario:${userId}`,
    );
    return { clientId, existing: !!existing };
  }

  /**
   * Elimina el lead con todo su historial: conversaciones y mensajes (aquí y en Chatwoot), auditorías de las
   * respuestas del asistente, eventos y notificaciones. El asistente toma su contexto de los mensajes guardados,
   * así que si la persona vuelve a escribir empieza de cero. Se conservan citas, comentarios públicos, avisos y
   * el cliente vinculado.
   *
   * Chatwoot va primero: si falla, no se borra nada y se puede reintentar (lo ya borrado allí cuenta como hecho).
   * Al revés, se perderían los ids y la conversación quedaría en Chatwoot sin forma de encontrarla.
   */
  async remove(id: string, userId: string) {
    const lead = await this.prisma.lead.findUnique({
      where: { id },
      select: {
        id: true,
        refCode: true,
        identity: {
          select: { kind: true, externalId: true, chatwootContactId: true },
        },
        conversations: {
          select: {
            id: true,
            lineCode: true,
            externalThreadId: true,
            chatwootConversationId: true,
            chatwootInboxId: true,
          },
        },
      },
    });
    if (!lead) throw new NotFoundException('Lead no encontrado');
    const chatwootPending = await this.removeFromChatwoot(lead);
    await this.prisma.$transaction([
      this.prisma.notification.deleteMany({
        where: { entityType: 'lead', entityId: id },
      }),
      this.prisma.aiReplyAudit.deleteMany({
        where: {
          OR: [
            { leadId: id },
            { conversationId: { in: lead.conversations.map((c) => c.id) } },
          ],
        },
      }),
      // Los mensajes se borran en cascada con su conversación.
      this.prisma.conversation.deleteMany({ where: { leadId: id } }),
      this.prisma.lead.delete({ where: { id } }),
    ]);
    this.logger.log(
      `Lead ${lead.refCode} eliminado con su historial por usuario:${userId}`,
    );
    return { deleted: true, id, chatwootPending };
  }

  /**
   * Borra en Chatwoot las conversaciones del lead (BRE-38: la clave de Chatwoot vive en n8n).
   * Devuelve true si quedaron sin borrar porque la integración está apagada; si falla, lanza un error.
   */
  private async removeFromChatwoot(lead: {
    refCode: string;
    identity: {
      kind: IdentityKind;
      externalId: string;
      chatwootContactId: number | null;
    };
    conversations: {
      lineCode: WhatsappLineCode | null;
      externalThreadId: string;
      chatwootConversationId: number | null;
      chatwootInboxId: number | null;
    }[];
  }): Promise<boolean> {
    const linked = lead.conversations.filter((c) => c.chatwootConversationId);
    if (!linked.length) return false;
    if (!this.n8n.enabled) return true;

    // Líneas de Evolution: aquí hay una sola conversación por teléfono, pero el espejo abre otra en Chatwoot cada vez
    // que se resuelve la anterior y solo se guarda la última. n8n busca las demás del contacto en esa bandeja.
    const mirrorInboxIds = linked
      .filter(
        (c) =>
          c.chatwootInboxId &&
          (c.lineCode === WhatsappLineCode.ASESOR ||
            c.lineCode === WhatsappLineCode.ADMIN) &&
          lead.identity.kind === IdentityKind.PHONE &&
          c.externalThreadId.endsWith(`:${lead.identity.externalId}`),
      )
      .map((c) => c.chatwootInboxId);
    const result = await this.n8n.call<{
      ok?: boolean;
      failed?: { id: number; status: number }[];
    }>(
      'bre-38-eliminar-conversacion',
      {
        conversationIds: linked.map((c) => c.chatwootConversationId),
        contactId: lead.identity.chatwootContactId,
        mirrorInboxIds,
      },
      CHATWOOT_DELETE_TIMEOUT_MS,
    );
    if (!result.ok || !result.data?.ok) {
      this.logger.warn(
        `Lead ${lead.refCode} no eliminado: Chatwoot no borró sus conversaciones (${JSON.stringify(result.data?.failed ?? result.error ?? result.status)})`,
      );
      throw new BadGatewayException(
        'No se pudo borrar la conversación en Chatwoot, así que el lead no se eliminó. Inténtelo de nuevo; si sigue fallando, revise en n8n el flujo BRE-38.',
      );
    }
    return false;
  }

  async exportCsv(q: ListLeadsQuery): Promise<string> {
    const rows = await this.prisma.lead.findMany({
      where: this.where(
        q,
        q.unattended === 'true'
          ? await leadsNeedingAttention(this.prisma)
          : undefined,
      ),
      include: LIST_INCLUDE,
      orderBy: { firstContactAt: 'desc' },
      take: 10_000,
    });
    const esc = (v: unknown) => {
      let s = v === null || v === undefined ? '' : String(v);
      // Los nombres vienen de terceros (WhatsApp, redes): una celda que empieza con = + - @
      // se ejecutaría como fórmula en Excel. El apóstrofo la deja como texto.
      if (/^[=+\-@\t\r]/.test(s) && !/^[+-]?[\d\s.]+$/.test(s)) s = `'${s}`;
      return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = [
      'Ref',
      'Nombre',
      'Contacto',
      'Canal',
      'Etapa',
      'Propiedad',
      'Asesor',
      'Primer contacto',
      'Último mensaje',
      'Primera respuesta',
      'Correo',
      'Cliente',
    ];
    const lines = rows.map((r) =>
      [
        r.refCode,
        this.displayName(r),
        r.identity.kind === IdentityKind.PHONE
          ? r.identity.externalId
          : r.client?.phone ||
            r.phone ||
            (r.identity.username ?? r.identity.externalId),
        r.source,
        r.stage,
        r.property?.code ?? '',
        r.assignedUser
          ? `${r.assignedUser.firstName} ${r.assignedUser.lastName}`
          : '',
        r.firstContactAt.toISOString(),
        r.lastMessageAt?.toISOString() ?? '',
        r.firstResponseAt?.toISOString() ?? '',
        r.email ?? '',
        r.client ? `${r.client.firstName} ${r.client.lastName}`.trim() : '',
      ]
        .map(esc)
        .join(','),
    );
    return '﻿' + [header.join(','), ...lines].join('\n');
  }

  displayName(r: {
    firstName: string | null;
    lastName: string | null;
    client?: { firstName: string; lastName: string } | null;
    identity: {
      displayName: string | null;
      username: string | null;
      externalId: string;
    };
  }) {
    const own = [r.firstName, r.lastName].filter(Boolean).join(' ');
    const fromClient = r.client
      ? `${r.client.firstName} ${r.client.lastName}`.trim()
      : '';
    return (
      own ||
      fromClient ||
      r.identity.displayName ||
      (r.identity.username ? `@${r.identity.username}` : r.identity.externalId)
    );
  }
}
