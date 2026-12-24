import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import type Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS_CLIENT } from '../redis/redis.module';
import { CaptureCoreService } from '../lead-capture/capture-core.service';
import type { WeeklySchedule } from '../lead-capture/utils/schedule';
import { nextAllowedSlot } from '../property-alerts/alert-schedule';
import { LeadsService } from './leads.service';
import { LeadAttention, leadsNeedingAttention } from './lead-attention';

export const ATTENTION_EVENT = 'alerta_sin_atender';
/** Lo que lleva más tiempo quieto se ve en la pantalla, pero ya no se avisa: evita una avalancha de avisos. */
const MAX_AGE_MS = 4 * 24 * 3600_000;
const MAX_PER_RUN = 20;

const elapsed = (since: Date, now: Date) => {
  const hours = Math.floor((now.getTime() - since.getTime()) / 3600_000);
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? '1 día' : `${days} días`;
};

/**
 * Avisa al asesor (o a los ADMIN, si el lead no tiene) cuando un lead lleva más de 2 horas quieto: el cliente
 * espera respuesta, o ya se le respondió y no volvió a escribir. Un solo aviso por espera; si el lead se mueve y
 * vuelve a quedarse quieto, se avisa otra vez. Fuera del horario de envío, el aviso espera a que abra.
 */
@Injectable()
export class LeadAttentionAlertsService {
  private readonly logger = new Logger(LeadAttentionAlertsService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly core: CaptureCoreService,
    private readonly leads: LeadsService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  @Cron('*/10 * * * *')
  async tick(): Promise<void> {
    if (this.config.get<string>('LEAD_CAPTURE_ENABLED') !== 'true') return;
    const lock = await this.redis
      .set('bre:attention-lock', '1', 'EX', 540, 'NX')
      .catch(() => null);
    if (lock !== 'OK') return;
    try {
      const sent = await this.run(new Date());
      if (sent) this.logger.log(`Leads sin atender: ${sent} avisos`);
    } catch (error) {
      this.logger.error(
        `Leads sin atender: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      await this.redis.del('bre:attention-lock').catch(() => undefined);
    }
  }

  async run(now: Date): Promise<number> {
    const settings = await this.prisma.leadCaptureSettings.findFirst();
    const slot = nextAllowedSlot(now, {
      sendHours: (settings?.alertsSendHours as WeeklySchedule | null) ?? null,
      nonWorkingDays: (settings?.nonWorkingDays ?? []).map((d) =>
        d.toISOString().slice(0, 10),
      ),
    });
    if (slot.getTime() !== now.getTime()) return 0;

    const due = [...(await leadsNeedingAttention(this.prisma, now))].filter(
      ([, a]) => now.getTime() - a.since.getTime() <= MAX_AGE_MS,
    );
    if (!due.length) return 0;
    const notified = await this.prisma.leadEvent.findMany({
      where: { type: ATTENTION_EVENT, leadId: { in: due.map(([id]) => id) } },
      orderBy: { createdAt: 'desc' },
      distinct: ['leadId'],
      select: { leadId: true, createdAt: true },
    });
    const lastNotice = new Map(notified.map((e) => [e.leadId, e.createdAt]));
    const pending = due
      .filter(([id, a]) => {
        const last = lastNotice.get(id);
        return !last || last < a.since;
      })
      .sort(([, a], [, b]) => a.since.getTime() - b.since.getTime())
      .slice(0, MAX_PER_RUN);

    let sent = 0;
    for (const [leadId, attention] of pending) {
      if (await this.notify(leadId, attention, now)) sent += 1;
    }
    return sent;
  }

  private async notify(
    leadId: string,
    { kind, since }: LeadAttention,
    now: Date,
  ): Promise<boolean> {
    const lead = await this.prisma.lead.findUnique({
      where: { id: leadId },
      include: {
        identity: true,
        client: true,
        property: { select: { code: true } },
      },
    });
    if (!lead) return false;
    const who = this.leads.displayName(lead);
    const time = elapsed(since, now);
    const interest = lead.property ? ` (${lead.property.code})` : '';
    const delivered = await this.core.notifyOwnerOrAdmins(
      lead.assignedUserId,
      kind === 'RESPONDER'
        ? 'Un cliente espera respuesta'
        : 'Lead sin movimiento',
      kind === 'RESPONDER'
        ? `${who} espera respuesta desde hace ${time}${interest}.`
        : `${who} no ha vuelto a escribir desde hace ${time}${interest}. Escríbele para retomar su interés.`,
      lead,
      { push: true },
    );
    if (!delivered) return false;
    await this.core.addEvent(
      leadId,
      ATTENTION_EVENT,
      { tipo: kind, desde: since.toISOString() },
      'sistema',
    );
    return true;
  }
}
