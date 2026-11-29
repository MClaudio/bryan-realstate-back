import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { AppointmentStatus, IdentityKind, Prisma } from '@prisma/client';
import type Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS_CLIENT } from '../redis/redis.module';
import { N8nClientService } from '../integrations/n8n/n8n-client.service';
import { CaptureCoreService } from '../lead-capture/capture-core.service';
import { ContactGuardService } from '../lead-capture/contact-guard.service';
import { toE164 } from '../lead-capture/utils/phone';
import type { ContactPreferences } from '../agent/client-profile';
import {
  REMINDER_BUTTONS,
  ReminderKind,
  greetingName,
  reminderDecision,
  renderReminder,
  visitTarget,
  whenLabel,
} from './outreach-rules';

const APPT_INCLUDE = {
  property: { select: { code: true, propertyType: true, referenceSector: true, city: { select: { name: true } } } },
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
 * Fase 8 · BRE-40: recordatorios de visitas 24 h y 2 h antes, por WhatsApp Cloud API (línea EMPRESA)
 * con la plantilla de utilidad `recordatorio_visita`. El backend decide cuándo (ventana de cada
 * recordatorio, 07:00–21:00 y restricciones del cliente); n8n solo envía la plantilla.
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
    const kinds: ReminderKind[] = [...(s.reminder24h ? ['24h' as const] : []), ...(s.reminder2h ? ['2h' as const] : [])];
    if (!kinds.length) return result;

    const appts = await this.prisma.appointment.findMany({
      where: {
        status: { in: [AppointmentStatus.AGENDADA, AppointmentStatus.CONFIRMADA] },
        startsAt: { gt: now, lte: new Date(now.getTime() + 25 * 3600_000) },
        OR: [{ reminder24hSent: false }, { reminder2hSent: false }],
      },
      include: APPT_INCLUDE,
      orderBy: { startsAt: 'asc' },
      take: 100,
    });

    for (const appt of appts) {
      for (const kind of kinds) {
        if (kind === '24h' ? appt.reminder24hSent : appt.reminder2hSent) continue;
        const prefs = (appt.client?.contactPreferences ?? appt.lead?.contactPreferences ?? null) as ContactPreferences | null;
        const decision = reminderDecision(appt, kind, now, prefs);
        if (decision.action === 'wait') continue;
        if (decision.action === 'skip') {
          await this.markSkipped(appt, kind, decision.reason);
          result.skipped += 1;
          continue;
        }
        const outcome = await this.send(appt, kind, now, s.reminderTemplateName || 'recordatorio_visita');
        result[outcome] += 1;
      }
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

  /** Marca el recordatorio como resuelto solo si nadie lo tomó antes (evita envíos dobles). */
  private async claim(appt: ApptRow, kind: ReminderKind): Promise<boolean> {
    const flag = kind === '24h' ? 'reminder24hSent' : 'reminder2hSent';
    const { count } = await this.prisma.appointment.updateMany({
      where: { id: appt.id, [flag]: false },
      data: { [flag]: true },
    });
    return count === 1;
  }

  private async markSkipped(appt: ApptRow, kind: ReminderKind, reason: string) {
    if (!(await this.claim(appt, kind))) return;
    if (appt.leadId) await this.core.addEvent(appt.leadId, 'recordatorio', { appointmentId: appt.id, tipo: kind, omitido: reason }, 'sistema');
  }

  private async send(appt: ApptRow, kind: ReminderKind, now: Date, templateName: string): Promise<'sent' | 'failed' | 'skipped'> {
    const phone = this.phoneOf(appt);
    if (!phone) {
      await this.markSkipped(appt, kind, 'sin_telefono');
      return 'skipped';
    }
    if (await this.guard.isBlacklisted(phone)) {
      await this.markSkipped(appt, kind, 'blacklist');
      return 'skipped';
    }
    if (!(await this.claim(appt, kind))) return 'skipped';

    const name = greetingName(appt.lead?.firstName, appt.client?.firstName, appt.lead?.identity.displayName);
    const target = visitTarget(appt.property);
    const when = whenLabel(appt.startsAt, now);
    const res = await this.n8n.call<{ ok?: boolean; messageId?: string; error?: string }>(
      'bre-40-recordatorio-cita',
      {
        refId: appt.id,
        to: phone.replace(/\D/g, ''),
        templateName,
        language: 'es',
        bodyParams: [name, target, when],
        buttonPayloads: [`cita:${appt.id}:ok`, `cita:${appt.id}:cambiar`],
      },
      30_000,
    );
    const ok = res.ok && res.data?.ok === true;
    const error = ok ? null : String(res.data?.error ?? res.error ?? 'Sin respuesta de n8n').slice(0, 300);
    await this.prisma.appointment.update({
      where: { id: appt.id },
      data: ok
        ? { [kind === '24h' ? 'reminder24hAt' : 'reminder2hAt']: new Date(), reminderError: null }
        : { reminderError: `${kind}: ${error}` },
    });
    if (appt.leadId) {
      await this.core.addEvent(
        appt.leadId,
        'recordatorio',
        {
          appointmentId: appt.id,
          tipo: kind,
          ok,
          ...(ok ? { texto: renderReminder(name, target, when), botones: REMINDER_BUTTONS, messageId: res.data?.messageId ?? null } : { error }),
        },
        'sistema',
      );
    }
    if (!ok) this.logger.warn(`Recordatorio ${kind} de la cita ${appt.id} no enviado: ${error}`);
    return ok ? 'sent' : 'failed';
  }
}
