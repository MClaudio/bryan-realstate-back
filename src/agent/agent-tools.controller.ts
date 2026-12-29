import {
  Body,
  Controller,
  HttpCode,
  Inject,
  Logger,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  AiReplyValidation,
  MessageDirection,
  MessageSender,
} from '@prisma/client';
import type Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS_CLIENT } from '../redis/redis.module';
import { InternalAuthGuard } from '../internal/internal-auth.guard';
import { CaptureCoreService } from '../lead-capture/capture-core.service';
import { AgentToolsService } from './agent-tools.service';
import { AgentCallbackService } from './agent-callback.service';
import { AgentMediaService } from './agent-media.service';
import { AgentCalendarService } from './agent-calendar.service';
import type { ConversationClaims } from './conversation-token';
import { ConversationTokenGuard } from './conversation-token.guard';
import { fallbackText } from './fallback-message';
import { ReplyAuditService } from './reply-audit.service';
import {
  AlertsPreferenceDto,
  CompanyInfoDto,
  AvailabilityDto,
  BookAppointmentDto,
  CallRequestDto,
  HandoffDto,
  MediaPhotoDto,
  MediaRequestDto,
  MediaSentDto,
  NotifyAdvisorDto,
  PropertyDetailDto,
  RegisterAppointmentDto,
  ReplySentDto,
  SaveLeadDataDto,
  ScheduleFollowupDto,
  SearchPropertiesDto,
  ValidateReplyDto,
  AgentBaseDto,
} from './dto/agent-tools.dto';

type Req = { conversation: ConversationClaims };

/** Motivo del último bloqueo de la conversación, para la nota interna del traspaso. */
const blockReasonKey = (cid: string) => `bre:agent-block-reason:${cid}`;
/** Traspaso sin respuesta en este turno: /reply/validate no devuelve ningún mensaje para el cliente. */
const silentKey = (cid: string) => `bre:agent-silent:${cid}`;
/** La última respuesta se descartó porque el cliente seguía escribiendo: la siguiente sale siempre. */
const staleKey = (cid: string) => `bre:agent-stale:${cid}`;
const STALE_TTL_SECONDS = 120;
/** Herramientas que solo consultan: descartar esa respuesta no deja nada hecho a medias. */
const READ_ONLY_TOOLS = new Set([
  'buscar_propiedades',
  'detalle_propiedad',
  'info_empresa',
  'consultar_disponibilidad',
]);
/** Acompaña las fotos si el agente las pidió y no escribió nada. */
const PHOTOS_ACK = 'Con gusto, aquí le comparto las fotos.';
/** Para el cliente que envió una imagen, si el agente no redactó nada. */
const IMAGE_ACK = 'Con gusto, permítame revisarlo y en breve le escribimos.';

/**
 * Herramientas del agente de ventas (BRE-31). Todas por POST, con JWT de transporte (n8n) y
 * token de conversación (lead + conversación fijados por el backend). Consultas predefinidas:
 * no hay SQL libre ni escritura fuera de este lead.
 */
@Controller('internal/agent')
@UseGuards(InternalAuthGuard, ConversationTokenGuard)
export class AgentToolsController {
  private readonly logger = new Logger(AgentToolsController.name);

  constructor(
    private readonly tools: AgentToolsService,
    private readonly calendar: AgentCalendarService,
    private readonly prisma: PrismaService,
    private readonly core: CaptureCoreService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly replyAudit: ReplyAuditService,
    private readonly media: AgentMediaService,
    private readonly callback: AgentCallbackService,
  ) {}

  @Post('properties/search')
  @HttpCode(200)
  search(@Req() req: Req, @Body() dto: SearchPropertiesDto) {
    return this.tools.searchProperties(dto, req.conversation);
  }

  @Post('properties/detail')
  @HttpCode(200)
  detail(@Req() req: Req, @Body() dto: PropertyDetailDto) {
    return this.tools.propertyDetail(dto.codigo, req.conversation);
  }

  /** Fotos (se envían después del texto) o el enlace del video de una propiedad. */
  @Post('media/request')
  @HttpCode(200)
  mediaRequest(@Req() req: Req, @Body() dto: MediaRequestDto) {
    return this.media.request(req.conversation, dto);
  }

  /** BRE-31 pide cada foto, la envía por el canal del cliente e informa en media/sent. */
  @Post('media/photo')
  @HttpCode(200)
  mediaPhoto(@Req() req: Req, @Body() dto: MediaPhotoDto) {
    return this.media.photo(req.conversation, dto.index);
  }

  @Post('media/sent')
  @HttpCode(200)
  mediaSent(@Req() req: Req, @Body() dto: MediaSentDto) {
    return this.media.sent(req.conversation, dto);
  }

  @Post('company/info')
  @HttpCode(200)
  company(@Body() _dto: CompanyInfoDto) {
    return this.tools.companyInfo();
  }

  @Post('lead/data')
  @HttpCode(200)
  leadData(@Req() req: Req, @Body() dto: SaveLeadDataDto) {
    return this.tools.saveLeadData(req.conversation, dto);
  }

  @Post('lead/booking-check')
  @HttpCode(200)
  bookingCheck(@Req() req: Req, @Body() _dto: AgentBaseDto) {
    return this.tools.bookingCheck(req.conversation);
  }

  @Post('appointments')
  @HttpCode(200)
  appointment(@Req() req: Req, @Body() dto: RegisterAppointmentDto) {
    return this.tools.registerAppointment(req.conversation, dto);
  }

  @Post('calendar/availability')
  @HttpCode(200)
  availability(@Req() req: Req, @Body() dto: AvailabilityDto) {
    return this.calendar.availability(req.conversation, dto.dia);
  }

  @Post('calendar/book')
  @HttpCode(200)
  bookAppointment(@Req() req: Req, @Body() dto: BookAppointmentDto) {
    return this.calendar.book(req.conversation, {
      inicio: dto.inicio,
      codigo: dto.codigo,
    });
  }

  @Post('handoff')
  @HttpCode(200)
  async handoff(@Req() req: Req, @Body() dto: HandoffDto) {
    // Si el traspaso viene de un bloqueo de la respuesta, la nota interna lleva el motivo real.
    const key = blockReasonKey(req.conversation.cid);
    const raw = await this.redis.get(key).catch(() => null);
    let detail: { reason?: string | null; reply?: string | null } | null = null;
    if (raw) {
      await this.redis.del(key).catch(() => undefined);
      try {
        detail = JSON.parse(raw) as typeof detail;
      } catch {
        detail = null;
      }
    }
    const result = await this.tools.handoff(
      req.conversation,
      dto.motivo,
      detail ?? undefined,
      !!dto.sinRespuesta,
      dto.quiereVender
        ? 'quiere_vender'
        : dto.ofertaConcreta
          ? 'oferta_concreta'
          : null,
      dto.resumen,
    );
    // Lo decide el servicio: si el cliente envió una imagen, sí se le responde algo breve.
    if (result.sinRespuesta) {
      await this.redis.set(silentKey(req.conversation.cid), '1', 'EX', 300);
    }
    return result;
  }

  @Post('advisor/notify')
  @HttpCode(200)
  notifyAdvisor(@Req() req: Req, @Body() dto: NotifyAdvisorDto) {
    return this.tools.notifyAdvisor(req.conversation, dto.motivo);
  }

  /** El cliente pide que le llamen: avisa al asesor y dice qué se le puede prometer. */
  @Post('call/request')
  @HttpCode(200)
  requestCall(@Req() req: Req, @Body() dto: CallRequestDto) {
    return this.callback.request(req.conversation, dto.motivo);
  }

  @Post('followup/schedule')
  @HttpCode(200)
  scheduleFollowup(@Req() req: Req, @Body() dto: ScheduleFollowupDto) {
    return this.tools.scheduleFollowup(req.conversation, dto);
  }

  @Post('alerts/subscribe')
  @HttpCode(200)
  subscribe(@Req() req: Req, @Body() dto: AlertsPreferenceDto) {
    return this.tools.setAlertsPreference(req.conversation, {
      preference: 'REQUESTED',
      evidenceMessageId: dto.evidenceMessageId,
      criteria: dto.criterio,
    });
  }

  @Post('alerts/unsubscribe')
  @HttpCode(200)
  unsubscribe(@Req() req: Req, @Body() dto: AlertsPreferenceDto) {
    return this.tools.setAlertsPreference(req.conversation, {
      preference: 'OPTED_OUT',
      evidenceMessageId: dto.evidenceMessageId,
    });
  }

  /**
   * Valida la respuesta antes de enviarla. Si se bloquea, se avisa a un asesor: se devuelve escalate = true
   * (BRE-31 llama a /handoff, que avisa al asesor y deja la nota interna en Chatwoot con el motivo; el asistente
   * sigue activo) y, como mensaje para el cliente, el aviso de que un asesor lo contactará redactado por la IA.
   */
  @Post('reply/validate')
  @HttpCode(200)
  async validate(@Req() req: Req, @Body() dto: ValidateReplyDto) {
    const { lid, cid } = req.conversation;
    if (await this.redis.get(silentKey(cid)).catch(() => null)) {
      await this.redis.del(silentKey(cid)).catch(() => undefined);
      await this.media.discard(req.conversation);
      return {
        photos: 0,
        status: 'OK',
        messages: [] as string[],
        violations: [] as string[],
        blockedStreak: 0,
        escalate: false,
      };
    }
    if (await this.isStale(req.conversation, dto.toolsUsed)) {
      this.logger.debug(`Respuesta descartada en ${cid}: el cliente siguió escribiendo`);
      return {
        photos: 0,
        status: 'OK',
        messages: [] as string[],
        violations: [] as string[],
        blockedStreak: 0,
        escalate: false,
      };
    }
    const photos = await this.media.pendingPhotos(req.conversation);
    // El agente no escribió nada y tampoco dejó la consulta pendiente: no hay qué auditar.
    if (!dto.reply.trim()) {
      if (photos)
        return {
          photos,
          status: 'OK',
          messages: [PHOTOS_ACK],
          violations: [] as string[],
          blockedStreak: 0,
          escalate: false,
        };
      const image = await this.tools.turnHasImages(req.conversation);
      return {
        photos: 0,
        status: 'OK',
        messages: image ? [IMAGE_ACK] : ([] as string[]),
        violations: [] as string[],
        blockedStreak: 0,
        // Con imagen, BRE-31 ya pasa la conversación (hasImages).
        escalate: !image,
      };
    }
    const settings = await this.prisma.leadCaptureSettings.findFirst();
    // Auditor IA con reglas cerradas (y reglas fijas si no responde): ver ReplyAuditService.
    const result = await this.replyAudit.audit(req.conversation, {
      reply: dto.reply,
      intent: dto.intent,
      facts: dto.facts,
    });

    const streakKey = `bre:agent-blocks:${cid}`;
    let blockedStreak = 0;
    if (result.status === 'BLOCKED') {
      await this.media.discard(req.conversation);
      blockedStreak = await this.redis.incr(streakKey).catch(() => 1);
      await this.redis.expire(streakKey, 3600).catch(() => undefined);
      // El motivo viaja a /handoff (lo llama BRE-31 enseguida) para la nota interna. Si había un dato sensible,
      // no se copia la respuesta.
      await this.redis
        .set(
          blockReasonKey(cid),
          JSON.stringify({
            reason: result.escalationReason,
            reply: result.sensitive ? null : result.originalReply.slice(0, 600),
          }),
          'EX',
          900,
        )
        .catch(() => undefined);
    } else {
      await this.redis.del(streakKey).catch(() => undefined);
    }

    // Si la IA no pudo redactar el aviso (OpenAI caído), el mensaje guía configurado.
    const handoffText =
      result.handoffReply ?? fallbackText(settings?.guideMessages);
    await this.prisma.aiReplyAudit.create({
      data: {
        conversationId: cid,
        leadId: lid,
        toolsUsed: (dto.toolsUsed as object) ?? undefined,
        validation:
          result.status === 'BLOCKED'
            ? AiReplyValidation.BLOCKED
            : result.status === 'CORRECTED'
              ? AiReplyValidation.CORRECTED
              : AiReplyValidation.OK,
        violations: result.violations,
        fallbackUsed: result.status === 'BLOCKED',
        model: dto.model ?? null,
        latencyMs: dto.latencyMs ?? null,
        // Una respuesta con datos sensibles no se guarda tal cual.
        originalReply: result.sensitive
          ? '[no se guarda: contenía datos sensibles]'
          : result.originalReply.slice(0, 8000),
        finalReply:
          result.status === 'BLOCKED'
            ? handoffText
            : (result.finalReply?.slice(0, 8000) ?? null),
        auditor: {
          ...(result.auditor ?? {}),
          fallbackRules: result.usedFallbackRules,
          ...(result.status === 'BLOCKED'
            ? {
                escalated: true,
                escalationReason: result.escalationReason,
                handoffByAi: !!result.handoffReply,
              }
            : {}),
        } as object,
      },
    });

    return {
      /** Fotos que BRE-31 envía después de los mensajes (media/photo). */
      photos: result.status === 'BLOCKED' ? 0 : photos,
      status: result.status,
      messages: result.status === 'BLOCKED' ? [handoffText] : result.messages,
      violations: result.violations,
      blockedStreak,
      /** Bloqueada = pasa a un asesor (BRE-31: /handoff, nota interna y conversación abierta). */
      escalate: result.status === 'BLOCKED',
    };
  }

  /**
   * ¿El cliente escribió algo más mientras el asistente preparaba esta respuesta? Ese mensaje ya agendó otra
   * pasada, que contesta todo junto. No se descarta si el turno hizo algo más que consultar, si trae imágenes
   * (pasa a un asesor) ni dos veces seguidas, para que quien no para de escribir también reciba respuesta.
   */
  private async isStale(
    claims: ConversationClaims,
    toolsUsed: unknown[] = [],
  ): Promise<boolean> {
    const key = staleKey(claims.cid);
    const stale =
      !!claims.mids?.length &&
      toolsUsed.every((t) => READ_ONLY_TOOLS.has(String(t))) &&
      (await this.wroteAfter(claims.cid, claims.mids)) &&
      !(await this.tools.turnHasImages(claims)) &&
      (await this.redis
        .set(key, '1', 'EX', STALE_TTL_SECONDS, 'NX')
        .catch(() => null)) === 'OK';
    if (!stale) await this.redis.del(key).catch(() => undefined);
    return stale;
  }

  private async wroteAfter(cid: string, mids: string[]): Promise<boolean> {
    const lastRead = await this.prisma.message.findFirst({
      where: { id: { in: mids }, conversationId: cid },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    if (!lastRead) return false;
    const newer = await this.prisma.message.findFirst({
      where: {
        id: { notIn: mids },
        conversationId: cid,
        direction: MessageDirection.IN,
        createdAt: { gt: lastRead.createdAt },
      },
      select: { id: true },
    });
    return !!newer;
  }

  /** Registra lo que el bot envió por Chatwoot (el webhook posterior no lo duplica). */
  @Post('reply/sent')
  @HttpCode(200)
  async sent(@Req() req: Req, @Body() dto: ReplySentDto) {
    const { cid, lid } = req.conversation;
    const now = new Date();
    let i = 0;
    for (const text of dto.texts) {
      const cwId = dto.chatwootMessageIds?.[i];
      await this.core.addMessage({
        conversationId: cid,
        externalId: cwId ? `cw:${cwId}` : `bot:${cid}:${now.getTime()}:${i}`,
        direction: MessageDirection.OUT,
        senderType: MessageSender.BOT,
        content: text,
        sentAt: new Date(now.getTime() + i),
      });
      i += 1;
    }
    const lead = await this.prisma.lead.findUnique({
      where: { id: lid },
      select: { firstResponseAt: true },
    });
    if (lead && !lead.firstResponseAt) {
      await this.prisma.lead.update({
        where: { id: lid },
        data: { firstResponseAt: now },
      });
    }
    return { ok: true };
  }
}
