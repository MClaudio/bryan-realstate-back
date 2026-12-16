"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var AppointmentsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppointmentsService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const google_calendar_service_1 = require("../google-calendar/google-calendar.service");
const appointment_google_sync_service_1 = require("../google-calendar/appointment-google-sync.service");
const capture_core_service_1 = require("../lead-capture/capture-core.service");
const appointment_advisor_notices_service_1 = require("../outreach/appointment-advisor-notices.service");
const ACTIVE = [client_1.AppointmentStatus.AGENDADA, client_1.AppointmentStatus.CONFIRMADA];
const PRE_VISIT_STAGES = [client_1.LeadStage.NUEVO, client_1.LeadStage.CONTACTADO, client_1.LeadStage.INTERESADO];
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
};
let AppointmentsService = AppointmentsService_1 = class AppointmentsService {
    prisma;
    calendar;
    core;
    googleSync;
    advisorNotices;
    logger = new common_1.Logger(AppointmentsService_1.name);
    constructor(prisma, calendar, core, googleSync, advisorNotices) {
        this.prisma = prisma;
        this.calendar = calendar;
        this.core = core;
        this.googleSync = googleSync;
        this.advisorNotices = advisorNotices;
    }
    list(q) {
        const where = {
            ...(q.status ? { status: q.status } : {}),
            ...(q.assignedUserId === 'none' ? { assignedUserId: null } : q.assignedUserId ? { assignedUserId: q.assignedUserId } : {}),
            ...(q.from || q.to
                ? {
                    ...(q.to ? { startsAt: { lt: new Date(q.to) } } : {}),
                    ...(q.from ? { endsAt: { gt: new Date(q.from) } } : {}),
                }
                : {}),
        };
        return this.prisma.appointment.findMany({ where, orderBy: { startsAt: 'asc' }, take: 1000, include: LIST_INCLUDE });
    }
    async searchTargets(q) {
        const term = q.trim();
        if (term.length < 2)
            return { leads: [], clients: [], properties: [] };
        const contains = { contains: term, mode: 'insensitive' };
        const [leads, clients, properties] = await Promise.all([
            this.prisma.lead.findMany({
                where: {
                    stage: { notIn: [client_1.LeadStage.GANADO, client_1.LeadStage.PERDIDO] },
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
    async findOne(id) {
        const appt = await this.prisma.appointment.findUnique({ where: { id }, include: LIST_INCLUDE });
        if (!appt)
            throw new common_1.NotFoundException('Cita no encontrada');
        return appt;
    }
    async create(input, userId) {
        const settings = await this.prisma.leadCaptureSettings.findFirst();
        const startsAt = new Date(input.startsAt);
        if (Number.isNaN(startsAt.getTime()))
            throw new common_1.BadRequestException('Fecha y hora inválidas');
        const durationMin = input.durationMin ?? settings?.visitDurationMin ?? 40;
        const endsAt = new Date(startsAt.getTime() + durationMin * 60_000);
        const lead = input.leadId
            ? await this.prisma.lead.findUnique({ where: { id: input.leadId } })
            : null;
        if (input.leadId && !lead)
            throw new common_1.BadRequestException('El lead no existe');
        const clientId = input.clientId ?? lead?.clientId ?? null;
        if (input.clientId && !(await this.prisma.client.findUnique({ where: { id: input.clientId }, select: { id: true } }))) {
            throw new common_1.BadRequestException('El cliente no existe');
        }
        const propertyId = input.propertyId ?? lead?.propertyId ?? null;
        if (await this.isSalesAgent(userId))
            input = { ...input, assignedUserId: userId };
        await this.assertAssignee(input.assignedUserId);
        const assignedUserId = input.assignedUserId ?? lead?.assignedUserId ?? null;
        if (!input.force)
            await this.assertNoClash(startsAt, endsAt, assignedUserId, settings?.visitMarginMin ?? 40, null);
        const appt = await this.prisma.appointment.create({
            data: {
                startsAt,
                endsAt,
                leadId: lead?.id ?? null,
                clientId,
                propertyId,
                assignedUserId,
                notes: input.notes?.trim() || null,
                status: client_1.AppointmentStatus.AGENDADA,
                createdBy: 'usuario',
                createdByUserId: userId,
                googleSyncPending: true,
            },
        });
        if (lead) {
            await this.core.addEvent(lead.id, 'cita', { appointmentId: appt.id, startsAt, manual: true }, `usuario:${userId}`);
            if (PRE_VISIT_STAGES.includes(lead.stage)) {
                await this.prisma.lead.update({ where: { id: lead.id }, data: { stage: client_1.LeadStage.CITA_AGENDADA } });
                await this.core.notifyStageChange(lead, lead.stage, client_1.LeadStage.CITA_AGENDADA, userId, 'cita agendada por el equipo');
            }
        }
        await this.googleSync.sync(appt.id).catch(() => undefined);
        if (assignedUserId)
            await this.advisorNotices.noticeAssigned(appt.id).catch(() => undefined);
        return { ...(await this.findOne(appt.id)), warning: this.nonWorkingWarning(startsAt, settings?.nonWorkingDays ?? []) };
    }
    async update(id, dto, userId) {
        const appt = await this.prisma.appointment.findUnique({ where: { id }, include: { lead: true } });
        if (!appt)
            throw new common_1.NotFoundException('Cita no encontrada');
        const settings = await this.prisma.leadCaptureSettings.findFirst();
        let calendarWarning = null;
        const data = {};
        const startsAt = dto.startsAt ? new Date(dto.startsAt) : appt.startsAt;
        if (Number.isNaN(startsAt.getTime()))
            throw new common_1.BadRequestException('Fecha y hora inválidas');
        const durationMin = dto.durationMin ?? Math.round((appt.endsAt.getTime() - appt.startsAt.getTime()) / 60_000);
        const endsAt = new Date(startsAt.getTime() + durationMin * 60_000);
        const moved = startsAt.getTime() !== appt.startsAt.getTime() || endsAt.getTime() !== appt.endsAt.getTime();
        if (dto.assignedUserId !== undefined && dto.assignedUserId !== appt.assignedUserId && (await this.isSalesAgent(userId))) {
            throw new common_1.ForbiddenException('Un agente vendedor no puede cambiar el agente que atiende la cita');
        }
        if (dto.assignedUserId !== undefined)
            await this.assertAssignee(dto.assignedUserId);
        const assignedUserId = dto.assignedUserId !== undefined ? dto.assignedUserId : appt.assignedUserId;
        const reassigned = assignedUserId !== appt.assignedUserId;
        const nextStatus = dto.status ?? appt.status;
        if ((moved || reassigned) && ACTIVE.includes(nextStatus) && !dto.force) {
            await this.assertNoClash(startsAt, endsAt, assignedUserId, settings?.visitMarginMin ?? 40, appt.id);
        }
        if (moved) {
            Object.assign(data, {
                startsAt,
                endsAt,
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
        if (dto.status)
            data.status = dto.status;
        if (dto.notes !== undefined)
            data.notes = dto.notes?.trim() || null;
        if (dto.status === client_1.AppointmentStatus.CANCELADA && appt.status !== client_1.AppointmentStatus.CANCELADA) {
            data.googleSyncPending = false;
            if (appt.googleEventId) {
                try {
                    await this.calendar.deleteEvent(appt.googleEventId);
                }
                catch (error) {
                    this.logger.warn(`No se pudo borrar el evento ${appt.googleEventId}: ${error.message}`);
                    calendarWarning = 'La cita quedó cancelada en la plataforma, pero no se pudo borrar el evento de Google Calendar. Bórralo a mano.';
                }
            }
        }
        await this.prisma.appointment.update({ where: { id }, data });
        if (appt.leadId && (dto.status && dto.status !== appt.status || moved)) {
            await this.core.addEvent(appt.leadId, 'cita', { appointmentId: id, ...(dto.status && dto.status !== appt.status ? { estado: dto.status } : {}), ...(moved ? { reprogramada: startsAt } : {}) }, `usuario:${userId}`);
        }
        if (appt.lead && dto.status === client_1.AppointmentStatus.REALIZADA && dto.status !== appt.status) {
            const visitable = [...PRE_VISIT_STAGES, client_1.LeadStage.CITA_AGENDADA];
            if (visitable.includes(appt.lead.stage)) {
                await this.prisma.lead.update({ where: { id: appt.lead.id }, data: { stage: client_1.LeadStage.VISITA_REALIZADA } });
                await this.core.notifyStageChange(appt.lead, appt.lead.stage, client_1.LeadStage.VISITA_REALIZADA, userId);
            }
        }
        if ((moved || reassigned) && nextStatus !== client_1.AppointmentStatus.CANCELADA)
            await this.googleSync.sync(id).catch(() => undefined);
        if (reassigned && assignedUserId)
            await this.advisorNotices.noticeAssigned(id).catch(() => undefined);
        return {
            ...(await this.findOne(id)),
            calendarWarning,
            warning: moved ? this.nonWorkingWarning(startsAt, settings?.nonWorkingDays ?? []) : null,
        };
    }
    async remove(id, userId) {
        const appt = await this.prisma.appointment.findUnique({ where: { id } });
        if (!appt)
            throw new common_1.NotFoundException('Cita no encontrada');
        let calendarWarning = null;
        if (appt.googleEventId && appt.status !== client_1.AppointmentStatus.CANCELADA) {
            try {
                await this.calendar.deleteEvent(appt.googleEventId);
            }
            catch (error) {
                this.logger.warn(`No se pudo borrar el evento ${appt.googleEventId}: ${error.message}`);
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
    async isSalesAgent(userId) {
        if (!userId)
            return false;
        const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { type: true } });
        return user?.type === client_1.UserType.SALES_AGENT;
    }
    async assertAssignee(userId) {
        if (!userId)
            return;
        const user = await this.prisma.user.findFirst({ where: { id: userId, isActive: true }, select: { id: true } });
        if (!user)
            throw new common_1.BadRequestException('El agente no existe o está inactivo');
    }
    async assertNoClash(startsAt, endsAt, assignedUserId, marginMin, excludeId) {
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
        if (!clash)
            return;
        const when = clash.startsAt.toLocaleString('es-EC', { timeZone: 'America/Guayaquil', weekday: 'long', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
        throw new common_1.ConflictException({
            code: 'APPOINTMENT_CLASH',
            message: `Se cruza con otra visita${assignedUserId ? ' del mismo agente' : ''}: ${clash.property?.code ?? 'sin propiedad'}, ${when} (con ${marginMin} min de margen).`,
            clashId: clash.id,
        });
    }
    nonWorkingWarning(startsAt, nonWorkingDays) {
        const ymd = new Date(startsAt.getTime() - 5 * 3600_000).toISOString().slice(0, 10);
        return nonWorkingDays.some((d) => d.toISOString().slice(0, 10) === ymd) ? 'Ese día está marcado como no laborable.' : null;
    }
};
exports.AppointmentsService = AppointmentsService;
exports.AppointmentsService = AppointmentsService = AppointmentsService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        google_calendar_service_1.GoogleCalendarService,
        capture_core_service_1.CaptureCoreService,
        appointment_google_sync_service_1.AppointmentGoogleSyncService,
        appointment_advisor_notices_service_1.AppointmentAdvisorNoticesService])
], AppointmentsService);
//# sourceMappingURL=appointments.service.js.map