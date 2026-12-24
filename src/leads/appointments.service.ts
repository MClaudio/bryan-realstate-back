import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AppointmentStatus, LeadStage, Prisma, UserType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { GoogleCalendarService } from '../google-calendar/google-calendar.service';
import { AppointmentGoogleSyncService } from '../google-calendar/appointment-google-sync.service';
import { CLOSED_STAGES, CaptureCoreService } from '../lead-capture/capture-core.service';
import { AppointmentAdvisorNoticesService } from '../outreach/appointment-advisor-notices.service';
import { LeadOutcomeService } from './lead-outcome.service';

/** Sigue interesado, no sigue, o no vino y todavía no hay otra fecha. */
export const APPOINTMENT_OUTCOMES = ['SI', 'NO', 'NO_VINO'] as const;
export type AppointmentOutcome = (typeof APPOINTMENT_OUTCOMES)[number];

const ACTIVE = [AppointmentStatus.AGENDADA, AppointmentStatus.CONFIRMADA];
/** Etapas que una cita puede adelantar (no se retrocede un lead en negociación, ganado o perdido). */
const PRE_VISIT_STAGES: LeadStage[] = [LeadStage.NUEVO, LeadStage.CONTACTADO, LeadStage.INTERESADO];

const LIST_INCLUDE = {
  property: { select: { id: true, code: true, address: true, locationUrl: true, propertyType: true, city: { select: { name: true } } } },
  client: { select: { id: true, firstName: true, lastName: true, phone: true } },
  assignedUser: { select: { id: true, firstName: true, lastName: true, phone: true } },
  lead: {
    select: {
      id: true,
      refCode: true,
      firstName: true,
      lastName: true,
      phone: true,
      stage: true,
      identity: { select: { kind: true, externalId: true, displayName: true } },
      client: { select: { phone: true } },
      assignedUser: { select: { id: true, firstName: true, lastName: true } },
    },
  },
} satisfies Prisma.AppointmentInclude;

export interface CreateAppointmentInput {
  startsAt: string;
  durationMin?: number;
  clientId?: string | null;
  leadId?: string | null;
  propertyId?: string | null;
  assignedUserId?: string | null;
  notes?: string | null;
  force?: boolean;
}

export interface UpdateAppointmentInput {
  status?: AppointmentStatus;
  notes?: string | null;
  assignedUserId?: string | null;
  startsAt?: string;
  durationMin?: number;
  force?: boolean;
}

/**
 * Citas de visita: las agenda el asistente o el equipo (manuales). La plataforma es la fuente de verdad;
 * Google Calendar se sincroniza después (AppointmentGoogleSyncService) y el agente asignado recibe sus avisos
 * por WhatsApp (AppointmentAdvisorNoticesService).
 */
@Injectable()
export class AppointmentsService {
  private readonly logger = new Logger(AppointmentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly calendar: GoogleCalendarService,
    private readonly core: CaptureCoreService,
    private readonly googleSync: AppointmentGoogleSyncService,
    private readonly advisorNotices: AppointmentAdvisorNoticesService,
    private readonly leadOutcomes: LeadOutcomeService,
  ) {}

  list(q: { from?: string; to?: string; status?: AppointmentStatus; assignedUserId?: string }) {
    const where: Prisma.AppointmentWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.assignedUserId === 'none' ? { assignedUserId: null } : q.assignedUserId ? { assignedUserId: q.assignedUserId } : {}),
      // Toda cita que se cruce con el rango visible (FullCalendar pide por rango).
      ...(q.from || q.to
        ? {
            ...(q.to ? { startsAt: { lt: new Date(q.to) } } : {}),
            ...(q.from ? { endsAt: { gt: new Date(q.from) } } : {}),
          }
        : {}),
    };
    return this.prisma.appointment.findMany({ where, orderBy: { startsAt: 'asc' }, take: 1000, include: LIST_INCLUDE });
  }

  /** Buscador del formulario de citas: leads abiertos, clientes y propiedades (con el permiso de Citas). */
  async searchTargets(q: string) {
    const term = q.trim();
    if (term.length < 2) return { leads: [], clients: [], properties: [] };
    const contains = { contains: term, mode: 'insensitive' as const };
    const [leads, clients, properties] = await Promise.all([
      this.prisma.lead.findMany({
        where: {
          stage: { notIn: [LeadStage.GANADO, LeadStage.PERDIDO] },
          OR: [{ refCode: contains }, { firstName: contains }, { lastName: contains }, { phone: contains }],
        },
        select: { id: true, refCode: true, firstName: true, lastName: true, stage: true, clientId: true, propertyId: true, assignedUserId: true },
        orderBy: { updatedAt: 'desc' },
        take: 8,
      }),
      this.prisma.client.findMany({
        where: { OR: [{ firstName: contains }, { lastName: contains }, { phone: contains }] },
        select: { id: true, firstName: true, lastName: true, phone: true },
        take: 8,
      }),
      this.prisma.property.findMany({
        where: { deletedAt: null, OR: [{ code: contains }, { address: contains }] },
        select: { id: true, code: true, address: true, propertyType: true, city: { select: { name: true } } },
        take: 8,
      }),
    ]);
    return { leads, clients, properties };
  }

  async findOne(id: string) {
    const appt = await this.prisma.appointment.findUnique({ where: { id }, include: LIST_INCLUDE });
    if (!appt) throw new NotFoundException('Cita no encontrada');
    return appt;
  }

  async create(input: CreateAppointmentInput, userId: string) {
    const settings = await this.prisma.leadCaptureSettings.findFirst();
    const startsAt = new Date(input.startsAt);
    if (Number.isNaN(startsAt.getTime())) throw new BadRequestException('Fecha y hora inválidas');
    const durationMin = input.durationMin ?? settings?.visitDurationMin ?? 40;
    const endsAt = new Date(startsAt.getTime() + durationMin * 60_000);

    const lead = input.leadId
      ? await this.prisma.lead.findUnique({ where: { id: input.leadId } })
      : null;
    if (input.leadId && !lead) throw new BadRequestException('El lead no existe');
    const clientId = input.clientId ?? lead?.clientId ?? null;
    if (input.clientId && !(await this.prisma.client.findUnique({ where: { id: input.clientId }, select: { id: true } }))) {
      throw new BadRequestException('El cliente no existe');
    }
    const propertyId = input.propertyId ?? lead?.propertyId ?? null;
    // El agente vendedor solo agenda citas que atiende él mismo.
    if (await this.isSalesAgent(userId)) input = { ...input, assignedUserId: userId };
    await this.assertAssignee(input.assignedUserId);
    const assignedUserId = input.assignedUserId ?? lead?.assignedUserId ?? null;
    if (!input.force) await this.assertNoClash(startsAt, endsAt, assignedUserId, settings?.visitMarginMin ?? 40, null);

    const appt = await this.prisma.appointment.create({
      data: {
        startsAt,
        endsAt,
        leadId: lead?.id ?? null,
        clientId,
        propertyId,
        assignedUserId,
        notes: input.notes?.trim() || null,
        status: AppointmentStatus.AGENDADA,
        createdBy: 'usuario',
        createdByUserId: userId,
        googleSyncPending: true,
      },
    });

    if (lead) {
      await this.core.addEvent(lead.id, 'cita', { appointmentId: appt.id, startsAt, manual: true }, `usuario:${userId}`);
      if (PRE_VISIT_STAGES.includes(lead.stage)) {
        await this.prisma.lead.update({ where: { id: lead.id }, data: { stage: LeadStage.CITA_AGENDADA } });
        await this.core.notifyStageChange(lead, lead.stage, LeadStage.CITA_AGENDADA, userId, 'cita agendada por el equipo');
      }
    }
    // Google y el aviso al agente: nunca cortan la creación.
    await this.googleSync.sync(appt.id).catch(() => undefined);
    if (assignedUserId) await this.advisorNotices.noticeAssigned(appt.id).catch(() => undefined);
    return { ...(await this.findOne(appt.id)), warning: this.nonWorkingWarning(startsAt, settings?.nonWorkingDays ?? []) };
  }

  async update(id: string, dto: UpdateAppointmentInput, userId: string) {
    const appt = await this.prisma.appointment.findUnique({ where: { id }, include: { lead: true } });
    if (!appt) throw new NotFoundException('Cita no encontrada');
    const settings = await this.prisma.leadCaptureSettings.findFirst();
    let calendarWarning: string | null = null;
    const data: Prisma.AppointmentUncheckedUpdateInput = {};

    // Reprogramar
    const startsAt = dto.startsAt ? new Date(dto.startsAt) : appt.startsAt;
    if (Number.isNaN(startsAt.getTime())) throw new BadRequestException('Fecha y hora inválidas');
    const durationMin = dto.durationMin ?? Math.round((appt.endsAt.getTime() - appt.startsAt.getTime()) / 60_000);
    const endsAt = new Date(startsAt.getTime() + durationMin * 60_000);
    const moved = startsAt.getTime() !== appt.startsAt.getTime() || endsAt.getTime() !== appt.endsAt.getTime();

    // Agente (el agente vendedor no puede cambiarlo)
    if (dto.assignedUserId !== undefined && dto.assignedUserId !== appt.assignedUserId && (await this.isSalesAgent(userId))) {
      throw new ForbiddenException('Un agente vendedor no puede cambiar el agente que atiende la cita');
    }
    if (dto.assignedUserId !== undefined) await this.assertAssignee(dto.assignedUserId);
    const assignedUserId = dto.assignedUserId !== undefined ? dto.assignedUserId : appt.assignedUserId;
    const reassigned = assignedUserId !== appt.assignedUserId;

    const nextStatus = dto.status ?? appt.status;
    if ((moved || reassigned) && ACTIVE.includes(nextStatus as (typeof ACTIVE)[number]) && !dto.force) {
      await this.assertNoClash(startsAt, endsAt, assignedUserId, settings?.visitMarginMin ?? 40, appt.id);
    }

    if (moved) {
      Object.assign(data, {
        startsAt,
        endsAt,
        // Recordatorios del cliente y del agente: se vuelven a programar.
        reminderSent: false,
        reminderAt: null,
        reminderVia: null,
        reminder24hSent: false,
        reminder2hSent: false,
        reminder24hAt: null,
        reminder2hAt: null,
        reminderError: null,
        confirmedAt: null,
        rescheduleRequestedAt: null,
        advisorReminderAt: null,
        googleSyncPending: true,
      });
    }
    if (reassigned) {
      Object.assign(data, { assignedUserId, assignedNoticeAt: null, advisorReminderAt: null, advisorNoticeError: null, googleSyncPending: true });
    }
    if (dto.status) data.status = dto.status;
    if (dto.notes !== undefined) data.notes = dto.notes?.trim() || null;

    if (dto.status === AppointmentStatus.CANCELADA && appt.status !== AppointmentStatus.CANCELADA) {
      data.googleSyncPending = false;
      if (appt.googleEventId) {
        try {
          await this.calendar.deleteEvent(appt.googleEventId);
        } catch (error) {
          this.logger.warn(`No se pudo borrar el evento ${appt.googleEventId}: ${(error as Error).message}`);
          calendarWarning = 'La cita quedó cancelada en la plataforma, pero no se pudo borrar el evento de Google Calendar. Bórralo a mano.';
        }
      }
    }

    await this.prisma.appointment.update({ where: { id }, data });

    if (appt.leadId && (dto.status && dto.status !== appt.status || moved)) {
      await this.core.addEvent(
        appt.leadId,
        'cita',
        { appointmentId: id, ...(dto.status && dto.status !== appt.status ? { estado: dto.status } : {}), ...(moved ? { reprogramada: startsAt } : {}) },
        `usuario:${userId}`,
      );
    }
    if (appt.lead && dto.status === AppointmentStatus.REALIZADA && dto.status !== appt.status) {
      const visitable: LeadStage[] = [...PRE_VISIT_STAGES, LeadStage.CITA_AGENDADA];
      if (visitable.includes(appt.lead.stage)) {
        await this.prisma.lead.update({ where: { id: appt.lead.id }, data: { stage: LeadStage.VISITA_REALIZADA } });
        await this.core.notifyStageChange(appt.lead, appt.lead.stage, LeadStage.VISITA_REALIZADA, userId);
      }
    }

    // Google y aviso al nuevo agente: nunca cortan la edición.
    if ((moved || reassigned) && nextStatus !== AppointmentStatus.CANCELADA) await this.googleSync.sync(id).catch(() => undefined);
    if (reassigned && assignedUserId) await this.advisorNotices.noticeAssigned(id).catch(() => undefined);

    return {
      ...(await this.findOne(id)),
      calendarWarning,
      warning: moved ? this.nonWorkingWarning(startsAt, settings?.nonWorkingDays ?? []) : null,
    };
  }

  /**
   * Resultado de una cita que ya empezó. El lead se mueve antes que la cita: así su asesor recibe un solo aviso
   * (sin pasar por "Visita realizada") y, si algo falla, la cita sigue pendiente y se puede reintentar.
   */
  async resolve(id: string, result: AppointmentOutcome, note: string | null | undefined, userId: string) {
    const appt = await this.prisma.appointment.findUnique({ where: { id }, include: { lead: true } });
    if (!appt) throw new NotFoundException('Cita no encontrada');
    if (!ACTIVE.includes(appt.status as (typeof ACTIVE)[number])) {
      throw new ConflictException('Esta cita ya tiene un resultado. Actualiza la lista.');
    }
    if (appt.startsAt.getTime() > Date.now()) throw new BadRequestException('La cita todavía no ha empezado');
    if (note?.trim() && result !== 'NO') throw new BadRequestException('El motivo solo se guarda si no sigue');

    if (result === 'NO_VINO') return this.update(id, { status: AppointmentStatus.NO_ASISTIO }, userId);
    if (appt.lead && !CLOSED_STAGES.includes(appt.lead.stage)) {
      await this.leadOutcomes.assertCanResolve(userId, [appt.assignedUserId, appt.lead.assignedUserId]);
      await this.leadOutcomes.decide(appt.lead.id, result, note, userId);
    }
    return this.update(id, { status: AppointmentStatus.REALIZADA }, userId);
  }

  /**
   * Elimina la cita de la plataforma (no la cancela: desaparece del calendario). Se borra también el evento de
   * Google Calendar; si Google falla, la cita se elimina igual y se avisa para borrarlo a mano. En el historial
   * del lead queda constancia. La etapa del lead no se toca.
   */
  async remove(id: string, userId: string) {
    const appt = await this.prisma.appointment.findUnique({ where: { id } });
    if (!appt) throw new NotFoundException('Cita no encontrada');

    let calendarWarning: string | null = null;
    if (appt.googleEventId && appt.status !== AppointmentStatus.CANCELADA) {
      try {
        await this.calendar.deleteEvent(appt.googleEventId);
      } catch (error) {
        this.logger.warn(`No se pudo borrar el evento ${appt.googleEventId}: ${(error as Error).message}`);
        calendarWarning = 'La cita se eliminó de la plataforma, pero no se pudo borrar el evento de Google Calendar. Bórralo a mano.';
      }
    }

    await this.prisma.appointment.delete({ where: { id } });

    if (appt.leadId) {
      await this.core
        .addEvent(appt.leadId, 'cita', { appointmentId: id, eliminada: true, startsAt: appt.startsAt }, `usuario:${userId}`)
        .catch(() => undefined);
    }
    return { ok: true, calendarWarning };
  }

  /** Rol leído de la BD (no del token), por si cambió después de iniciar sesión. */
  private async isSalesAgent(userId: string | null | undefined) {
    if (!userId) return false;
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { type: true } });
    return user?.type === UserType.SALES_AGENT;
  }

  private async assertAssignee(userId: string | null | undefined) {
    if (!userId) return;
    const user = await this.prisma.user.findFirst({ where: { id: userId, isActive: true }, select: { id: true } });
    if (!user) throw new BadRequestException('El agente no existe o está inactivo');
  }

  /**
   * Choques con otras citas activas (con el margen de traslado): del mismo agente, o de cualquiera si la cita
   * no tiene agente. 409 con el detalle; el frontend confirma y reenvía con force.
   */
  private async assertNoClash(startsAt: Date, endsAt: Date, assignedUserId: string | null, marginMin: number, excludeId: string | null) {
    const margin = marginMin * 60_000;
    const clash = await this.prisma.appointment.findFirst({
      where: {
        status: { in: ACTIVE },
        ...(excludeId ? { id: { not: excludeId } } : {}),
        ...(assignedUserId ? { assignedUserId } : {}),
        startsAt: { lt: new Date(endsAt.getTime() + margin) },
        endsAt: { gt: new Date(startsAt.getTime() - margin) },
      },
      include: { property: { select: { code: true } } },
      orderBy: { startsAt: 'asc' },
    });
    if (!clash) return;
    const when = clash.startsAt.toLocaleString('es-EC', { timeZone: 'America/Guayaquil', weekday: 'long', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    throw new ConflictException({
      code: 'APPOINTMENT_CLASH',
      message: `Se cruza con otra visita${assignedUserId ? ' del mismo agente' : ''}: ${clash.property?.code ?? 'sin propiedad'}, ${when} (con ${marginMin} min de margen).`,
      clashId: clash.id,
    });
  }

  private nonWorkingWarning(startsAt: Date, nonWorkingDays: Date[]): string | null {
    const ymd = new Date(startsAt.getTime() - 5 * 3600_000).toISOString().slice(0, 10);
    return nonWorkingDays.some((d) => d.toISOString().slice(0, 10) === ymd) ? 'Ese día está marcado como no laborable.' : null;
  }
}
