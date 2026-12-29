import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AppointmentStatus,
  LeadChannel,
  MessageSender,
  WhatsappLineCode,
} from '@prisma/client';
import { DelayedError, Job, Queue, Worker } from 'bullmq';
import type Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { DEFAULT_AGENT_MODEL } from '../ai/ai.config';
import { N8nClientService } from '../integrations/n8n/n8n-client.service';
import { REDIS_CLIENT, buildRedisOptions } from '../redis/redis.module';
import {
  agentLockKey,
  ClientFlowService,
} from '../lead-capture/client-flow.service';
import { CLOSED_STAGES } from '../lead-capture/capture-core.service';
import { countryFromPhone, leadPhone } from '../lead-capture/utils/phone';
import { WhatsappLinesService } from '../lead-capture/whatsapp-lines.service';
import { MAX_PHOTOS } from './agent-media.service';
import { AgentToolsService } from './agent-tools.service';
import { IncomingImagesService } from './incoming-images.service';
import { signConversationToken } from './conversation-token';
import {
  ClientProfile,
  ContactPreferences,
  preferencesSummary,
  renderProfile,
} from './client-profile';
import { allowedHosts } from './allowed-hosts';
import { FALLBACK_HISTORY_NOTE, isFallbackMessage } from './fallback-message';
import {
  type AgentTurn,
  PENDING_ADVISOR_NOTE,
  silencedMessageIds,
  splitPending,
} from './pending-messages';
import { spokenWhen } from './spoken-when';
import { sharedPostNote } from '../lead-capture/shared-post.service';
import {
  collapseBotPhotos,
  documentsOf,
  imagesOf,
  isBotPhoto,
  messageTextForAgent,
} from '../lead-capture/message-images';
import { continueOnWhatsappLink } from '../lead-capture/comment-dm';

const QUEUE = 'agent-dispatch';
/**
 * Espera para agrupar ráfagas ("hola" / "info" / "del terreno" → una sola respuesta). Se reinicia con cada
 * mensaje del cliente: responde cuando pasan estos milisegundos sin que escriba. AGENT_DEBOUNCE_MS lo ajusta
 * (entre 3 y 60 s); por defecto 4 s. Lo que llegue después no se pierde: ver AgentTurn y la respuesta descartada
 * en reply/validate.
 */
export const DEBOUNCE_MS = (() => {
  const v = Number(process.env.AGENT_DEBOUNCE_MS);
  return Number.isFinite(v) && v >= 3000 && v <= 60000 ? v : 4000;
})();
/** Si el asistente todavía está respondiendo, cada cuánto se vuelve a mirar si ya terminó. */
const BUSY_RETRY_MS = 1000;
/** Lo que se espera a n8n: pensar la respuesta y enviar hasta 10 fotos, una por una. */
const REPLY_TIMEOUT_MS = 240_000;
/** Cubre la espera a n8n y, antes, la descarga y descripción de las imágenes. */
const LOCK_TTL_SECONDS = 300;
const HISTORY_SIZE = 20;
/** Lo que el asistente alcanzó a leer en su último turno (ver splitPending). */
const turnKey = (conversationId: string) => `bre:agent-turn:${conversationId}`;
const TURN_TTL_SECONDS = 3600;
/** Se leen de más: las fotos de un envío se agrupan en una sola línea. */
const HISTORY_FETCH = HISTORY_SIZE + 2 * MAX_PHOTOS;

const newestCreatedAt = (messages: { createdAt: Date }[]): string | null => {
  const times = messages
    .map((m) => m.createdAt?.getTime())
    .filter((t) => Number.isFinite(t));
  return times.length ? new Date(Math.max(...times)).toISOString() : null;
};

/**
 * Despacha conversaciones al agente de ventas (n8n BRE-31):
 * debounce por conversación (job retrasado que se reemplaza en cada mensaje) + lock en Redis para
 * que nunca haya dos respuestas en paralelo. El historial va en el payload (incluye lo que escribió
 * un asesor humano): el agente no necesita memoria propia.
 */
@Injectable()
export class AgentDispatchService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AgentDispatchService.name);
  private queue?: Queue<{ conversationId: string }>;
  private worker?: Worker<{ conversationId: string }>;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly n8n: N8nClientService,
    private readonly clientFlow: ClientFlowService,
    private readonly lines: WhatsappLinesService,
    private readonly tools: AgentToolsService,
    private readonly images: IncomingImagesService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  onModuleInit(): void {
    this.clientFlow.registerDispatcher((id) => this.schedule(id));
    if (this.config.get<string>('LEAD_CAPTURE_ENABLED') !== 'true') return;
    const connection = buildRedisOptions(this.config);
    this.queue = new Queue(QUEUE, {
      connection,
      defaultJobOptions: {
        attempts: 2,
        backoff: { type: 'fixed', delay: 5000 },
        removeOnComplete: true,
        removeOnFail: 200,
      },
    });
    this.worker = new Worker(QUEUE, (job, token) => this.process(job, token), {
      connection,
      concurrency: 3,
    });
    this.worker.on('failed', (job, err) =>
      this.logger.error(
        `Agente falló en ${job?.data.conversationId ?? '?'}: ${err.message}`,
      ),
    );
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
  }

  /**
   * Reinicia la espera (DEBOUNCE_MS) de la conversación con cada mensaje nuevo. Queda siempre una sola pasada
   * pendiente: la principal o, si el asistente ya está respondiendo, otra para lo que llegue mientras tanto.
   */
  async schedule(conversationId: string): Promise<void> {
    if (!this.queue) return;
    const main = `conv-${conversationId}`;
    const free: string[] = [];
    try {
      for (const jobId of [main, `${main}-next`]) {
        const existing = await this.queue.getJob(jobId);
        if (existing) {
          if ((await existing.getState()) === 'active') continue;
          // No se puede quitar si empezó justo ahora: cuenta como activa.
          const removed = await existing.remove().then(
            () => true,
            () => false,
          );
          if (!removed) continue;
        }
        free.push(jobId);
      }
      await this.queue.add(
        'reply',
        { conversationId },
        { jobId: free[0] ?? `${main}-${Date.now()}`, delay: DEBOUNCE_MS },
      );
    } catch (error) {
      this.logger.warn(
        `No se pudo agendar al agente: ${error instanceof Error ? error.message : error}`,
      );
    }
  }

  private async process(
    job: Job<{ conversationId: string }>,
    token?: string,
  ): Promise<void> {
    const { conversationId } = job.data;
    const lockKey = agentLockKey(conversationId);
    const got = await this.redis.set(
      lockKey,
      job.id ?? '1',
      'EX',
      LOCK_TTL_SECONDS,
      'NX',
    );
    if (got !== 'OK') {
      // Sigue siendo la misma pasada: un mensaje nuevo también le reinicia la espera.
      await job.moveToDelayed(Date.now() + BUSY_RETRY_MS, token);
      throw new DelayedError();
    }
    try {
      const payload = await this.buildPayload(conversationId);
      if (!payload) return;
      const result = await this.n8n.call(
        'bre-31-agente-clientes',
        payload,
        REPLY_TIMEOUT_MS,
      );
      // Manda lo que quedó registrado, no lo que contesta n8n: si el último nodo termina sin datos, responde
      // con error aunque el mensaje haya salido.
      if (await this.botWroteAfter(conversationId, payload.readUpTo)) {
        await this.saveTurn(conversationId, payload.readUpTo);
        return;
      }
      if (!result.ok)
        throw new Error(`BRE-31: ${result.error ?? result.status}`);
    } finally {
      await this.redis.del(lockKey).catch(() => undefined);
    }
  }

  /** ¿Salió algún mensaje del asistente en este turno? (después del último que leyó). */
  private async botWroteAfter(
    conversationId: string,
    readUpTo: unknown,
  ): Promise<boolean> {
    if (typeof readUpTo !== 'string') return false;
    const reply = await this.prisma.message.findFirst({
      where: {
        conversationId,
        senderType: MessageSender.BOT,
        createdAt: { gt: new Date(readUpTo) },
      },
      select: { id: true },
    });
    return !!reply;
  }

  private async saveTurn(
    conversationId: string,
    readUpTo: unknown,
  ): Promise<void> {
    if (typeof readUpTo !== 'string') return;
    await this.redis
      .set(
        turnKey(conversationId),
        JSON.stringify({ readUpTo, endedAt: new Date().toISOString() }),
        'EX',
        TURN_TTL_SECONDS,
      )
      .catch((error) =>
        this.logger.warn(
          `No se pudo guardar el turno del agente: ${error instanceof Error ? error.message : error}`,
        ),
      );
  }

  private async lastTurn(conversationId: string): Promise<AgentTurn | null> {
    const raw = await this.redis.get(turnKey(conversationId)).catch(() => null);
    if (!raw) return null;
    const turn = JSON.parse(raw) as { readUpTo: string; endedAt: string };
    return {
      readUpTo: new Date(turn.readUpTo),
      endedAt: new Date(turn.endedAt),
    };
  }

  /** Arma lo que recibe el agente. null = ya no corresponde responder. */
  async buildPayload(
    conversationId: string,
  ): Promise<Record<string, unknown> | null> {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        lead: {
          include: {
            identity: true,
            client: true,
            property: { select: { code: true } },
          },
        },
        messages: { orderBy: { sentAt: 'desc' }, take: HISTORY_FETCH },
      },
    });
    if (!conversation?.lead) return null;
    const lead = conversation.lead;
    const line = conversation.lineCode
      ? await this.lines.byCode(conversation.lineCode)
      : null;
    const decision = await this.clientFlow.shouldAgentReply(
      line,
      conversation,
      lead,
    );
    if (!decision.reply) return null;

    const history = [...conversation.messages].reverse();
    // Preguntas que el asistente dejó a un asesor sin responder: no se le vuelven a presentar.
    const handoffs = await this.prisma.leadEvent.findMany({
      where: { leadId: lead.id, type: 'traspaso' },
      orderBy: { createdAt: 'desc' },
      take: HISTORY_SIZE,
      select: { detail: true },
    });
    // Si la persona ya tuvo un lead y se cerró, lo que quedó sin responder entonces no se retoma en este.
    const previousClosing = await this.prisma.leadEvent.findFirst({
      where: {
        type: 'etapa',
        createdAt: { lte: lead.createdAt },
        lead: {
          identityId: lead.identityId,
          id: { not: lead.id },
          stage: { in: CLOSED_STAGES },
        },
      },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    const { pending, waitingAdvisor } = splitPending(
      history,
      silencedMessageIds(handoffs),
      previousClosing?.createdAt,
      await this.lastTurn(conversationId),
    );
    // Lo que falta responder va al final, aunque la última respuesta haya salido después de que lo escribiera.
    const isPending = new Set<string>(pending.map((m) => m.id));
    const shown = collapseBotPhotos([
      ...history.filter((m) => !isPending.has(m.id)),
      ...pending,
    ]).slice(-HISTORY_SIZE);
    if (!pending.length) return null; // ya se respondió todo, o lo que queda le toca a un asesor
    // Después de saber que toca responder: si el asistente está pausado no se gasta IA en describirlas.
    await this.images.describe(pending);

    const settings = await this.prisma.leadCaptureSettings.findFirst();
    const property = lead.property?.code
      ? await this.tools.propertyDetail(lead.property.code)
      : null;
    const now = new Date();
    const [upcoming, template] = await Promise.all([
      this.prisma.appointment.findFirst({
        where: {
          leadId: lead.id,
          status: {
            in: [AppointmentStatus.AGENDADA, AppointmentStatus.CONFIRMADA],
          },
          startsAt: { gt: new Date(now.getTime() - 3600_000) },
        },
        orderBy: { startsAt: 'asc' },
        include: { property: { select: { code: true } } },
      }),
      // Plantilla enviada fuera de Chatwoot (recordatorio o seguimiento): no aparece en el historial.
      this.prisma.leadEvent.findFirst({
        where: {
          leadId: lead.id,
          type: { in: ['recordatorio', 'seguimiento'] },
          createdAt: { gte: new Date(now.getTime() - 7 * 86400_000) },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    const templateDetail = (template?.detail ?? null) as {
      ok?: boolean;
      texto?: string;
      botones?: string[];
    } | null;
    const prefs = (lead.client?.contactPreferences ??
      lead.contactPreferences) as ContactPreferences | null;
    const isEvolution =
      conversation.lineCode === WhatsappLineCode.ADMIN ||
      conversation.lineCode === WhatsappLineCode.ASESOR;

    return {
      conversationToken: signConversationToken(
        this.config.get<string>('N8N_JWT_SECRET') ?? '',
        lead.id,
        conversation.id,
        pending.map((m) => m.id),
      ),
      now: new Date().toISOString(),
      /** Hora (de la base) del último mensaje leído. La usa el backend al terminar el turno; BRE-31 la ignora. */
      readUpTo: newestCreatedAt(history),
      channel: {
        line: conversation.lineCode,
        channel: conversation.channel,
        replyVia: isEvolution ? 'EVOLUTION' : 'CHATWOOT_BOT',
        chatwootConversationId: conversation.chatwootConversationId,
        evolutionInstance: isEvolution
          ? (line?.evolutionInstance ?? null)
          : null,
        // Por Messenger/Instagram: el WhatsApp que dio el cliente (guardar_datos_cliente → phone).
        phone: leadPhone(lead),
        // Canales sin teléfono verificado (Messenger, Instagram, chat de la web): el agente pide el WhatsApp
        // para agendar o enviar avisos. BRE-31 toma el nombre del canal de "channel".
        isMessengerOrInstagram:
          conversation.channel === LeadChannel.MESSENGER ||
          conversation.channel === LeadChannel.INSTAGRAM ||
          conversation.channel === LeadChannel.WEB_CHAT,
        // Link al WhatsApp de la empresa (con el ref del lead) para llevar a esos clientes a WhatsApp.
        whatsappUrl:
          conversation.channel === LeadChannel.MESSENGER ||
          conversation.channel === LeadChannel.INSTAGRAM ||
          conversation.channel === LeadChannel.WEB_CHAT
            ? continueOnWhatsappLink(settings?.companyWaNumber, lead.refCode)
            : null,
      },
      lead: {
        ref: lead.refCode,
        stage: lead.stage,
        firstName: lead.firstName ?? lead.client?.firstName ?? null,
        lastName: lead.lastName ?? lead.client?.lastName ?? null,
        email: lead.email ?? lead.client?.email ?? null,
        /** País de su número: con él se eligen los requisitos del crédito sin preguntarle dónde vive. */
        phoneCountry: countryFromPhone(leadPhone(lead)),
        known: lead.profile
          ? renderProfile(lead.profile as ClientProfile)
          : null,
        contactRestrictions: preferencesSummary(prefs),
        alertsPreference: lead.client?.alertsPreference ?? null,
        hasClient: !!lead.clientId,
      },
      propertyOfInterest:
        property && 'encontrada' in property && property.encontrada
          ? property
          : null,
      upcomingAppointment: upcoming
        ? {
            when: spokenWhen(upcoming.startsAt, now),
            startsAt: upcoming.startsAt,
            propertyCode: upcoming.property?.code ?? null,
            confirmed: upcoming.status === AppointmentStatus.CONFIRMADA,
            rescheduleRequested: !!upcoming.rescheduleRequestedAt,
          }
        : null,
      recentTemplate:
        template && templateDetail?.ok && templateDetail.texto
          ? {
              kind: template.type,
              text: templateDetail.texto,
              buttons: templateDetail.botones ?? [],
              sentAt: template.createdAt,
            }
          : null,
      pendingMessages: pending.map((m) => ({
        id: m.id,
        text:
          messageTextForAgent(m.content, m.attachments) +
          sharedPostNote(m.attachments, lead.propertyId),
        sentAt: m.sentAt,
      })),
      /** BRE-31 pasa siempre la conversación a una persona, aunque el agente no llame a la herramienta. */
      hasImages: pending.some(
        (m) =>
          imagesOf(m.attachments).length > 0 ||
          documentsOf(m.attachments).length > 0,
      ),
      history: shown.map((m) => ({
        id: m.id,
        role:
          m.senderType === MessageSender.CONTACT
            ? 'cliente'
            : m.senderType === MessageSender.BOT
              ? 'asistente'
              : 'asesor',
        // El mensaje de respaldo ("te paso con un asesor") va marcado: no fue un traspaso real.
        text:
          m.senderType === MessageSender.BOT &&
          isFallbackMessage(m.content, settings?.guideMessages)
            ? `${FALLBACK_HISTORY_NOTE} ${m.content ?? ''}`
            : (waitingAdvisor.has(m.id)
                ? PENDING_ADVISOR_NOTE
                : messageTextForAgent(m.content, m.attachments)) +
              sharedPostNote(m.attachments, lead.propertyId),
        sentAt: m.sentAt,
      })),
      lastBotMessage:
        [...history]
          .reverse()
          .find((m) => m.senderType === MessageSender.BOT && !isBotPhoto(m))
          ?.content ?? null,
      settings: {
        model: settings?.aiModel ?? DEFAULT_AGENT_MODEL,
        personaName: settings?.personaName ?? 'Sofía',
        personaStyle: settings?.personaStyle ?? null,
        useTu: settings?.useTuDefault ?? true,
        maxEmojisPerMessage: settings?.maxEmojisPerMessage ?? 1,
        companyWaNumber: settings?.companyWaNumber ?? null,
        styleExamples: settings?.styleExamples ?? [],
        privacyNoticeUrl: settings?.privacyNoticeUrl ?? null,
        firstContact:
          history.filter((m) => m.senderType === MessageSender.BOT).length ===
          0,
      },
      allowedHosts: allowedHosts(),
    };
  }
}
