import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { AppointmentStatus, IdentityKind, LeadChannel, Prisma, WhatsappLineCode } from '@prisma/client';
import type Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS_CLIENT } from '../redis/redis.module';
import { N8nClientService } from '../integrations/n8n/n8n-client.service';
import { CaptureCoreService } from '../lead-capture/capture-core.service';
import { ContactGuardService } from '../lead-capture/contact-guard.service';
import { EvolutionApiService } from '../lead-capture/evolution-api.service';
import { EvolutionProcessor } from '../lead-capture/evolution.processor';
import { WhatsappLinesService } from '../lead-capture/whatsapp-lines.service';
import { toE164 } from '../lead-capture/utils/phone';
import type { ContactPreferences } from '../agent/client-profile';
import {
  NO_LOCATION_TEXT,
  REMINDER_BUTTONS,
  REMINDER_MINUTES_DEFAULT,
  greetingName,
  reminderDecision,
  renderReminder,
  renderReminderText,
  visitTarget,
  whenLabel,
} from './outreach-rules';

const APPT_INCLUDE = {
  property: {
    select: { code: true, propertyType: true, referenceSector: true, locationUrl: true, city: { select: { name: true } } },
  },
  client: { select: { firstName: true, phone: true, contactPreferences: true } },
  lead: {
    select: {
      id: true,
      firstName: true,
      phone: true,
      contactPreferences: true,
      identity: { select: { kind: true, externalId: true, displayName: true } },
    },
  },
} satisfies Prisma.AppointmentInclude;
type ApptRow = Prisma.AppointmentGetPayload<{ include: typeof APPT_INCLUDE }>;

export interface ReminderRunResult {
  sent: number;
  failed: number;
  skipped: number;
}

/**
 * Línea por la que sale el recordatorio de una cita (Polo/ADMIN nunca atiende clientes):
 * - agendada por WhatsApp: la que elige el admin (`whatsappLine`) o, si no eligió, la misma por la que escribió
 *   el cliente (ASESOR → Evolution; EMPRESA → Cloud API);
 * - cualquier otro canal (Messenger, Instagram, web, comentarios, citas manuales): la que elige el admin
 *   (`otherChannelsLine`), o ninguna si está desactivada (null).
 */
export function resolveReminderLine(
  channel: LeadChannel | null | undefined,
  otherChannelsLine: WhatsappLineCode | null | undefined,
  whatsappLine?: WhatsappLineCode | null,
): WhatsappLineCode | null {
  const valid = (l: WhatsappLineCode | null | undefined) => (l && l !== WhatsappLineCode.ADMIN ? l : null);
  if (channel === LeadChannel.WHATSAPP_ASESOR) return valid(whatsappLine) ?? WhatsappLineCode.ASESOR;
  if (channel === LeadChannel.WHATSAPP_CLOUD) return valid(whatsappLine) ?? WhatsappLineCode.EMPRESA;
  return valid(otherChannelsLine);
}

/**
 * Recordatorio único de la visita al cliente, `reminderMinutesBefore` minutos antes (editable en Configuración),
 * con el link de Google Maps de la propiedad. Sale por la misma línea de WhatsApp por la que el cliente agendó
 * (ASESOR: texto libre por Evolution; EMPRESA: plantilla `recordatorio_visita_ubicacion` por Cloud API vía n8n/BRE-40).
 * Si agendó por otro canal, usa la línea elegida por el admin (por defecto desactivado).
 * El backend decide cuándo y por dónde; n8n solo envía la plantilla de Cloud API.
 */
@Injectable()
export class AppointmentRemindersService {
  private readonly logger = new Logger(AppointmentRemindersService.name);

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

  @Cron('*/5 * * * *')
  async tick(): Promise<void> {
    if (this.config.get<string>('LEAD_CAPTURE_ENABLED') !== 'true') return;
    const lock = await this.redis.set('bre:reminders-lock', '1', 'EX', 240, 'NX').catch(() => null);
    if (lock !== 'OK') return;
    try {
      const r = await this.run(new Date());
      if (r.sent || r.failed) this.logger.log(`Recordatorios: ${r.sent} enviados, ${r.failed} fallidos, ${r.skipped} omitidos`);
    } catch (error) {
      this.logger.error(`Recordatorios: ${error instanceof Error ? error.message : error}`);
    } finally {
      await this.redis.del('bre:reminders-lock').catch(() => undefined);
    }
  }

  async run(now: Date): Promise<ReminderRunResult> {
    const result: ReminderRunResult = { sent: 0, failed: 0, skipped: 0 };
    const s = await this.prisma.leadCaptureSettings.findFirst();
    if (!s?.remindersEnabled) return result;
    const minutes = s.reminderMinutesBefore || REMINDER_MINUTES_DEFAULT;

    const appts = await this.prisma.appointment.findMany({
      where: {
        status: { in: [AppointmentStatus.AGENDADA, AppointmentStatus.CONFIRMADA] },
        startsAt: { gt: now, lte: new Date(now.getTime() + minutes * 60_000) },
        reminderSent: false,
      },
      include: APPT_INCLUDE,
      orderBy: { startsAt: 'asc' },
      take: 100,
    });

    for (const appt of appts) {
      const prefs = (appt.client?.contactPreferences ?? appt.lead?.contactPreferences ?? null) as ContactPreferences | null;
      const decision = reminderDecision(appt, minutes, now, prefs);
      if (decision.action === 'wait') continue;
      if (decision.action === 'skip') {
        await this.markSkipped(appt, decision.reason);
        result.skipped += 1;
        continue;
      }
      const outcome = await this.send(appt, now, {
        templateName: s.reminderTemplateName || 'recordatorio_visita_ubicacion',
        otherChannelsLine: s.reminderOtherChannelsLine,
        whatsappLine: s.reminderWhatsappLine,
      });
      result[outcome] += 1;
    }
    return result;
  }

  private phoneOf(appt: ApptRow): string | null {
    return (
      toE164(appt.client?.phone) ??
      (appt.lead?.identity.kind === IdentityKind.PHONE ? toE164(appt.lead.identity.externalId) : null) ??
      toE164(appt.lead?.phone)
    );
  }

  /** Canal por el que se agendó; en citas manuales, el de la conversación más reciente del lead. */
  private async channelOf(appt: ApptRow): Promise<LeadChannel | null> {
    if (appt.channel) return appt.channel;
    if (!appt.leadId) return null;
    const conv = await this.prisma.conversation.findFirst({
      where: { leadId: appt.leadId },
      orderBy: { lastMessageAt: { sort: 'desc', nulls: 'last' } },
      select: { channel: true },
    });
    return conv?.channel ?? null;
  }

  /** Marca el recordatorio como resuelto solo si nadie lo tomó antes (evita envíos dobles). */
  private async claim(appt: ApptRow): Promise<boolean> {
    const { count } = await this.prisma.appointment.updateMany({
      where: { id: appt.id, reminderSent: false },
      data: { reminderSent: true },
    });
    return count === 1;
  }

  private async release(appt: ApptRow) {
    await this.prisma.appointment.updateMany({ where: { id: appt.id, reminderSent: true, reminderAt: null }, data: { reminderSent: false } });
  }

  private async markSkipped(appt: ApptRow, reason: string) {
    if (!(await this.claim(appt))) return;
    if (appt.leadId) await this.core.addEvent(appt.leadId, 'recordatorio', { appointmentId: appt.id, omitido: reason }, 'sistema');
  }

  private async send(
    appt: ApptRow,
    now: Date,
    cfg: { templateName: string; otherChannelsLine: WhatsappLineCode | null; whatsappLine: WhatsappLineCode | null },
  ): Promise<'sent' | 'failed' | 'skipped'> {
    const phone = this.phoneOf(appt);
    if (!phone) {
      await this.markSkipped(appt, 'sin_telefono');
      return 'skipped';
    }
    if (await this.guard.isBlacklisted(phone)) {
      await this.markSkipped(appt, 'blacklist');
      return 'skipped';
    }
    const lineCode = resolveReminderLine(await this.channelOf(appt), cfg.otherChannelsLine, cfg.whatsappLine);
    if (!lineCode) {
      await this.markSkipped(appt, 'canal_sin_linea');
      return 'skipped';
    }
    if (!(await this.claim(appt))) return 'skipped';

    const known = greetingName(appt.lead?.firstName, appt.client?.firstName, appt.lead?.identity.displayName);
    const name = known === 'cliente' ? null : known;
    const target = visitTarget(appt.property);
    const when = whenLabel(appt.startsAt, now);
    const locationUrl = appt.property?.locationUrl?.trim() || null;

    const out =
      lineCode === WhatsappLineCode.EMPRESA
        ? await this.sendTemplate(appt, phone, cfg.templateName, { name: name ?? 'cliente', target, when, locationUrl })
        : await this.sendText(appt, phone, lineCode, renderReminderText(now, name, target, when, locationUrl));

    await this.prisma.appointment.update({
      where: { id: appt.id },
      data: out.ok ? { reminderAt: new Date(), reminderVia: lineCode, reminderError: null } : { reminderError: out.error },
    });
    if (appt.leadId) {
      await this.core.addEvent(
        appt.leadId,
        'recordatorio',
        {
          appointmentId: appt.id,
          linea: lineCode,
          ok: out.ok,
          ...(out.ok ? { texto: out.text, ...(out.buttons ? { botones: out.buttons } : {}) } : { error: out.error }),
        },
        'sistema',
      );
    }
    if (!out.ok) {
      this.logger.warn(`Recordatorio de la cita ${appt.id} no enviado por ${lineCode}: ${out.error}`);
      // Por Evolution el fallo es seguro (no salió nada): se reintenta en el siguiente ciclo mientras siga la ventana.
      if (lineCode !== WhatsappLineCode.EMPRESA) await this.release(appt);
    }
    return out.ok ? 'sent' : 'failed';
  }

  /** Línea EMPRESA: plantilla de utilidad por Cloud API (n8n BRE-40). */
  private async sendTemplate(
    appt: ApptRow,
    phone: string,
    templateName: string,
    v: { name: string; target: string; when: string; locationUrl: string | null },
  ): Promise<{ ok: true; text: string; buttons: readonly string[] } | { ok: false; error: string }> {
    const res = await this.n8n.call<{ ok?: boolean; messageId?: string; error?: string }>(
      'bre-40-recordatorio-cita',
      {
        refId: appt.id,
        to: phone.replace(/\D/g, ''),
        templateName,
        language: 'es',
        bodyParams: [v.name, v.target, v.when, v.locationUrl ?? NO_LOCATION_TEXT],
        buttonPayloads: [`cita:${appt.id}:ok`, `cita:${appt.id}:cambiar`],
      },
      30_000,
    );
    if (res.ok && res.data?.ok === true) {
      return { ok: true, text: renderReminder(v.name, v.target, v.when, v.locationUrl), buttons: REMINDER_BUTTONS };
    }
    return { ok: false, error: String(res.data?.error ?? res.error ?? 'Sin respuesta de n8n').slice(0, 300) };
  }

  /** Líneas ASESOR y ADMIN: texto libre por Evolution. */
  private async sendText(
    appt: ApptRow,
    phone: string,
    lineCode: WhatsappLineCode,
    text: string,
  ): Promise<{ ok: true; text: string; buttons?: undefined } | { ok: false; error: string }> {
    const line = await this.lines.byCode(lineCode);
    if (!line?.isActive || !line.evolutionInstance) {
      return { ok: false, error: `La línea ${lineCode} (Evolution) no está activa o no tiene instancia` };
    }
    const sent = await this.evolution.sendText(line.evolutionInstance, phone, text);
    if (!sent.ok) return { ok: false, error: sent.error };
    // En la línea ASESOR el eco fromMe no debe pausar al bot ni parecer una respuesta del asesor.
    if (lineCode === WhatsappLineCode.ASESOR && sent.messageId) {
      await this.evolutionProcessor
        .registerOutbound({ instance: line.evolutionInstance, messageId: sent.messageId, phone, text, senderType: 'BOT' })
        .catch((error) => this.logger.warn(`Recordatorio ${appt.id}: no se pudo registrar el mensaje saliente: ${(error as Error).message}`));
    }
    return { ok: true, text };
  }
}
