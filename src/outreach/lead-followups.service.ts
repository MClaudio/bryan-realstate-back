import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import {
  AlertsPreference,
  AppointmentStatus,
  IdentityKind,
  LeadStage,
  MessageDirection,
  MessageSender,
  Prisma,
  PropertyStatus,
  WhatsappLineCode,
} from '@prisma/client';
import type Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS_CLIENT } from '../redis/redis.module';
import { N8nClientService } from '../integrations/n8n/n8n-client.service';
import { CLOSED_STAGES, CaptureCoreService } from '../lead-capture/capture-core.service';
import { ContactGuardService } from '../lead-capture/contact-guard.service';
import { EvolutionApiService } from '../lead-capture/evolution-api.service';
import { EvolutionProcessor } from '../lead-capture/evolution.processor';
import { WhatsappLinesService } from '../lead-capture/whatsapp-lines.service';
import { toE164 } from '../lead-capture/utils/phone';
import { whatsappQualityIsPoor } from '../lead-capture/utils/wa-quality';
import { ecuadorWallClock, type WeeklySchedule } from '../lead-capture/utils/schedule';
import type { ContactPreferences } from '../agent/client-profile';
import { clientAllows, nextAllowedSlot } from '../property-alerts/alert-schedule';
import { resolveReminderLine } from './appointment-reminders.service';
import { FOLLOWUP_BUTTONS, greetingName, interestLabel, renderAgreedFollowupText, renderFollowup, renderFollowupText } from './outreach-rules';

interface FollowupOpts {
  days: number;
  max: number;
  templateName: string;
  whatsappLine?: WhatsappLineCode | null;
  otherChannelsLine?: WhatsappLineCode | null;
  /** Lo acordó con el cliente: no cuenta el máximo ni que el último mensaje sea suyo. */
  agreed?: boolean;
}

/** Máximo de seguimientos por pasada (una por hora): cuida la calidad del número. */
const MAX_PER_RUN = 20;
/** Un seguimiento acordado que no pudo salir en estos días ya no tiene sentido. */
const AGREED_EXPIRES_DAYS = 7;
/** Tipos de evento que cuentan como un seguimiento hecho. */
export const FOLLOWUP_EVENTS = ['seguimiento', 'seguimiento_asesor'];

const LEAD_INCLUDE = {
  identity: { select: { kind: true, externalId: true, displayName: true } },
  client: { select: { firstName: true, phone: true, alertsPreference: true, contactPreferences: true } },
  property: {
    select: { code: true, propertyType: true, referenceSector: true, isPublic: true, status: true, deletedAt: true, city: { select: { name: true } } },
  },
} satisfies Prisma.LeadInclude;
type LeadRow = Prisma.LeadGetPayload<{ include: typeof LEAD_INCLUDE }>;

const leadName = (lead: LeadRow) =>
  [lead.firstName, lead.lastName].filter(Boolean).join(' ') || lead.identity.displayName || lead.identity.externalId;

export type FollowupOutcome =
  | 'sent'
  | 'failed'
  | 'asesor'
  | 'sin_responder'
  | 'maximo'
  | 'cita_pendiente'
  | 'sin_telefono'
  | 'opted_out'
  | 'blacklist'
  | 'canal_sin_linea'
  | 'restriccion_cliente'
  | 'ya_escribio';

/**
 * Fase 8 · BRE-43: seguimiento de leads fríos. Un lead INTERESADO al que se le respondió y no volvió
 * a escribir en `followupAfterDays` días recibe la plantilla de marketing `seguimiento_interes`
 * (máximo `followupMax` veces desde su último mensaje). Si lo atiende un asesor (bot pausado), en vez
 * de la plantilla se le avisa al asesor.
 * Antes que esos salen los acordados con el cliente (`agreedFollowupAt`), que no dependen de `followupsEnabled`.
 */
@Injectable()
export class LeadFollowupsService {
  private readonly logger = new Logger(LeadFollowupsService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly n8n: N8nClientService,
    private readonly core: CaptureCoreService,
    private readonly guard: ContactGuardService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly lines: WhatsappLinesService,
    private readonly evolution: EvolutionApiService,
    private readonly evolutionProcessor: EvolutionProcessor,
  ) {}

  @Cron('20 * * * *')
  async tick(): Promise<void> {
    if (this.config.get<string>('LEAD_CAPTURE_ENABLED') !== 'true') return;
    const lock = await this.redis.set('bre:followups-lock', '1', 'EX', 3000, 'NX').catch(() => null);
    if (lock !== 'OK') return;
    try {
      const r = await this.run(new Date());
      if (r.sent || r.failed || r.asesor) {
        this.logger.log(`Seguimientos: ${r.sent} enviados, ${r.failed} fallidos, ${r.asesor} avisos a asesores`);
      }
    } catch (error) {
      this.logger.error(`Seguimientos: ${error instanceof Error ? error.message : error}`);
    } finally {
      await this.redis.del('bre:followups-lock').catch(() => undefined);
    }
  }

  async run(now: Date): Promise<Record<FollowupOutcome, number>> {
    const counts = Object.fromEntries(
      ['sent', 'failed', 'asesor', 'sin_responder', 'maximo', 'cita_pendiente', 'sin_telefono', 'opted_out', 'blacklist', 'canal_sin_linea', 'restriccion_cliente', 'ya_escribio'].map((k) => [k, 0]),
    ) as Record<FollowupOutcome, number>;
    const s = await this.prisma.leadCaptureSettings.findFirst();
    if (!s) return counts;

    // Horario de envío general (el mismo de los avisos) y feriados.
    const window = {
      sendHours: (s.alertsSendHours as WeeklySchedule | null) ?? null,
      nonWorkingDays: (s.nonWorkingDays ?? []).map((d) => d.toISOString().slice(0, 10)),
    };
    if (nextAllowedSlot(now, window).getTime() !== now.getTime()) return counts;

    const opts: FollowupOpts = {
      days: s.followupAfterDays,
      max: s.followupMax,
      templateName: s.followupTemplateName || 'seguimiento_interes',
      whatsappLine: s.followupWhatsappLine,
      otherChannelsLine: s.followupOtherChannelsLine,
    };
    // Los que pidió el cliente: son pocos y los espera, así que no los frena la calidad del número.
    const agreed = await this.prisma.lead.findMany({
      where: {
        agreedFollowupAt: { lte: now, gte: new Date(now.getTime() - AGREED_EXPIRES_DAYS * 86400_000) },
        stage: { notIn: CLOSED_STAGES },
      },
      include: LEAD_INCLUDE,
      orderBy: { agreedFollowupAt: 'asc' },
      take: MAX_PER_RUN,
    });
    for (const lead of agreed) counts[await this.processAgreed(lead, now, opts)] += 1;

    if (!s.followupsEnabled) return counts;
    if (await whatsappQualityIsPoor(this.prisma)) return counts;

    const cutoff = new Date(now.getTime() - s.followupAfterDays * 86400_000);
    const leads = await this.prisma.lead.findMany({
      where: {
        stage: LeadStage.INTERESADO,
        followupsStopped: false,
        lastMessageAt: { lte: cutoff },
        OR: [{ followupSentAt: null }, { followupSentAt: { lte: cutoff } }],
        // Con uno acordado por delante, este espera.
        AND: [{ OR: [{ agreedFollowupAt: null }, { agreedFollowupAt: { lte: now } }] }],
      },
      include: LEAD_INCLUDE,
      orderBy: { lastMessageAt: 'asc' },
      take: 100,
    });

    let sent = 0;
    for (const lead of leads) {
      if (sent >= MAX_PER_RUN) break;
      const outcome = await this.process(lead, now, opts);
      counts[outcome] += 1;
      if (outcome === 'sent' || outcome === 'failed') sent += 1;
    }
    return counts;
  }

  /**
   * Revisa un lead. Los descartes que no cambian de una hora a otra (sin teléfono, máximo alcanzado…)
   * marcan `followupSentAt` para no volver a revisarlo hasta el próximo período.
   */
  async process(lead: LeadRow, now: Date, opts: FollowupOpts): Promise<FollowupOutcome> {
    const outcome = await this.evaluate(lead, now, opts);
    if (outcome !== 'sent' && outcome !== 'failed' && outcome !== 'asesor' && outcome !== 'restriccion_cliente') {
      await this.prisma.lead.update({ where: { id: lead.id }, data: { followupSentAt: now } });
    }
    return outcome;
  }

  /** Seguimiento acordado con el cliente: sale una sola vez y, si no se puede enviar, le toca al asesor. */
  private async processAgreed(lead: LeadRow, now: Date, opts: FollowupOpts): Promise<FollowupOutcome> {
    const outcome = await this.evaluate(lead, now, { ...opts, agreed: true });
    // El cliente pidió no ser contactado a esta hora: se prueba en la próxima.
    if (outcome === 'restriccion_cliente') return outcome;
    await this.prisma.lead.update({ where: { id: lead.id }, data: { agreedFollowupAt: null } });
    if (['sent', 'ya_escribio', 'cita_pendiente'].includes(outcome)) return outcome;
    await this.core.addEvent(lead.id, 'seguimiento_asesor', { acordado: true, motivo: outcome }, 'sistema');
    await this.core.notifyOwnerOrAdmins(
      lead.assignedUserId,
      'Seguimiento acordado con un cliente',
      `${leadName(lead)} quedó en que hoy se le escribía para saber su decisión${lead.property ? ` (${lead.property.code})` : ''}. El asistente no pudo hacerlo: escríbele tú.`,
      lead,
      { push: true },
    );
    return 'asesor';
  }

  /**
   * El asistente avisó a un asesor (oferta, queja, dato que falta) y nadie del equipo ha escrito desde entonces.
   * El traspaso no pausa al asistente, así que se mira el historial. "Reactivar" en la plataforma lo da por atendido.
   */
  private async awaitingAdvisor(leadId: string): Promise<boolean> {
    const last = await this.prisma.leadEvent.findFirst({
      where: { leadId, type: { in: ['traspaso', 'bot_reactivado'] } },
      orderBy: { createdAt: 'desc' },
      select: { type: true, createdAt: true },
    });
    if (last?.type !== 'traspaso') return false;
    const answered = await this.prisma.message.count({
      where: { conversation: { leadId }, senderType: MessageSender.AGENT, sentAt: { gt: last.createdAt } },
    });
    return answered === 0;
  }

  private async evaluate(lead: LeadRow, now: Date, opts: FollowupOpts): Promise<FollowupOutcome> {
    // 1) Solo si el último mensaje fue nuestro: si el cliente escribió y nadie respondió, no es "frío".
    const last = await this.prisma.message.findFirst({
      where: { conversation: { leadId: lead.id } },
      orderBy: { sentAt: 'desc' },
      select: { direction: true },
    });
    if (!opts.agreed && (!last || last.direction === MessageDirection.IN)) return 'sin_responder';

    // 2) Máximo de seguimientos desde el último mensaje del cliente.
    const lastIn = await this.prisma.message.findFirst({
      where: { conversation: { leadId: lead.id }, direction: MessageDirection.IN },
      orderBy: { sentAt: 'desc' },
      select: { sentAt: true },
    });
    if (opts.agreed && lastIn && ecuadorWallClock(lastIn.sentAt).ymd === ecuadorWallClock(now).ymd) return 'ya_escribio';
    const done = await this.prisma.leadEvent.count({
      where: { leadId: lead.id, type: { in: FOLLOWUP_EVENTS }, createdAt: { gt: lastIn?.sentAt ?? new Date(0) } },
    });
    if (!opts.agreed && done >= opts.max) return 'maximo';

    // 3) Con una visita por delante no hace falta seguimiento.
    const upcoming = await this.prisma.appointment.count({
      where: { leadId: lead.id, status: { in: [AppointmentStatus.AGENDADA, AppointmentStatus.CONFIRMADA] }, startsAt: { gt: now } },
    });
    if (upcoming) return 'cita_pendiente';

    // 4) Lo atiende un asesor: se le recuerda a él, no se escribe al cliente.
    if (lead.botPaused || (await this.awaitingAdvisor(lead.id))) {
      if (opts.agreed) return 'asesor';
      await this.prisma.lead.update({ where: { id: lead.id }, data: { followupSentAt: now } });
      await this.core.addEvent(lead.id, 'seguimiento_asesor', { dias: opts.days, numero: done + 1 }, 'sistema');
      await this.core.notifyOwnerOrAdmins(
        lead.assignedUserId,
        'Lead sin actividad',
        `${leadName(lead)} no escribe hace ${opts.days} días${lead.property ? ` (${lead.property.code})` : ''}. Retómalo cuando puedas.`,
        lead,
      );
      return 'asesor';
    }

    // 5) Contacto permitido.
    const phone =
      toE164(lead.client?.phone) ??
      (lead.identity.kind === IdentityKind.PHONE ? toE164(lead.identity.externalId) : null) ??
      toE164(lead.phone);
    if (!phone) return 'sin_telefono';
    if (lead.client?.alertsPreference === AlertsPreference.OPTED_OUT) return 'opted_out';
    if (await this.guard.isBlacklisted(phone)) return 'blacklist';
    const prefs = (lead.client?.contactPreferences ?? lead.contactPreferences ?? null) as ContactPreferences | null;
    if (!clientAllows(now, prefs)) return 'restriccion_cliente';

    // 6) Línea de envío: la misma por la que escribió (o la que fijó el admin); en otros canales, la que elija el admin.
    const conv = await this.prisma.conversation.findFirst({
      where: { leadId: lead.id },
      orderBy: { lastMessageAt: { sort: 'desc', nulls: 'last' } },
      select: { channel: true },
    });
    const lineCode = resolveReminderLine(conv?.channel ?? lead.source, opts.otherChannelsLine, opts.whatsappLine);
    if (!lineCode) return 'canal_sin_linea';

    // 7) Envío (la propiedad solo se nombra si sigue publicada).
    const p = lead.property;
    const property = p && p.isPublic && !p.deletedAt && p.status !== PropertyStatus.Vendido ? p : null;
    const known = greetingName(lead.firstName, lead.client?.firstName, lead.identity.displayName);
    const name = known;
    const interest = interestLabel(property);
    let ok = false;
    let messageId: string | null = null;
    let text = renderFollowup(name, interest);
    let buttons: readonly string[] | undefined = FOLLOWUP_BUTTONS;
    let error = '';
    if (lineCode === WhatsappLineCode.EMPRESA) {
      const res = await this.n8n.call<{ ok?: boolean; messageId?: string; error?: string }>(
        'bre-43-seguimiento-lead',
        {
          refId: lead.id,
          to: phone.replace(/\D/g, ''),
          templateName: opts.templateName,
          language: 'es',
          bodyParams: [name, interest],
          buttonPayloads: ['info', 'no', 'baja'].map((x) => `seguimiento:${lead.id}:${x}`),
        },
        30_000,
      );
      ok = res.ok && res.data?.ok === true;
      messageId = res.data?.messageId ?? null;
      error = ok ? '' : String(res.data?.error ?? res.error ?? 'Sin respuesta de n8n').slice(0, 300);
    } else {
      // Línea del asesor: texto libre por Evolution, registrado como mensaje del bot (no pausa la conversación).
      const greeting = known === 'cliente' ? null : known;
      text = opts.agreed ? renderAgreedFollowupText(now, greeting, property && interest) : renderFollowupText(now, greeting, interest);
      buttons = undefined;
      const line = await this.lines.byCode(lineCode);
      if (!line?.isActive || !line.evolutionInstance) {
        error = `La línea ${lineCode} (Evolution) no está activa o no tiene instancia`;
      } else {
        const sent = await this.evolution.sendText(line.evolutionInstance, phone, text);
        ok = sent.ok;
        if (sent.ok) {
          messageId = sent.messageId ?? null;
          if (sent.messageId) {
            await this.evolutionProcessor
              .registerOutbound({ instance: line.evolutionInstance, messageId: sent.messageId, phone, text, senderType: 'BOT' })
              .catch(() => undefined);
          }
        } else error = sent.error;
      }
    }
    // Aunque falle, se marca la fecha: se reintenta en el próximo período y no cada hora.
    await this.prisma.lead.update({ where: { id: lead.id }, data: { followupSentAt: now } });
    if (ok) {
      await this.core.addEvent(
        lead.id,
        'seguimiento',
        { numero: done + 1, ...(opts.agreed ? { acordado: true } : {}), linea: lineCode, texto: text, ...(buttons ? { botones: buttons } : {}), messageId, ok: true },
        'sistema',
      );
      return 'sent';
    }
    await this.core.addEvent(lead.id, 'seguimiento_fallido', { error, linea: lineCode }, 'sistema');
    this.logger.warn(`Seguimiento del lead ${lead.id} no enviado por ${lineCode}: ${error}`);
    return 'failed';
  }
}
