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
var AppointmentAdvisorNoticesService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppointmentAdvisorNoticesService = exports.ADVISOR_REMINDER_MIN = void 0;
const common_1 = require("@nestjs/common");
const schedule_1 = require("@nestjs/schedule");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const notifications_service_1 = require("../notifications/notifications.service");
const evolution_api_service_1 = require("../lead-capture/evolution-api.service");
const whatsapp_lines_service_1 = require("../lead-capture/whatsapp-lines.service");
const phone_1 = require("../lead-capture/utils/phone");
const property_labels_1 = require("../agent/property-labels");
const outreach_rules_1 = require("./outreach-rules");
exports.ADVISOR_REMINDER_MIN = 40;
const ACTIVE = [client_1.AppointmentStatus.AGENDADA, client_1.AppointmentStatus.CONFIRMADA];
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
};
let AppointmentAdvisorNoticesService = AppointmentAdvisorNoticesService_1 = class AppointmentAdvisorNoticesService {
    prisma;
    evolution;
    lines;
    notifications;
    logger = new common_1.Logger(AppointmentAdvisorNoticesService_1.name);
    constructor(prisma, evolution, lines, notifications) {
        this.prisma = prisma;
        this.evolution = evolution;
        this.lines = lines;
        this.notifications = notifications;
    }
    async noticeAssigned(appointmentId, opts = { inApp: true }, now = new Date()) {
        const appt = await this.load(appointmentId);
        if (!appt?.assignedUserId || !appt.assignedUser || !ACTIVE.includes(appt.status))
            return 'skipped';
        const { count } = await this.prisma.appointment.updateMany({
            where: { id: appt.id, assignedUserId: appt.assignedUserId, assignedNoticeAt: null },
            data: { assignedNoticeAt: now },
        });
        if (count === 0)
            return 'skipped';
        const phone = (0, phone_1.toE164)(appt.assignedUser.phone);
        if (opts.inApp) {
            await this.notifications
                .createForUser({
                userId: appt.assignedUserId,
                title: 'Te asignaron una visita',
                message: `${this.summary(appt, now)}${phone ? '' : ' · Agrega tu número de WhatsApp en tu perfil para recibir los avisos y el recordatorio.'}`,
                path: `/admin/citas?cita=${appt.id}`,
                actionType: client_1.NotificationActionType.NAVIGATE,
                entityType: 'appointment',
                entityId: appt.id,
                push: true,
            })
                .catch((error) => this.logger.warn(`No se pudo notificar la asignación ${appt.id}: ${error.message}`));
        }
        if (!phone) {
            await this.setError(appt.id, 'El agente no tiene número de WhatsApp en su perfil');
            return 'no_phone';
        }
        const result = await this.send(phone, this.assignedText(appt, now));
        if (!result.ok) {
            await this.prisma.appointment.update({ where: { id: appt.id }, data: { assignedNoticeAt: null, advisorNoticeError: result.error } });
            this.logger.warn(`Aviso de asignación de la cita ${appt.id} no enviado (se reintentará): ${result.error}`);
            return 'failed';
        }
        await this.setError(appt.id, null);
        return 'sent';
    }
    async remind(appointmentId, now = new Date()) {
        const appt = await this.load(appointmentId);
        if (!appt?.assignedUserId || !appt.assignedUser || !ACTIVE.includes(appt.status))
            return 'skipped';
        if (appt.startsAt.getTime() <= now.getTime())
            return 'skipped';
        const { count } = await this.prisma.appointment.updateMany({
            where: { id: appt.id, advisorReminderAt: null },
            data: { advisorReminderAt: now },
        });
        if (count === 0)
            return 'skipped';
        const phone = (0, phone_1.toE164)(appt.assignedUser.phone);
        if (!phone) {
            await this.notifications
                .createForUser({
                userId: appt.assignedUserId,
                title: `Visita en ${this.minutesLeft(appt, now)} min`,
                message: `${this.summary(appt, now)} · Agrega tu número de WhatsApp en tu perfil para recibir este recordatorio por WhatsApp.`,
                path: `/admin/citas?cita=${appt.id}`,
                actionType: client_1.NotificationActionType.NAVIGATE,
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
    async sendDue(now = new Date()) {
        const base = {
            status: { in: ACTIVE },
            assignedUserId: { not: null },
            startsAt: { gt: now },
        };
        const due = await this.prisma.appointment.findMany({
            where: { ...base, advisorReminderAt: null, startsAt: { gt: now, lte: new Date(now.getTime() + exports.ADVISOR_REMINDER_MIN * 60_000) } },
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
        for (const { id } of due)
            if ((await this.remind(id, now)) === 'sent')
                reminders++;
        for (const { id } of pendingNotices)
            if ((await this.noticeAssigned(id, { inApp: false }, now)) === 'sent')
                notices++;
        if (reminders || notices)
            this.logger.log(`Avisos a agentes por WhatsApp: ${reminders} recordatorios, ${notices} asignaciones`);
        return { reminders, notices };
    }
    details(appt) {
        const p = appt.property;
        const name = [appt.lead?.firstName ?? appt.client?.firstName, appt.lead?.lastName ?? appt.client?.lastName].filter(Boolean).join(' ') ||
            appt.lead?.refCode ||
            'Cliente';
        const clientPhone = appt.client?.phone ??
            (appt.lead?.identity.kind === client_1.IdentityKind.PHONE ? appt.lead.identity.externalId : null) ??
            appt.lead?.client?.phone ??
            appt.lead?.phone ??
            null;
        return [
            p ? `🏡 Propiedad: ${p.code} (${property_labels_1.TYPE_LABEL[p.propertyType]}${p.city?.name ? `, ${p.city.name}` : ''})` : '🏡 Propiedad: por confirmar',
            p?.address ? `📍 ${p.address}` : null,
            p?.locationUrl ? `🗺️ ${p.locationUrl}` : null,
            `👤 Cliente: ${name}${clientPhone ? ` · ${clientPhone}` : ''}`,
            appt.notes ? `📝 ${appt.notes}` : null,
        ].filter((l) => !!l);
    }
    assignedText(appt, now) {
        return [`📅 *Te asignaron una visita* ${(0, outreach_rules_1.whenLabel)(appt.startsAt, now)}`, ...this.details(appt)].join('\n');
    }
    reminderText(appt, now) {
        return [`⏰ *Visita en ${this.minutesLeft(appt, now)} minutos* (${(0, outreach_rules_1.whenLabel)(appt.startsAt, now)})`, ...this.details(appt)].join('\n');
    }
    summary(appt, now) {
        const p = appt.property;
        return `${(0, outreach_rules_1.whenLabel)(appt.startsAt, now)} · ${p ? p.code : 'propiedad por confirmar'}`;
    }
    minutesLeft(appt, now) {
        return Math.max(1, Math.round((appt.startsAt.getTime() - now.getTime()) / 60_000));
    }
    async send(phone, text) {
        const line = await this.lines.byCode(client_1.WhatsappLineCode.ADMIN);
        if (!line?.isActive || !line.evolutionInstance) {
            return { ok: false, error: 'La línea ADMIN (Evolution) no está activa o no tiene instancia' };
        }
        return this.evolution.sendText(line.evolutionInstance, phone, text);
    }
    load(id) {
        return this.prisma.appointment.findUnique({ where: { id }, include: APPT_INCLUDE });
    }
    async setError(id, error) {
        await this.prisma.appointment.update({ where: { id }, data: { advisorNoticeError: error } }).catch(() => undefined);
    }
};
exports.AppointmentAdvisorNoticesService = AppointmentAdvisorNoticesService;
__decorate([
    (0, schedule_1.Cron)('*/5 * * * *'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AppointmentAdvisorNoticesService.prototype, "sendDue", null);
exports.AppointmentAdvisorNoticesService = AppointmentAdvisorNoticesService = AppointmentAdvisorNoticesService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        evolution_api_service_1.EvolutionApiService,
        whatsapp_lines_service_1.WhatsappLinesService,
        notifications_service_1.NotificationsService])
], AppointmentAdvisorNoticesService);
//# sourceMappingURL=appointment-advisor-notices.service.js.map