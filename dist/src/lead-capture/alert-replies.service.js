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
exports.AlertRepliesService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const capture_core_service_1 = require("./capture-core.service");
const keyword_matcher_service_1 = require("./keyword-matcher.service");
const phone_1 = require("./utils/phone");
const REPLY_WINDOW_MS = 7 * 24 * 3600_000;
const ANSWERABLE = [
    client_1.PropertyAlertStatus.SENT,
    client_1.PropertyAlertStatus.DELIVERED,
    client_1.PropertyAlertStatus.READ,
    client_1.PropertyAlertStatus.REPLIED,
];
const OPT_OUT_BUTTON = 'no deseo recibir avisos';
const DECLINE_BUTTON = 'no me interesa';
const OPT_OUT_TEXT = [
    /\bno (me )?(manden|envien|mande|envie) (mas )?(propiedades|avisos|mensajes)\b/,
    /\bya no me (avisen|avises|escriban|escribas)\b/,
    /^(stop|baja|darme de baja)$/,
];
let AlertRepliesService = class AlertRepliesService {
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
        const alert = await this.prisma.propertyAlert.findFirst({
            where: {
                status: { in: ANSWERABLE },
                sentAt: { gte: new Date(Date.now() - REPLY_WINDOW_MS) },
                client: { phone: { contains: phone.slice(-9) } },
            },
            orderBy: { sentAt: 'desc' },
            include: { client: { select: { id: true, phone: true } }, property: { select: { id: true, code: true } } },
        });
        if (!alert || (0, phone_1.toE164)(alert.client.phone) !== phone)
            return null;
        const text = (0, keyword_matcher_service_1.normalizeForKeyword)(input.content ?? '').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
        const now = new Date();
        const evidence = { message_id: input.messageId, text: (input.content ?? '').slice(0, 300), alert_id: alert.id };
        if (text === OPT_OUT_BUTTON || OPT_OUT_TEXT.some((re) => re.test(text))) {
            await this.prisma.client.update({
                where: { id: alert.clientId },
                data: {
                    alertsPreference: client_1.AlertsPreference.OPTED_OUT,
                    alertsPreferenceAt: now,
                    alertsPreferenceSource: text === OPT_OUT_BUTTON ? 'boton_plantilla' : 'mensaje',
                    alertsPreferenceEvidence: evidence,
                },
            });
            await this.prisma.propertyAlert.update({
                where: { id: alert.id },
                data: { status: client_1.PropertyAlertStatus.DECLINED, repliedAt: alert.repliedAt ?? now, leadId: input.lead.id },
            });
            await this.core.addEvent(input.lead.id, 'aviso', { preferencia: 'OPTED_OUT', propiedad: alert.property.code }, 'cliente');
            return { kind: 'opt_out', alertId: alert.id, propertyId: alert.propertyId };
        }
        if (text === DECLINE_BUTTON) {
            await this.prisma.propertyAlert.update({
                where: { id: alert.id },
                data: { status: client_1.PropertyAlertStatus.DECLINED, repliedAt: alert.repliedAt ?? now, leadId: input.lead.id },
            });
            const already = await this.prisma.recommendationFeedback.findFirst({
                where: { propertyId: alert.propertyId, clientId: alert.clientId, deletedAt: null },
            });
            if (!already) {
                await this.prisma.recommendationFeedback.create({
                    data: {
                        propertyId: alert.propertyId,
                        clientId: alert.clientId,
                        rating: client_1.FeedbackRating.dislike,
                        reason: client_1.FeedbackReason.otro,
                        comment: 'Respondió "No me interesa" al aviso de nueva propiedad.',
                    },
                });
            }
            await this.core.addEvent(input.lead.id, 'aviso', { respuesta: 'no_me_interesa', propiedad: alert.property.code }, 'cliente');
            return { kind: 'declined', alertId: alert.id, propertyId: alert.propertyId };
        }
        if (alert.status !== client_1.PropertyAlertStatus.REPLIED) {
            await this.prisma.propertyAlert.update({
                where: { id: alert.id },
                data: { status: client_1.PropertyAlertStatus.REPLIED, repliedAt: now, leadId: input.lead.id },
            });
        }
        const leadData = {};
        if (!input.lead.propertyId)
            leadData.property = { connect: { id: alert.propertyId } };
        if (input.leadCreated)
            leadData.source = client_1.LeadChannel.ALERTA;
        if (input.lead.stage === client_1.LeadStage.NUEVO || input.lead.stage === client_1.LeadStage.CONTACTADO)
            leadData.stage = client_1.LeadStage.INTERESADO;
        if (!input.lead.clientId)
            leadData.client = { connect: { id: alert.clientId } };
        if (Object.keys(leadData).length) {
            await this.prisma.lead.update({ where: { id: input.lead.id }, data: leadData });
        }
        await this.core.addEvent(input.lead.id, 'aviso', { respuesta: 'interesado', propiedad: alert.property.code }, 'cliente');
        return { kind: 'replied', alertId: alert.id, propertyId: alert.propertyId };
    }
};
exports.AlertRepliesService = AlertRepliesService;
exports.AlertRepliesService = AlertRepliesService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        capture_core_service_1.CaptureCoreService])
], AlertRepliesService);
//# sourceMappingURL=alert-replies.service.js.map