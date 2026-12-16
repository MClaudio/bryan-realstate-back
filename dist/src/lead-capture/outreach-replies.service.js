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
exports.OutreachRepliesService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const capture_core_service_1 = require("./capture-core.service");
const keyword_matcher_service_1 = require("./keyword-matcher.service");
const phone_1 = require("./utils/phone");
const H = 3600_000;
const norm = (s) => (0, keyword_matcher_service_1.normalizeForKeyword)(s ?? '').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
const CONFIRM = 'confirmo asistencia';
const RESCHEDULE = 'necesito reprogramar';
const MORE = 'si cuentame mas';
const NOT_INTERESTED = 'ya no me interesa';
const OPT_OUT = 'no deseo recibir avisos';
const fmt = (d) => d.toLocaleString('es-EC', { timeZone: 'America/Guayaquil', weekday: 'long', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
let OutreachRepliesService = class OutreachRepliesService {
    prisma;
    core;
    constructor(prisma, core) {
        this.prisma = prisma;
        this.core = core;
    }
    async onIncoming(input) {
        const phone = (0, phone_1.toE164)(input.phone);
        if (!phone)
            return null;
        const text = norm(input.content);
        if (text === CONFIRM || text === RESCHEDULE)
            return this.appointmentReply(phone, text, input);
        if (text === MORE || text === NOT_INTERESTED || text === OPT_OUT)
            return this.followupReply(phone, text, input);
        return null;
    }
    samePhone(phone) {
        return [
            { lead: { identity: { kind: client_1.IdentityKind.PHONE, externalId: phone } } },
            { client: { phone: { contains: phone.slice(-9) } } },
        ];
    }
    async appointmentReply(phone, text, input) {
        const now = Date.now();
        const appt = await this.prisma.appointment.findFirst({
            where: {
                status: { in: [client_1.AppointmentStatus.AGENDADA, client_1.AppointmentStatus.CONFIRMADA] },
                startsAt: { gt: new Date(now - 2 * H) },
                AND: [
                    { OR: [{ reminder24hAt: { gte: new Date(now - 48 * H) } }, { reminder2hAt: { gte: new Date(now - 48 * H) } }] },
                    { OR: this.samePhone(phone) },
                ],
            },
            orderBy: { startsAt: 'asc' },
            include: {
                property: { select: { code: true } },
                lead: { select: { id: true, assignedUserId: true, firstName: true, lastName: true } },
                client: { select: { firstName: true, lastName: true } },
            },
        });
        if (!appt)
            return null;
        const leadId = appt.leadId ?? input.lead.id;
        const leadForNotice = appt.leadId ? ((await this.prisma.lead.findUnique({ where: { id: appt.leadId } })) ?? input.lead) : input.lead;
        const who = [appt.lead?.firstName ?? appt.client?.firstName, appt.lead?.lastName ?? appt.client?.lastName].filter(Boolean).join(' ') || phone;
        const where = appt.property?.code ?? 'la visita';
        if (text === CONFIRM) {
            await this.prisma.appointment.update({
                where: { id: appt.id },
                data: { status: client_1.AppointmentStatus.CONFIRMADA, confirmedAt: appt.confirmedAt ?? new Date() },
            });
            await this.core.addEvent(leadId, 'cita', { appointmentId: appt.id, estado: client_1.AppointmentStatus.CONFIRMADA, por: 'cliente', messageId: input.messageId }, 'cliente');
            await this.core.notifyOwnerOrAdmins(appt.lead?.assignedUserId ?? input.lead.assignedUserId, 'Visita confirmada', `${who} confirmó la visita a ${where} (${fmt(appt.startsAt)}).`, leadForNotice);
            return { kind: 'cita_confirmada' };
        }
        await this.prisma.appointment.update({ where: { id: appt.id }, data: { rescheduleRequestedAt: new Date() } });
        await this.core.addEvent(leadId, 'cita', { appointmentId: appt.id, pide: 'reprogramar', messageId: input.messageId }, 'cliente');
        await this.core.notifyOwnerOrAdmins(appt.lead?.assignedUserId ?? input.lead.assignedUserId, 'Piden reprogramar una visita', `${who} necesita reprogramar la visita a ${where} (${fmt(appt.startsAt)}). Coordina el nuevo horario y actualiza la cita.`, leadForNotice);
        return { kind: 'cita_reprogramar' };
    }
    async followupReply(phone, text, input) {
        const lead = await this.prisma.lead.findFirst({
            where: {
                followupSentAt: { gte: new Date(Date.now() - 7 * 24 * H) },
                OR: [{ identity: { kind: client_1.IdentityKind.PHONE, externalId: phone } }, { client: { phone: { contains: phone.slice(-9) } } }],
                events: { some: { type: 'seguimiento', createdAt: { gte: new Date(Date.now() - 7 * 24 * H) } } },
            },
            orderBy: { followupSentAt: 'desc' },
            include: { client: { select: { id: true, phone: true } } },
        });
        if (!lead)
            return null;
        const evidence = { message_id: input.messageId, text, lead_id: lead.id };
        if (text === MORE) {
            await this.core.addEvent(lead.id, 'seguimiento_respuesta', { respuesta: 'interesado' }, 'cliente');
            return { kind: 'seguimiento_interesado' };
        }
        if (text === NOT_INTERESTED) {
            await this.prisma.lead.update({
                where: { id: lead.id },
                data: { stage: client_1.LeadStage.PERDIDO, lostReason: 'Respondió "Ya no me interesa" al seguimiento', followupsStopped: true },
            });
            await this.core.notifyStageChange(lead, lead.stage, client_1.LeadStage.PERDIDO, null, 'respondió "Ya no me interesa"');
            if (lead.clientId && lead.propertyId) {
                const already = await this.prisma.recommendationFeedback.findFirst({
                    where: { propertyId: lead.propertyId, clientId: lead.clientId, deletedAt: null },
                });
                if (!already) {
                    await this.prisma.recommendationFeedback.create({
                        data: {
                            propertyId: lead.propertyId,
                            clientId: lead.clientId,
                            rating: client_1.FeedbackRating.dislike,
                            reason: client_1.FeedbackReason.otro,
                            comment: 'Respondió "Ya no me interesa" al seguimiento.',
                        },
                    });
                }
            }
            await this.core.addEvent(lead.id, 'seguimiento_respuesta', { respuesta: 'no_me_interesa', etapa: client_1.LeadStage.PERDIDO }, 'cliente');
            return { kind: 'seguimiento_no' };
        }
        await this.prisma.lead.update({ where: { id: lead.id }, data: { followupsStopped: true } });
        if (lead.client && (0, phone_1.toE164)(lead.client.phone) === phone) {
            await this.prisma.client.update({
                where: { id: lead.client.id },
                data: {
                    alertsPreference: client_1.AlertsPreference.OPTED_OUT,
                    alertsPreferenceAt: new Date(),
                    alertsPreferenceSource: 'boton_plantilla',
                    alertsPreferenceEvidence: evidence,
                },
            });
        }
        await this.core.addEvent(lead.id, 'seguimiento_respuesta', { respuesta: 'baja', preferencia: 'OPTED_OUT' }, 'cliente');
        return { kind: 'seguimiento_baja' };
    }
};
exports.OutreachRepliesService = OutreachRepliesService;
exports.OutreachRepliesService = OutreachRepliesService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        capture_core_service_1.CaptureCoreService])
], OutreachRepliesService);
//# sourceMappingURL=outreach-replies.service.js.map