import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AppointmentStatus, LeadStage, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { GoogleCalendarService } from '../google-calendar/google-calendar.service';
import { CaptureCoreService } from '../lead-capture/capture-core.service';

/** Citas de visita (las crea el agente en Google Calendar; aquí se gestionan). */
@Injectable()
export class AppointmentsService {
  private readonly logger = new Logger(AppointmentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly calendar: GoogleCalendarService,
    private readonly core: CaptureCoreService,
  ) {}

  list(q: { from?: string; to?: string; status?: AppointmentStatus }) {
    const where: Prisma.AppointmentWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.from || q.to
        ? { startsAt: { ...(q.from ? { gte: new Date(q.from) } : {}), ...(q.to ? { lte: new Date(q.to) } : {}) } }
        : {}),
    };
    return this.prisma.appointment.findMany({
      where,
      orderBy: { startsAt: 'asc' },
      take: 500,
      include: {
        property: { select: { id: true, code: true, address: true, city: { select: { name: true } } } },
        client: { select: { id: true, firstName: true, lastName: true, phone: true } },
        lead: {
          select: {
            id: true, refCode: true, firstName: true, lastName: true,
            identity: { select: { kind: true, externalId: true, displayName: true } },
            assignedUser: { select: { id: true, firstName: true, lastName: true } },
          },
        },
      },
    });
  }

  async update(id: string, dto: { status?: AppointmentStatus; notes?: string | null }, userId: string) {
    const appt = await this.prisma.appointment.findUnique({ where: { id } });
    if (!appt) throw new NotFoundException('Cita no encontrada');
    let calendarWarning: string | null = null;

    if (dto.status === AppointmentStatus.CANCELADA && appt.status !== AppointmentStatus.CANCELADA && appt.googleEventId) {
      try {
        await this.calendar.deleteEvent(appt.googleEventId);
      } catch (error) {
        this.logger.warn(`No se pudo borrar el evento ${appt.googleEventId}: ${(error as Error).message}`);
        calendarWarning = 'La cita quedó cancelada en la plataforma, pero no se pudo borrar el evento de Google Calendar. Bórralo a mano.';
      }
    }

    const updated = await this.prisma.appointment.update({
      where: { id },
      data: {
        ...(dto.status ? { status: dto.status } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
      },
    });

    if (appt.leadId && dto.status && dto.status !== appt.status) {
      await this.core.addEvent(appt.leadId, 'cita', { appointmentId: id, estado: dto.status }, `usuario:${userId}`);
      if (dto.status === AppointmentStatus.REALIZADA) {
        await this.prisma.lead.updateMany({
          where: { id: appt.leadId, stage: { in: [LeadStage.NUEVO, LeadStage.CONTACTADO, LeadStage.INTERESADO, LeadStage.CITA_AGENDADA] } },
          data: { stage: LeadStage.VISITA_REALIZADA },
        });
      }
    }
    return { ...updated, calendarWarning };
  }
}
