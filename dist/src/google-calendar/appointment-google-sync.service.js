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
var AppointmentGoogleSyncService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppointmentGoogleSyncService = exports.googleErrorText = void 0;
const common_1 = require("@nestjs/common");
const schedule_1 = require("@nestjs/schedule");
const client_1 = require("@prisma/client");
const google_calendar_service_1 = require("./google-calendar.service");
const prisma_service_1 = require("../prisma/prisma.service");
const property_labels_1 = require("../agent/property-labels");
const googleErrorText = (error) => {
    const e = error;
    const apiError = e.response?.data?.error;
    const apiMessage = apiError && typeof apiError === 'object' && 'message' in apiError ? String(apiError.message) : '';
    const status = e.response?.status ? `HTTP ${e.response.status}: ` : '';
    return `${status}${apiMessage || (typeof e.message === 'string' ? e.message : String(error))}`;
};
exports.googleErrorText = googleErrorText;
const PENDING_BATCH = 20;
let AppointmentGoogleSyncService = AppointmentGoogleSyncService_1 = class AppointmentGoogleSyncService {
    prisma;
    calendar;
    logger = new common_1.Logger(AppointmentGoogleSyncService_1.name);
    inFlight = new Set();
    constructor(prisma, calendar) {
        this.prisma = prisma;
        this.calendar = calendar;
    }
    async sync(appointmentId) {
        if (this.inFlight.has(appointmentId))
            return false;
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
            if (!appt)
                return true;
            if (appt.status === client_1.AppointmentStatus.CANCELADA || (appt.googleEventId && !appt.googleSyncPending)) {
                if (appt.googleSyncPending) {
                    await this.prisma.appointment.update({ where: { id: appt.id }, data: { googleSyncPending: false, googleSyncError: null } });
                }
                return true;
            }
            const lead = appt.lead;
            const client = appt.client ?? lead?.client ?? null;
            const name = [lead?.firstName ?? client?.firstName, lead?.lastName ?? client?.lastName].filter(Boolean).join(' ') || null;
            const phone = (lead?.identity.kind === client_1.IdentityKind.PHONE ? lead.identity.externalId : null) ?? client?.phone ?? lead?.phone ?? null;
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
                `Propiedad: ${code}${p ? ` (${property_labels_1.TYPE_LABEL[p.propertyType]}${p.city?.name ? `, ${p.city.name}` : ''})` : ''}`,
                p?.locationUrl ? `Ubicación: ${p.locationUrl}` : null,
                '',
                `[tipo:Visita][propiedad:${code}][cita:${appt.id}]`,
            ]
                .filter((line) => line !== null)
                .join('\n');
            const input = {
                summary: `Visita ${code} — ${name || phone || 'Cliente'}`,
                description,
                location: p?.locationUrl ?? undefined,
                start: appt.startsAt,
                end: appt.endsAt,
            };
            try {
                let event;
                if (appt.googleEventId) {
                    try {
                        event = await this.calendar.updateEvent(appt.googleEventId, input);
                    }
                    catch (error) {
                        const status = error.code ?? error.response?.status;
                        if (status !== 404 && status !== 410)
                            throw error;
                        event = await this.calendar.createEvent(input);
                    }
                }
                else {
                    event = await this.calendar.createEvent(input);
                }
                await this.prisma.appointment.update({
                    where: { id: appt.id },
                    data: { googleEventId: event.id, googleSyncPending: false, googleSyncError: null },
                });
                return true;
            }
            catch (error) {
                const message = (0, exports.googleErrorText)(error).slice(0, 500);
                await this.prisma.appointment.update({
                    where: { id: appt.id },
                    data: { googleSyncPending: true, googleSyncError: message },
                });
                this.logger.warn(`Cita ${appt.id} guardada sin evento en Google (se reintentará): ${message}`);
                return false;
            }
        }
        finally {
            this.inFlight.delete(appointmentId);
        }
    }
    async syncPending() {
        const pending = await this.prisma.appointment.findMany({
            where: { googleSyncPending: true },
            orderBy: { startsAt: 'asc' },
            take: PENDING_BATCH,
            select: { id: true },
        });
        if (!pending.length)
            return { synced: 0, pending: 0 };
        let synced = 0;
        for (const { id } of pending) {
            if (await this.sync(id))
                synced++;
            else
                break;
        }
        this.logger.log(`Citas pendientes sincronizadas con Google: ${synced}/${pending.length}`);
        return { synced, pending: pending.length };
    }
};
exports.AppointmentGoogleSyncService = AppointmentGoogleSyncService;
__decorate([
    (0, schedule_1.Cron)('*/10 * * * *'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AppointmentGoogleSyncService.prototype, "syncPending", null);
exports.AppointmentGoogleSyncService = AppointmentGoogleSyncService = AppointmentGoogleSyncService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        google_calendar_service_1.GoogleCalendarService])
], AppointmentGoogleSyncService);
//# sourceMappingURL=appointment-google-sync.service.js.map