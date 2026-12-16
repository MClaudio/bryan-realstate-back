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
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppointmentsService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const n8n_client_service_1 = require("../integrations/n8n/n8n-client.service");
const capture_core_service_1 = require("../lead-capture/capture-core.service");
let AppointmentsService = class AppointmentsService {
    prisma;
    n8n;
    core;
    constructor(prisma, n8n, core) {
        this.prisma = prisma;
        this.n8n = n8n;
        this.core = core;
    }
    list(q) {
        const where = {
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
    async update(id, dto, userId) {
        const appt = await this.prisma.appointment.findUnique({ where: { id } });
        if (!appt)
            throw new common_1.NotFoundException('Cita no encontrada');
        let calendarWarning = null;
        if (dto.status === client_1.AppointmentStatus.CANCELADA && appt.status !== client_1.AppointmentStatus.CANCELADA && appt.googleEventId) {
            const result = await this.n8n.call('bre-cal-cancelar-evento', { googleEventId: appt.googleEventId }, 20_000);
            if (!result.ok) {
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
            if (dto.status === client_1.AppointmentStatus.REALIZADA) {
                await this.prisma.lead.updateMany({
                    where: { id: appt.leadId, stage: { in: [client_1.LeadStage.NUEVO, client_1.LeadStage.CONTACTADO, client_1.LeadStage.INTERESADO, client_1.LeadStage.CITA_AGENDADA] } },
                    data: { stage: client_1.LeadStage.VISITA_REALIZADA },
                });
            }
        }
        return { ...updated, calendarWarning };
    }
};
exports.AppointmentsService = AppointmentsService;
exports.AppointmentsService = AppointmentsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        n8n_client_service_1.N8nClientService,
        capture_core_service_1.CaptureCoreService])
], AppointmentsService);
//# sourceMappingURL=appointments.service.js.map