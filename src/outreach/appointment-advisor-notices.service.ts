import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AppointmentStatus, IdentityKind, NotificationActionType, Prisma, WhatsappLineCode } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EvolutionApiService } from '../lead-capture/evolution-api.service';
import { WhatsappLinesService } from '../lead-capture/whatsapp-lines.service';
import { toE164 } from '../lead-capture/utils/phone';
import { TYPE_LABEL } from '../agent/property-labels';
import { whenLabel } from './outreach-rules';

/** Minutos antes de la visita en que se recuerda al agente asignado. */
export const ADVISOR_REMINDER_MIN = 40;
const ACTIVE = [AppointmentStatus.AGENDADA, AppointmentStatus.CONFIRMADA];

const APPT_INCLUDE = {
  assignedUser: { select: { id: true, firstName: true, lastName: true, phone: true } },
  property: { select: { code: true, propertyType: true, address: true, locationUrl: true, city: { select: { name: true } } } },
  client: { select: { firstName: true, lastName: true, phone: true } },
  lead: {
    select: {
      id: true,
      refCode: true,
      firstName: true,
      lastName: true,
      phone: true,
      identity: { select: { kind: true, externalId: true } },
      client: { select: { phone: true } },
    },
  },
} satisfies Prisma.AppointmentInclude;
type ApptRow = Prisma.AppointmentGetPayload<{ include: typeof APPT_INCLUDE }>;

export type NoticeResult = 'sent' | 'no_phone' | 'failed' | 'skipped';

/**
 * Avisos al agente (usuario) que atiende una visita, por WhatsApp desde la línea ADMIN (Evolution):
 * - al asignarle la cita;
 * - ADVISOR_REMINDER_MIN minutos antes.
 * La cita es la fuente de verdad: si Evolution falla, queda el error y se reintenta cada 5 minutos.
 * Los mensajes salientes de la línea ADMIN no generan eco (EvolutionProcessor los ignora: "respuesta_polo").
 */
@Injectable()
export class AppointmentAdvisorNoticesService {
  private readonly logger = new Logger(AppointmentAdvisorNoticesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly evolution: EvolutionApiService,
    private readonly lines: WhatsappLinesService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Avisa al agente que le asignaron la cita. opts.inApp crea además la notificación de la plataforma
   * (también por el navegador); los reintentos programados solo reintentan el WhatsApp.
   */
  async noticeAssigned(appointmentId: string, opts: { inApp?: boolean } = { inApp: true }, now = new Date()): Promise<NoticeResult> {
    const appt = await this.load(appointmentId);
    if (!appt?.assignedUserId || !appt.assignedUser || !ACTIVE.includes(appt.status as (typeof ACTIVE)[number])) return 'skipped';

    // Reclama el aviso: si otro proceso ya lo envió para este mismo agente, no se repite.
    const { count } = await this.prisma.appointment.updateMany({
      where: { id: appt.id, assignedUserId: appt.assignedUserId, assignedNoticeAt: null },
      data: { assignedNoticeAt: now },
    });
    if (count === 0) return 'skipped';

    const phone = toE164(appt.assignedUser.phone);
    if (opts.inApp) {
      await this.notifications
        .createForUser({
          userId: appt.assignedUserId,
          title: 'Te asignaron una visita',
          message: `${this.summary(appt, now)}${phone ? '' : ' · Agrega tu número de WhatsApp en tu perfil para recibir los avisos y el recordatorio.'}`,
          path: `/admin/citas?cita=${appt.id}`,
          actionType: NotificationActionType.NAVIGATE,
          entityType: 'appointment',
          entityId: appt.id,
          push: true,
        })
        .catch((error) => this.logger.warn(`No se pudo notificar la asignación ${appt.id}: ${(error as Error).message}`));
    }

    if (!phone) {
      await this.setError(appt.id, 'El agente no tiene número de WhatsApp en su perfil');
      return 'no_phone';
    }
    const result = await this.send(phone, this.assignedText(appt, now));
    if (!result.ok) {
      // Se libera para que la sincronización programada lo reintente.
      await this.prisma.appointment.update({ where: { id: appt.id }, data: { assignedNoticeAt: null, advisorNoticeError: result.error } });
      this.logger.warn(`Aviso de asignación de la cita ${appt.id} no enviado (se reintentará): ${result.error}`);
      return 'failed';
    }
    await this.setError(appt.id, null);
    return 'sent';
  }

  /** Recordatorio ADVISOR_REMINDER_MIN minutos antes. Nunca lanza. */
  async remind(appointmentId: string, now = new Date()): Promise<NoticeResult> {
    const appt = await this.load(appointmentId);
    if (!appt?.assignedUserId || !appt.assignedUser || !ACTIVE.includes(appt.status as (typeof ACTIVE)[number])) return 'skipped';
    if (appt.startsAt.getTime() <= now.getTime()) return 'skipped';

    const { count } = await this.prisma.appointment.updateMany({
      where: { id: appt.id, advisorReminderAt: null },
      data: { advisorReminderAt: now },
    });
    if (count === 0) return 'skipped';

    const phone = toE164(appt.assignedUser.phone);
    if (!phone) {
      await this.notifications
        .createForUser({
          userId: appt.assignedUserId,
          title: `Visita en ${this.minutesLeft(appt, now)} min`,
          message: `${this.summary(appt, now)} · Agrega tu número de WhatsApp en tu perfil para recibir este recordatorio por WhatsApp.`,
          path: `/admin/citas?cita=${appt.id}`,
          actionType: NotificationActionType.NAVIGATE,
          entityType: 'appointment',
          entityId: appt.id,
        })
        .catch(() => undefined);
      await this.setError(appt.id, 'El agente no tiene número de WhatsApp en su perfil');
      return 'no_phone';
    }
    const result = await this.send(phone, this.reminderText(appt, now));
    if (!result.ok) {
      await this.prisma.appointment.update({ where: { id: appt.id }, data: { advisorReminderAt: null, advisorNoticeError: result.error } });
      this.logger.warn(`Recordatorio al agente de la cita ${appt.id} no enviado (se reintentará): ${result.error}`);
      return 'failed';
    }
    await this.setError(appt.id, null);
    return 'sent';
  }

  /** Cada 5 minutos: recordatorios que vencen y avisos de asignación que fallaron. */
  @Cron('*/5 * * * *')
  async sendDue(now = new Date()): Promise<{ reminders: number; notices: number }> {
    const base: Prisma.AppointmentWhereInput = {
      status: { in: ACTIVE },
      assignedUserId: { not: null },
      startsAt: { gt: now },
    };
    const due = await this.prisma.appointment.findMany({
      where: { ...base, advisorReminderAt: null, startsAt: { gt: now, lte: new Date(now.getTime() + ADVISOR_REMINDER_MIN * 60_000) } },
      select: { id: true },
      orderBy: { startsAt: 'asc' },
      take: 50,
    });
    const pendingNotices = await this.prisma.appointment.findMany({
      where: { ...base, assignedNoticeAt: null },
      select: { id: true },
      orderBy: { startsAt: 'asc' },
      take: 50,
    });
    let reminders = 0;
    let notices = 0;
    for (const { id } of due) if ((await this.remind(id, now)) === 'sent') reminders++;
    for (const { id } of pendingNotices) if ((await this.noticeAssigned(id, { inApp: false }, now)) === 'sent') notices++;
    if (reminders || notices) this.logger.log(`Avisos a agentes por WhatsApp: ${reminders} recordatorios, ${notices} asignaciones`);
    return { reminders, notices };
  }

  // ── Texto ─────────────────────────────────────────────────────────────────────────────

  private details(appt: ApptRow): string[] {
    const p = appt.property;
    const name =
      [appt.lead?.firstName ?? appt.client?.firstName, appt.lead?.lastName ?? appt.client?.lastName].filter(Boolean).join(' ') ||
      appt.lead?.refCode ||
      'Cliente';
    const clientPhone =
      appt.client?.phone ??
      (appt.lead?.identity.kind === IdentityKind.PHONE ? appt.lead.identity.externalId : null) ??
      appt.lead?.client?.phone ??
      appt.lead?.phone ??
      null;
    return [
      p ? `🏡 Propiedad: ${p.code} (${TYPE_LABEL[p.propertyType]}${p.city?.name ? `, ${p.city.name}` : ''})` : '🏡 Propiedad: por confirmar',
      p?.address ? `📍 ${p.address}` : null,
      p?.locationUrl ? `🗺️ ${p.locationUrl}` : null,
      `👤 Cliente: ${name}${clientPhone ? ` · ${clientPhone}` : ''}`,
      appt.notes ? `📝 ${appt.notes}` : null,
    ].filter((l): l is string => !!l);
  }

  private assignedText(appt: ApptRow, now: Date): string {
    return [`📅 *Te asignaron una visita* ${whenLabel(appt.startsAt, now)}`, ...this.details(appt)].join('\n');
  }

  private reminderText(appt: ApptRow, now: Date): string {
    return [`⏰ *Visita en ${this.minutesLeft(appt, now)} minutos* (${whenLabel(appt.startsAt, now)})`, ...this.details(appt)].join('\n');
  }

  private summary(appt: ApptRow, now: Date): string {
    const p = appt.property;
    return `${whenLabel(appt.startsAt, now)} · ${p ? p.code : 'propiedad por confirmar'}`;
  }

  private minutesLeft(appt: ApptRow, now: Date): number {
    return Math.max(1, Math.round((appt.startsAt.getTime() - now.getTime()) / 60_000));
  }

  // ── Envío ─────────────────────────────────────────────────────────────────────────────

  /** WhatsApp a alguien del equipo por la línea ADMIN. */
  async send(phone: string, text: string): Promise<{ ok: true } | { ok: false; error: string }> {
    const line = await this.lines.byCode(WhatsappLineCode.ADMIN);
    if (!line?.isActive || !line.evolutionInstance) {
      return { ok: false, error: 'La línea ADMIN (Evolution) no está activa o no tiene instancia' };
    }
    return this.evolution.sendText(line.evolutionInstance, phone, text);
  }

  private load(id: string): Promise<ApptRow | null> {
    return this.prisma.appointment.findUnique({ where: { id }, include: APPT_INCLUDE });
  }

  private async setError(id: string, error: string | null) {
    await this.prisma.appointment.update({ where: { id }, data: { advisorNoticeError: error } }).catch(() => undefined);
  }
}
