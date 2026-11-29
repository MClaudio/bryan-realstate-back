import { Body, Controller, HttpCode, Inject, Post, Req, UseGuards } from '@nestjs/common';
import { AiReplyValidation, MessageDirection, MessageSender } from '@prisma/client';
import type Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS_CLIENT } from '../redis/redis.module';
import { InternalAuthGuard } from '../internal/internal-auth.guard';
import { CaptureCoreService } from '../lead-capture/capture-core.service';
import { AgentToolsService } from './agent-tools.service';
import { AgentCalendarService } from './agent-calendar.service';
import type { ConversationClaims } from './conversation-token';
import { ConversationTokenGuard } from './conversation-token.guard';
import { allowedHosts } from './allowed-hosts';
import { validateReply } from './reply-validator';
import {
  AlertsPreferenceDto,
  CompanyInfoDto,
  AvailabilityDto,
  BookAppointmentDto,
  HandoffDto,
  PropertyDetailDto,
  RegisterAppointmentDto,
  ReplySentDto,
  SaveLeadDataDto,
  SearchPropertiesDto,
  ValidateReplyDto,
  AgentBaseDto,
} from './dto/agent-tools.dto';

type Req = { conversation: ConversationClaims };

const DEFAULT_FALLBACK =
  'Déjame confirmarlo con un asesor para no darte un dato incorrecto 🙌 En un momento te escribe.';

/**
 * Herramientas del agente de ventas (BRE-31). Todas por POST, con JWT de transporte (n8n) y
 * token de conversación (lead + conversación fijados por el backend). Consultas predefinidas:
 * no hay SQL libre ni escritura fuera de este lead.
 */
@Controller('internal/agent')
@UseGuards(InternalAuthGuard, ConversationTokenGuard)
export class AgentToolsController {
  constructor(
    private readonly tools: AgentToolsService,
    private readonly calendar: AgentCalendarService,
    private readonly prisma: PrismaService,
    private readonly core: CaptureCoreService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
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

  @Post('company/info')
  @HttpCode(200)
  company(@Body() dto: CompanyInfoDto) {
    return this.tools.companyInfo(dto.tema);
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
    return this.calendar.book(req.conversation, { inicio: dto.inicio, codigo: dto.codigo });
  }

  @Post('handoff')
  @HttpCode(200)
  handoff(@Req() req: Req, @Body() dto: HandoffDto) {
    return this.tools.handoff(req.conversation, dto.motivo);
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

  /** Valida la respuesta antes de enviarla; si se bloquea devuelve el mensaje seguro. */
  @Post('reply/validate')
  @HttpCode(200)
  async validate(@Req() req: Req, @Body() dto: ValidateReplyDto) {
    const { lid, cid } = req.conversation;
    const [settings, lead, botHistory] = await Promise.all([
      this.prisma.leadCaptureSettings.findFirst(),
      this.prisma.lead.findUnique({ where: { id: lid } }),
      // Lo que el bot ya dijo en esta conversación (cada mensaje pasó este validador al enviarse).
      this.prisma.message.findMany({
        where: { conversationId: cid, senderType: MessageSender.BOT },
        orderBy: { sentAt: 'desc' },
        take: 30,
        select: { content: true },
      }),
    ]);
    const leadFacts = lead
      ? { firstName: lead.firstName, lastName: lead.lastName, email: lead.email, refCode: lead.refCode }
      : null;
    const result = validateReply({
      reply: dto.reply,
      intent: dto.intent,
      // Fuentes válidas de cifras: herramientas de este turno, datos del lead, número de la empresa y lo que el
      // bot ya dijo antes (si en el turno anterior buscar_propiedades dio "200 m²", repetirlo no es inventarlo).
      facts: [
        ...(dto.facts ?? []),
        leadFacts,
        { empresa: settings?.companyWaNumber ?? null },
        { dicho_antes: botHistory.map((m) => m.content ?? '').filter(Boolean) },
      ],
      maxEmojisPerMessage: settings?.maxEmojisPerMessage ?? 1,
      allowedHosts: allowedHosts(),
      previousBotMessage: botHistory[0]?.content ?? null,
    });

    const streakKey = `bre:agent-blocks:${cid}`;
    let blockedStreak = 0;
    if (result.status === 'BLOCKED') {
      blockedStreak = await this.redis.incr(streakKey).catch(() => 1);
      await this.redis.expire(streakKey, 3600).catch(() => undefined);
      // El mensaje de respaldo promete que un asesor escribe: en el primer bloqueo se le avisa (el segundo
      // seguido ya lo resuelve n8n con el traspaso, que también notifica).
      if (blockedStreak < 2 && lead) {
        await this.core
          .notifyOwnerOrAdmins(
            lead.assignedUserId,
            'El asistente no pudo responder',
            `${lead.firstName ?? lead.refCode}: se envió el mensaje de respaldo ("un asesor te escribe"). Motivo: ${result.violations.join(', ')}.`,
            lead,
          )
          .catch(() => undefined);
      }
    } else {
      await this.redis.del(streakKey).catch(() => undefined);
    }

    const guide = (settings?.guideMessages ?? {}) as Record<string, string>;
    const fallback = guide.no_data || DEFAULT_FALLBACK;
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
      },
    });

    return {
      status: result.status,
      messages: result.status === 'BLOCKED' ? [fallback] : result.messages,
      violations: result.violations,
      blockedStreak,
      /** Dos bloqueos seguidos: n8n reintenta una vez con el modelo mayor o pasa a un asesor. */
      escalate: blockedStreak >= 2,
    };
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
    const lead = await this.prisma.lead.findUnique({ where: { id: lid }, select: { firstResponseAt: true } });
    if (lead && !lead.firstResponseAt) {
      await this.prisma.lead.update({ where: { id: lid }, data: { firstResponseAt: now } });
    }
    return { ok: true };
  }
}
