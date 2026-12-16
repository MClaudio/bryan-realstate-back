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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var LeadFollowupsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.LeadFollowupsService = exports.FOLLOWUP_EVENTS = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const schedule_1 = require("@nestjs/schedule");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const redis_module_1 = require("../redis/redis.module");
const n8n_client_service_1 = require("../integrations/n8n/n8n-client.service");
const capture_core_service_1 = require("../lead-capture/capture-core.service");
const contact_guard_service_1 = require("../lead-capture/contact-guard.service");
const phone_1 = require("../lead-capture/utils/phone");
const wa_quality_1 = require("../lead-capture/utils/wa-quality");
const alert_schedule_1 = require("../property-alerts/alert-schedule");
const outreach_rules_1 = require("./outreach-rules");
const MAX_PER_RUN = 20;
exports.FOLLOWUP_EVENTS = ['seguimiento', 'seguimiento_asesor'];
const LEAD_INCLUDE = {
    identity: { select: { kind: true, externalId: true, displayName: true } },
    client: { select: { firstName: true, phone: true, alertsPreference: true, contactPreferences: true } },
    property: {
        select: { code: true, propertyType: true, referenceSector: true, isPublic: true, status: true, deletedAt: true, city: { select: { name: true } } },
    },
};
let LeadFollowupsService = LeadFollowupsService_1 = class LeadFollowupsService {
    config;
    prisma;
    n8n;
    core;
    guard;
    redis;
    logger = new common_1.Logger(LeadFollowupsService_1.name);
    constructor(config, prisma, n8n, core, guard, redis) {
        this.config = config;
        this.prisma = prisma;
        this.n8n = n8n;
        this.core = core;
        this.guard = guard;
        this.redis = redis;
    }
    async tick() {
        if (this.config.get('LEAD_CAPTURE_ENABLED') !== 'true')
            return;
        const lock = await this.redis.set('bre:followups-lock', '1', 'EX', 3000, 'NX').catch(() => null);
        if (lock !== 'OK')
            return;
        try {
            const r = await this.run(new Date());
            if (r.sent || r.failed || r.asesor) {
                this.logger.log(`Seguimientos: ${r.sent} enviados, ${r.failed} fallidos, ${r.asesor} avisos a asesores`);
            }
        }
        catch (error) {
            this.logger.error(`Seguimientos: ${error instanceof Error ? error.message : error}`);
        }
        finally {
            await this.redis.del('bre:followups-lock').catch(() => undefined);
        }
    }
    async run(now) {
        const counts = Object.fromEntries(['sent', 'failed', 'asesor', 'sin_responder', 'maximo', 'cita_pendiente', 'sin_telefono', 'opted_out', 'blacklist', 'restriccion_cliente'].map((k) => [k, 0]));
        const s = await this.prisma.leadCaptureSettings.findFirst();
        if (!s?.followupsEnabled)
            return counts;
        const window = {
            sendHours: s.alertsSendHours ?? null,
            nonWorkingDays: (s.nonWorkingDays ?? []).map((d) => d.toISOString().slice(0, 10)),
        };
        if ((0, alert_schedule_1.nextAllowedSlot)(now, window).getTime() !== now.getTime())
            return counts;
        if (await (0, wa_quality_1.whatsappQualityIsPoor)(this.prisma))
            return counts;
        const cutoff = new Date(now.getTime() - s.followupAfterDays * 86400_000);
        const leads = await this.prisma.lead.findMany({
            where: {
                stage: client_1.LeadStage.INTERESADO,
                followupsStopped: false,
                lastMessageAt: { lte: cutoff },
                OR: [{ followupSentAt: null }, { followupSentAt: { lte: cutoff } }],
            },
            include: LEAD_INCLUDE,
            orderBy: { lastMessageAt: 'asc' },
            take: 100,
        });
        let sent = 0;
        for (const lead of leads) {
            if (sent >= MAX_PER_RUN)
                break;
            const outcome = await this.process(lead, now, {
                days: s.followupAfterDays,
                max: s.followupMax,
                templateName: s.followupTemplateName || 'seguimiento_interes',
            });
            counts[outcome] += 1;
            if (outcome === 'sent' || outcome === 'failed')
                sent += 1;
        }
        return counts;
    }
    async process(lead, now, opts) {
        const outcome = await this.evaluate(lead, now, opts);
        if (outcome !== 'sent' && outcome !== 'failed' && outcome !== 'asesor' && outcome !== 'restriccion_cliente') {
            await this.prisma.lead.update({ where: { id: lead.id }, data: { followupSentAt: now } });
        }
        return outcome;
    }
    async evaluate(lead, now, opts) {
        const last = await this.prisma.message.findFirst({
            where: { conversation: { leadId: lead.id } },
            orderBy: { sentAt: 'desc' },
            select: { direction: true },
        });
        if (!last || last.direction === client_1.MessageDirection.IN)
            return 'sin_responder';
        const lastIn = await this.prisma.message.findFirst({
            where: { conversation: { leadId: lead.id }, direction: client_1.MessageDirection.IN },
            orderBy: { sentAt: 'desc' },
            select: { sentAt: true },
        });
        const done = await this.prisma.leadEvent.count({
            where: { leadId: lead.id, type: { in: exports.FOLLOWUP_EVENTS }, createdAt: { gt: lastIn?.sentAt ?? new Date(0) } },
        });
        if (done >= opts.max)
            return 'maximo';
        const upcoming = await this.prisma.appointment.count({
            where: { leadId: lead.id, status: { in: [client_1.AppointmentStatus.AGENDADA, client_1.AppointmentStatus.CONFIRMADA] }, startsAt: { gt: now } },
        });
        if (upcoming)
            return 'cita_pendiente';
        const who = [lead.firstName, lead.lastName].filter(Boolean).join(' ') || lead.identity.displayName || lead.identity.externalId;
        if (lead.botPaused) {
            await this.prisma.lead.update({ where: { id: lead.id }, data: { followupSentAt: now } });
            await this.core.addEvent(lead.id, 'seguimiento_asesor', { dias: opts.days, numero: done + 1 }, 'sistema');
            await this.core.notifyOwnerOrAdmins(lead.assignedUserId, 'Lead sin actividad', `${who} no escribe hace ${opts.days} días${lead.property ? ` (${lead.property.code})` : ''}. Retómalo cuando puedas.`, lead);
            return 'asesor';
        }
        const phone = (0, phone_1.toE164)(lead.client?.phone) ??
            (lead.identity.kind === client_1.IdentityKind.PHONE ? (0, phone_1.toE164)(lead.identity.externalId) : null) ??
            (0, phone_1.toE164)(lead.phone);
        if (!phone)
            return 'sin_telefono';
        if (lead.client?.alertsPreference === client_1.AlertsPreference.OPTED_OUT)
            return 'opted_out';
        if (await this.guard.isBlacklisted(phone))
            return 'blacklist';
        const prefs = (lead.client?.contactPreferences ?? lead.contactPreferences ?? null);
        if (!(0, alert_schedule_1.clientAllows)(now, prefs))
            return 'restriccion_cliente';
        const p = lead.property;
        const property = p && p.isPublic && !p.deletedAt && p.status !== client_1.PropertyStatus.Vendido ? p : null;
        const name = (0, outreach_rules_1.greetingName)(lead.firstName, lead.client?.firstName, lead.identity.displayName);
        const interest = (0, outreach_rules_1.interestLabel)(property);
        const res = await this.n8n.call('bre-43-seguimiento-lead', {
            refId: lead.id,
            to: phone.replace(/\D/g, ''),
            templateName: opts.templateName,
            language: 'es',
            bodyParams: [name, interest],
            buttonPayloads: ['info', 'no', 'baja'].map((x) => `seguimiento:${lead.id}:${x}`),
        }, 30_000);
        const ok = res.ok && res.data?.ok === true;
        await this.prisma.lead.update({ where: { id: lead.id }, data: { followupSentAt: now } });
        if (ok) {
            await this.core.addEvent(lead.id, 'seguimiento', { numero: done + 1, texto: (0, outreach_rules_1.renderFollowup)(name, interest), botones: outreach_rules_1.FOLLOWUP_BUTTONS, messageId: res.data?.messageId ?? null, ok: true }, 'sistema');
            return 'sent';
        }
        const error = String(res.data?.error ?? res.error ?? 'Sin respuesta de n8n').slice(0, 300);
        await this.core.addEvent(lead.id, 'seguimiento_fallido', { error }, 'sistema');
        this.logger.warn(`Seguimiento del lead ${lead.id} no enviado: ${error}`);
        return 'failed';
    }
};
exports.LeadFollowupsService = LeadFollowupsService;
__decorate([
    (0, schedule_1.Cron)('20 * * * *'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], LeadFollowupsService.prototype, "tick", null);
exports.LeadFollowupsService = LeadFollowupsService = LeadFollowupsService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(5, (0, common_1.Inject)(redis_module_1.REDIS_CLIENT)),
    __metadata("design:paramtypes", [config_1.ConfigService,
        prisma_service_1.PrismaService,
        n8n_client_service_1.N8nClientService,
        capture_core_service_1.CaptureCoreService,
        contact_guard_service_1.ContactGuardService, Function])
], LeadFollowupsService);
//# sourceMappingURL=lead-followups.service.js.map