import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AppointmentStatus, IdentityKind } from '@prisma/client';
import { GoogleCalendarService } from './google-calendar.service';
import { PrismaService } from '../prisma/prisma.service';
import { TYPE_LABEL } from '../agent/property-labels';

/** Texto útil de un error de Google (código HTTP + mensaje de la API), sin tokens. */
export const googleErrorText = (error: unknown): string => {
  const e = error as { message?: unknown; response?: { status?: number; data?: { error?: unknown } } };
  const apiError = e.response?.data?.error;
  const apiMessage =
    apiError && typeof apiError === 'object' && 'message' in apiError ? String((apiError as { message: unknown }).message) : '';
  const status = e.response?.status ? `HTTP ${e.response.status}: ` : '';
  return `${status}${apiMessage || (typeof e.message === 'string' ? e.message : String(error))}`;
};

const PENDING_BATCH = 20;

/**
 * Citas en Google Calendar con la plataforma como fuente de verdad.
 * La cita se registra primero en la base de datos; luego se crea su evento en Google. Si Google no responde,
 * la cita queda con google_sync_pending = true y este servicio la reintenta cada 10 minutos (igual que la
 * sincronización programada de contactos). El cliente nunca ve un error por Google.
 */
@Injectable()
export class AppointmentGoogleSyncService {
  private readonly logger = new Logger(AppointmentGoogleSyncService.name);
  /** Evita crear dos eventos de la misma cita si el intento inmediato y el programado coinciden. */
  private readonly inFlight = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly calendar: GoogleCalendarService,
  ) {}

  /**
   * Lleva la cita a Google: crea el evento si no tiene, o lo actualiza si quedó pendiente con evento
   * (reprogramación o cambio de agente). Nunca lanza: devuelve si lo logró.
   */
  async sync(appointmentId: string): Promise<boolean> {
    if (this.inFlight.has(appointmentId)) return false;
    this.inFlight.add(appointmentId);
    try {
      const appt = await this.prisma.appointment.findUnique({
        where: { id: appointmentId },
        include: {
          lead: { include: { identity: true, client: true } },
          client: true,
          property: { include: { city: true } },
          assignedUser: { select: { firstName: true, lastName: true } },
        },
      });
      if (!appt) return true;
      // Cancelada (su evento lo borra AppointmentsService) o ya sincronizada: no hay nada que hacer.
      if (appt.status === AppointmentStatus.CANCELADA || (appt.googleEventId && !appt.googleSyncPending)) {
        if (appt.googleSyncPending) {
          await this.prisma.appointment.update({ where: { id: appt.id }, data: { googleSyncPending: false, googleSyncError: null } });
        }
        return true;
      }

      const lead = appt.lead;
      const client = appt.client ?? lead?.client ?? null;
      const name =
        [lead?.firstName ?? client?.firstName, lead?.lastName ?? client?.lastName].filter(Boolean).join(' ') || null;
      const phone =
        (lead?.identity.kind === IdentityKind.PHONE ? lead.identity.externalId : null) ?? client?.phone ?? lead?.phone ?? null;
      const email = lead?.email ?? client?.email ?? null;
      const p = appt.property;
      const code = p?.code ?? 'por confirmar';
      const assignee = appt.assignedUser ? `${appt.assignedUser.firstName} ${appt.assignedUser.lastName}`.trim() : null;
      const description = [
        appt.createdBy === 'bot' ? 'Visita agendada por el asistente.' : 'Visita agendada por el equipo.',
        `Atiende: ${assignee ?? 'sin asignar'}`,
        `Cliente: ${name ?? '—'}`,
        `Teléfono: ${phone ?? '—'}`,
        `Correo: ${email ?? '—'}`,
        `Propiedad: ${code}${p ? ` (${TYPE_LABEL[p.propertyType]}${p.city?.name ? `, ${p.city.name}` : ''})` : ''}`,
        p?.locationUrl ? `Ubicación: ${p.locationUrl}` : null,
        '',
        `[tipo:Visita][propiedad:${code}][cita:${appt.id}]`,
      ]
        .filter((line): line is string => line !== null)
        .join('\n');

      const input = {
        summary: `Visita ${code} — ${name || phone || 'Cliente'}`,
        description,
        location: p?.locationUrl ?? undefined,
        start: appt.startsAt,
        end: appt.endsAt,
      };
      try {
        let event: { id: string };
        if (appt.googleEventId) {
          try {
            event = await this.calendar.updateEvent(appt.googleEventId, input);
          } catch (error) {
            // El evento ya no existe en Google (lo borraron a mano): se crea de nuevo.
            const status = (error as { code?: number }).code ?? (error as { response?: { status?: number } }).response?.status;
            if (status !== 404 && status !== 410) throw error;
            event = await this.calendar.createEvent(input);
          }
        } else {
          event = await this.calendar.createEvent(input);
        }
        await this.prisma.appointment.update({
          where: { id: appt.id },
          data: { googleEventId: event.id, googleSyncPending: false, googleSyncError: null },
        });
        return true;
      } catch (error) {
        const message = googleErrorText(error).slice(0, 500);
        await this.prisma.appointment.update({
          where: { id: appt.id },
          data: { googleSyncPending: true, googleSyncError: message },
        });
        this.logger.warn(`Cita ${appt.id} guardada sin evento en Google (se reintentará): ${message}`);
        return false;
      }
    } finally {
      this.inFlight.delete(appointmentId);
    }
  }

  /** Crea en Google los eventos de las citas que quedaron pendientes. */
  @Cron('*/10 * * * *')
  async syncPending(): Promise<{ synced: number; pending: number }> {
    const pending = await this.prisma.appointment.findMany({
      where: { googleSyncPending: true },
      orderBy: { startsAt: 'asc' },
      take: PENDING_BATCH,
      select: { id: true },
    });
    if (!pending.length) return { synced: 0, pending: 0 };

    let synced = 0;
    for (const { id } of pending) {
      if (await this.sync(id)) synced++;
      else break; // Google sigue sin responder: se reintenta en el próximo ciclo, sin insistir con el resto.
    }
    this.logger.log(`Citas pendientes sincronizadas con Google: ${synced}/${pending.length}`);
    return { synced, pending: pending.length };
  }
}
