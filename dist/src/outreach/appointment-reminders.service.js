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
var AppointmentRemindersService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppointmentRemindersService = void 0;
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
const outreach_rules_1 = require("./outreach-rules");
const APPT_INCLUDE = {
    property: { select: { code: true, propertyType: true, referenceSector: true, city: { select: { name: true } } } },
    client: { select: { firstName: true, phone: true, contactPreferences: true } },
    lead: {
        select: {
            id: true,
            firstName: true,
            phone: true,
            contactPreferences: true,
            identity: { select: { kind: true, externalId: true, displayName: true } },
        },
    },
};
let AppointmentRemindersService = AppointmentRemindersService_1 = class AppointmentRemindersService {
    config;
    prisma;
    n8n;
    core;
    guard;
    redis;
    logger = new common_1.Logger(AppointmentRemindersService_1.name);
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
        const lock = await this.redis.set('bre:reminders-lock', '1', 'EX', 240, 'NX').catch(() => null);
        if (lock !== 'OK')
            return;
        try {
            const r = await this.run(new Date());
            if (r.sent || r.failed)
                this.logger.log(`Recordatorios: ${r.sent} enviados, ${r.failed} fallidos, ${r.skipped} omitidos`);
        }
        catch (error) {
            this.logger.error(`Recordatorios: ${error instanceof Error ? error.message : error}`);
        }
        finally {
            await this.redis.del('bre:reminders-lock').catch(() => undefined);
        }
    }
    async run(now) {
        const result = { sent: 0, failed: 0, skipped: 0 };
        const s = await this.prisma.leadCaptureSettings.findFirst();
        if (!s?.remindersEnabled)
            return result;
        const kinds = [...(s.reminder24h ? ['24h'] : []), ...(s.reminder2h ? ['2h'] : [])];
        if (!kinds.length)
            return result;
        const appts = await this.prisma.appointment.findMany({
            where: {
                status: { in: [client_1.AppointmentStatus.AGENDADA, client_1.AppointmentStatus.CONFIRMADA] },
                startsAt: { gt: now, lte: new Date(now.getTime() + 25 * 3600_000) },
                OR: [{ reminder24hSent: false }, { reminder2hSent: false }],
            },
            include: APPT_INCLUDE,
            orderBy: { startsAt: 'asc' },
            take: 100,
        });
        for (const appt of appts) {
            for (const kind of kinds) {
                if (kind === '24h' ? appt.reminder24hSent : appt.reminder2hSent)
                    continue;
                const prefs = (appt.client?.contactPreferences ?? appt.lead?.contactPreferences ?? null);
                const decision = (0, outreach_rules_1.reminderDecision)(appt, kind, now, prefs);
                if (decision.action === 'wait')
                    continue;
                if (decision.action === 'skip') {
                    await this.markSkipped(appt, kind, decision.reason);
                    result.skipped += 1;
                    continue;
                }
                const outcome = await this.send(appt, kind, now, s.reminderTemplateName || 'recordatorio_visita');
                result[outcome] += 1;
            }
        }
        return result;
    }
    phoneOf(appt) {
        return ((0, phone_1.toE164)(appt.client?.phone) ??
            (appt.lead?.identity.kind === client_1.IdentityKind.PHONE ? (0, phone_1.toE164)(appt.lead.identity.externalId) : null) ??
            (0, phone_1.toE164)(appt.lead?.phone));
    }
    async claim(appt, kind) {
        const flag = kind === '24h' ? 'reminder24hSent' : 'reminder2hSent';
        const { count } = await this.prisma.appointment.updateMany({
            where: { id: appt.id, [flag]: false },
            data: { [flag]: true },
        });
        return count === 1;
    }
    async markSkipped(appt, kind, reason) {
        if (!(await this.claim(appt, kind)))
            return;
        if (appt.leadId)
            await this.core.addEvent(appt.leadId, 'recordatorio', { appointmentId: appt.id, tipo: kind, omitido: reason }, 'sistema');
    }
    async send(appt, kind, now, templateName) {
        const phone = this.phoneOf(appt);
        if (!phone) {
            await this.markSkipped(appt, kind, 'sin_telefono');
            return 'skipped';
        }
        if (await this.guard.isBlacklisted(phone)) {
            await this.markSkipped(appt, kind, 'blacklist');
            return 'skipped';
        }
        if (!(await this.claim(appt, kind)))
            return 'skipped';
        const name = (0, outreach_rules_1.greetingName)(appt.lead?.firstName, appt.client?.firstName, appt.lead?.identity.displayName);
        const target = (0, outreach_rules_1.visitTarget)(appt.property);
        const when = (0, outreach_rules_1.whenLabel)(appt.startsAt, now);
        const res = await this.n8n.call('bre-40-recordatorio-cita', {
            refId: appt.id,
            to: phone.replace(/\D/g, ''),
            templateName,
            language: 'es',
            bodyParams: [name, target, when],
            buttonPayloads: [`cita:${appt.id}:ok`, `cita:${appt.id}:cambiar`],
        }, 30_000);
        const ok = res.ok && res.data?.ok === true;
        const error = ok ? null : String(res.data?.error ?? res.error ?? 'Sin respuesta de n8n').slice(0, 300);
        await this.prisma.appointment.update({
            where: { id: appt.id },
            data: ok
                ? { [kind === '24h' ? 'reminder24hAt' : 'reminder2hAt']: new Date(), reminderError: null }
                : { reminderError: `${kind}: ${error}` },
        });
        if (appt.leadId) {
            await this.core.addEvent(appt.leadId, 'recordatorio', {
                appointmentId: appt.id,
                tipo: kind,
                ok,
                ...(ok ? { texto: (0, outreach_rules_1.renderReminder)(name, target, when), botones: outreach_rules_1.REMINDER_BUTTONS, messageId: res.data?.messageId ?? null } : { error }),
            }, 'sistema');
        }
        if (!ok)
            this.logger.warn(`Recordatorio ${kind} de la cita ${appt.id} no enviado: ${error}`);
        return ok ? 'sent' : 'failed';
    }
};
exports.AppointmentRemindersService = AppointmentRemindersService;
__decorate([
    (0, schedule_1.Cron)('*/5 * * * *'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AppointmentRemindersService.prototype, "tick", null);
exports.AppointmentRemindersService = AppointmentRemindersService = AppointmentRemindersService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(5, (0, common_1.Inject)(redis_module_1.REDIS_CLIENT)),
    __metadata("design:paramtypes", [config_1.ConfigService,
        prisma_service_1.PrismaService,
        n8n_client_service_1.N8nClientService,
        capture_core_service_1.CaptureCoreService,
        contact_guard_service_1.ContactGuardService, Function])
], AppointmentRemindersService);
//# sourceMappingURL=appointment-reminders.service.js.map