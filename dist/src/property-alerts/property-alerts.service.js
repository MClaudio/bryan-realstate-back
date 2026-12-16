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
var PropertyAlertsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.PropertyAlertsService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const schedule_1 = require("@nestjs/schedule");
const client_1 = require("@prisma/client");
const bullmq_1 = require("bullmq");
const prisma_service_1 = require("../prisma/prisma.service");
const redis_module_1 = require("../redis/redis.module");
const n8n_client_service_1 = require("../integrations/n8n/n8n-client.service");
const notifications_service_1 = require("../notifications/notifications.service");
const files_service_1 = require("../files/files.service");
const property_alert_message_ai_service_1 = require("../ai/property-alert-message-ai.service");
const recommendations_queue_service_1 = require("../recommendations/recommendations-queue.service");
const contact_guard_service_1 = require("../lead-capture/contact-guard.service");
const phone_1 = require("../lead-capture/utils/phone");
const wa_quality_1 = require("../lead-capture/utils/wa-quality");
const alert_schedule_1 = require("./alert-schedule");
const alert_message_1 = require("./alert-message");
const QUEUE = 'property-alerts';
const SPACING_MS = 72_000;
const ACTIVE = [
    client_1.PropertyAlertStatus.SCHEDULED,
    client_1.PropertyAlertStatus.QUEUED,
    client_1.PropertyAlertStatus.SENT,
    client_1.PropertyAlertStatus.DELIVERED,
    client_1.PropertyAlertStatus.READ,
    client_1.PropertyAlertStatus.REPLIED,
    client_1.PropertyAlertStatus.DECLINED,
];
const LEVEL_ORDER = { ALTO: 0, MEDIO: 1, BAJO: 2 };
const PROPERTY_SELECT = {
    id: true,
    code: true,
    address: true,
    propertyType: true,
    status: true,
    isPublic: true,
    deletedAt: true,
    referenceSector: true,
    landArea: true,
    constructionArea: true,
    price: true,
    hasBasicServices: true,
    basicServices: true,
    publicShortDescription: true,
    alertMessageText: true,
    alertMessageHash: true,
    alertsAutoSentAt: true,
    advisorId: true,
    city: { select: { name: true } },
    files: { where: { fileType: 'image' }, orderBy: { sortOrder: 'asc' }, take: 1, select: { file: { select: { id: true, path: true } } } },
};
const maskPhone = (p) => (p ? `${p.slice(0, 4)}•••${p.slice(-3)}` : null);
let PropertyAlertsService = PropertyAlertsService_1 = class PropertyAlertsService {
    config;
    prisma;
    n8n;
    notifications;
    files;
    ai;
    recommendations;
    guard;
    redis;
    logger = new common_1.Logger(PropertyAlertsService_1.name);
    queue;
    worker;
    constructor(config, prisma, n8n, notifications, files, ai, recommendations, guard, redis) {
        this.config = config;
        this.prisma = prisma;
        this.n8n = n8n;
        this.notifications = notifications;
        this.files = files;
        this.ai = ai;
        this.recommendations = recommendations;
        this.guard = guard;
        this.redis = redis;
    }
    onModuleInit() {
        this.recommendations.registerPropertyHook((propertyId) => this.onPropertyRecomputed(propertyId));
        if (this.config.get('LEAD_CAPTURE_ENABLED') !== 'true')
            return;
        const connection = (0, redis_module_1.buildRedisOptions)(this.config);
        this.queue = new bullmq_1.Queue(QUEUE, {
            connection,
            defaultJobOptions: { attempts: 2, backoff: { type: 'fixed', delay: 60_000 }, removeOnComplete: true, removeOnFail: 500 },
        });
        this.worker = new bullmq_1.Worker(QUEUE, (job) => this.process(job), { connection, concurrency: 1 });
        this.worker.on('failed', (job, err) => this.logger.error(`Aviso ${job?.data.alertId ?? '?'} falló: ${err.message}`));
    }
    async onModuleDestroy() {
        await this.worker?.close();
        await this.queue?.close();
    }
    async loadProperty(propertyId) {
        const p = await this.prisma.property.findUnique({ where: { id: propertyId }, select: PROPERTY_SELECT });
        if (!p || p.deletedAt)
            throw new common_1.NotFoundException('Propiedad no encontrada');
        return p;
    }
    assertPublishable(p) {
        if (!p.isPublic)
            throw new common_1.BadRequestException('Marca la propiedad como Pública para enviar avisos.');
        if (p.status === client_1.PropertyStatus.Vendido)
            throw new common_1.BadRequestException('La propiedad está vendida.');
    }
    async imageUrl(p) {
        const file = p.files[0]?.file;
        if (!file)
            return null;
        try {
            const { url } = await this.files.getPublicUrl(file);
            return /^https?:\/\//.test(url) ? url : null;
        }
        catch {
            return null;
        }
    }
    async message(p, regenerate = false) {
        const facts = (0, alert_message_1.buildAlertFacts)(p);
        const hash = (0, alert_message_1.factsHash)(facts);
        if (!regenerate && p.alertMessageText && p.alertMessageHash === hash) {
            return { text: p.alertMessageText, aiGenerated: true, facts };
        }
        let text = null;
        for (let attempt = 0; attempt < 2 && !text; attempt += 1) {
            const generated = await this.ai.generate(facts);
            if (!generated)
                break;
            const check = (0, alert_message_1.validateAlertText)(generated, facts);
            if (check.ok)
                text = check.text;
            else
                this.logger.warn(`Texto de aviso de ${p.code} rechazado: ${check.violations.join(', ')}`);
        }
        const aiGenerated = !!text;
        text ??= (0, alert_message_1.validateAlertText)((0, alert_message_1.fallbackAlertText)(facts), facts).text;
        await this.prisma.property.update({ where: { id: p.id }, data: { alertMessageText: text, alertMessageHash: hash } });
        return { text, aiGenerated, facts };
    }
    async settings() {
        const s = await this.prisma.leadCaptureSettings.findFirst();
        return {
            alertsAuto: s?.alertsAuto ?? false,
            sendHours: s?.alertsSendHours ?? null,
            nonWorkingDays: (s?.nonWorkingDays ?? []).map((d) => d.toISOString().slice(0, 10)),
            templateName: s?.alertsTemplateName || 'nueva_propiedad_interes',
        };
    }
    async candidates(propertyId) {
        const [matches, alerted, settings] = await Promise.all([
            this.prisma.propertyMatch.findMany({
                where: { propertyId },
                include: { client: { select: { id: true, firstName: true, lastName: true, phone: true, alertsPreference: true, contactPreferences: true } } },
                orderBy: { score: 'desc' },
            }),
            this.prisma.propertyAlert.findMany({ where: { propertyId, status: { in: ACTIVE } }, select: { clientId: true } }),
            this.settings(),
        ]);
        const already = new Set(alerted.map((a) => a.clientId));
        const now = new Date();
        const base = (0, alert_schedule_1.nextAllowedSlot)(now, settings);
        const out = [];
        for (const m of matches) {
            const phone = (0, phone_1.toE164)(m.client.phone);
            const prefs = m.client.contactPreferences ?? null;
            let excludedReason = null;
            if (m.client.alertsPreference === client_1.AlertsPreference.OPTED_OUT)
                excludedReason = 'opted_out';
            else if (!phone)
                excludedReason = 'sin_telefono';
            else if (await this.guard.isBlacklisted(phone))
                excludedReason = 'blacklist';
            else if (already.has(m.clientId))
                excludedReason = 'ya_avisado';
            const own = prefs ? (0, alert_schedule_1.nextAllowedSlot)(base, { ...settings, prefs }) : base;
            out.push({
                clientId: m.clientId,
                name: `${m.client.firstName} ${m.client.lastName}`.trim(),
                phoneMasked: maskPhone(phone),
                level: m.level,
                score: m.score,
                explanation: m.explanation,
                preference: m.client.alertsPreference,
                excludedReason,
                restrictedUntil: own.getTime() > base.getTime() ? own.toISOString() : null,
                prefs,
                phone,
            });
        }
        return out.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || b.score - a.score);
    }
    async preview(propertyId) {
        const p = await this.loadProperty(propertyId);
        this.assertPublishable(p);
        const [msg, candidates, settings, imageUrl, lastBatch] = await Promise.all([
            this.message(p),
            this.candidates(propertyId),
            this.settings(),
            this.imageUrl(p),
            this.prisma.propertyAlertBatch.findFirst({ where: { propertyId }, orderBy: { createdAt: 'desc' }, include: { sentBy: { select: { firstName: true, lastName: true } } } }),
        ]);
        const firstAlto = candidates.find((c) => c.level === client_1.MatchLevel.ALTO && !c.excludedReason) ?? candidates.find((c) => !c.excludedReason);
        const now = new Date();
        const firstAt = (0, alert_schedule_1.nextAllowedSlot)(now, settings);
        const strip = ({ prefs: _p, phone: _ph, ...c }) => c;
        const eligible = candidates.filter((c) => !c.excludedReason);
        return {
            property: { id: p.id, code: p.code, address: p.address },
            message: {
                text: msg.text,
                aiGenerated: msg.aiGenerated,
                imageUrl,
                buttons: alert_message_1.ALERT_BUTTONS,
                templateName: settings.templateName,
                previewFor: firstAlto?.name.split(' ')[0] ?? null,
                preview: (0, alert_message_1.renderAlertPreview)(firstAlto?.name.split(' ')[0] ?? null, msg.text),
            },
            groups: {
                ALTO: eligible.filter((c) => c.level === client_1.MatchLevel.ALTO).map(strip),
                MEDIO: eligible.filter((c) => c.level === client_1.MatchLevel.MEDIO).map(strip),
                BAJO: eligible.filter((c) => c.level === client_1.MatchLevel.BAJO).map(strip),
            },
            excluded: candidates.filter((c) => c.excludedReason).map(strip),
            schedule: {
                immediate: firstAt.getTime() - now.getTime() < 60_000,
                firstAt: firstAt.toISOString(),
            },
            lastBatch,
        };
    }
    async regenerate(propertyId) {
        const p = await this.loadProperty(propertyId);
        const msg = await this.message(p, true);
        return { text: msg.text, aiGenerated: msg.aiGenerated, preview: (0, alert_message_1.renderAlertPreview)(null, msg.text) };
    }
    async send(propertyId, input, userId, trigger) {
        const lockKey = `bre:alerts-lock:${propertyId}`;
        const locked = await this.redis.set(lockKey, '1', 'EX', 60, 'NX').catch(() => 'OK');
        if (locked !== 'OK')
            throw new common_1.ConflictException('Ya se está enviando un aviso de esta propiedad.');
        try {
            const p = await this.loadProperty(propertyId);
            this.assertPublishable(p);
            const msg = await this.message(p);
            const check = (0, alert_message_1.validateAlertText)(input.messageText, msg.facts);
            if (!check.ok) {
                throw new common_1.BadRequestException(`El mensaje no se puede enviar: ${check.violations.map((v) => v.replace(/_/g, ' ')).join(', ')}. Solo puede usar datos de la ficha y no puede tener enlaces.`);
            }
            const settings = await this.settings();
            const selected = new Set(input.clientIds);
            const candidates = (await this.candidates(propertyId)).filter((c) => selected.has(c.clientId));
            const eligible = candidates.filter((c) => !c.excludedReason);
            const excluded = candidates.filter((c) => c.excludedReason && c.excludedReason !== 'ya_avisado');
            if (!eligible.length)
                throw new common_1.BadRequestException('No hay destinatarios válidos para este aviso.');
            const edited = check.text !== msg.text;
            const batch = await this.prisma.propertyAlertBatch.create({
                data: {
                    propertyId,
                    trigger,
                    sentById: userId,
                    messageText: check.text,
                    aiGenerated: msg.aiGenerated && !edited,
                    editedById: edited ? userId : null,
                    total: eligible.length,
                    skipped: excluded.length,
                },
            });
            let cursor = new Date();
            const schedule = [];
            for (const c of eligible) {
                const general = (0, alert_schedule_1.nextAllowedSlot)(cursor, settings);
                const at = c.prefs ? (0, alert_schedule_1.nextAllowedSlot)(general, { ...settings, prefs: c.prefs }) : general;
                schedule.push({ c, at });
                if (at.getTime() === general.getTime())
                    cursor = new Date(general.getTime() + SPACING_MS);
            }
            for (const { c, at } of schedule) {
                const alert = await this.prisma.propertyAlert.upsert({
                    where: { propertyId_clientId: { propertyId, clientId: c.clientId } },
                    create: {
                        propertyId, clientId: c.clientId, batchId: batch.id, matchLevel: c.level, matchScore: c.score,
                        trigger, status: client_1.PropertyAlertStatus.SCHEDULED, scheduledAt: at, templateName: settings.templateName,
                    },
                    update: {
                        batchId: batch.id, matchLevel: c.level, matchScore: c.score, trigger, status: client_1.PropertyAlertStatus.SCHEDULED,
                        scheduledAt: at, templateName: settings.templateName, skipReason: null, errorReason: null, sentAt: null,
                        deliveredAt: null, readAt: null, repliedAt: null, messageExternalId: null,
                    },
                });
                await this.enqueue(alert.id, at);
            }
            for (const c of excluded) {
                await this.prisma.propertyAlert.upsert({
                    where: { propertyId_clientId: { propertyId, clientId: c.clientId } },
                    create: { propertyId, clientId: c.clientId, batchId: batch.id, matchLevel: c.level, matchScore: c.score, trigger, status: client_1.PropertyAlertStatus.SKIPPED, skipReason: c.excludedReason },
                    update: { batchId: batch.id, status: client_1.PropertyAlertStatus.SKIPPED, skipReason: c.excludedReason },
                });
            }
            const firstAt = schedule.reduce((min, s) => (s.at < min ? s.at : min), schedule[0].at);
            const later = schedule.filter((s) => s.at.getTime() - Date.now() > 60_000).length;
            await this.prisma.propertyAlertBatch.update({ where: { id: batch.id }, data: { scheduledFor: firstAt } });
            if (trigger === client_1.AlertTrigger.AUTO_PUBLISH) {
                await this.prisma.property.update({ where: { id: propertyId }, data: { alertsAutoSentAt: new Date() } });
            }
            return {
                batchId: batch.id,
                total: eligible.length,
                skipped: excluded.length,
                immediate: firstAt.getTime() - Date.now() < 60_000,
                firstAt: firstAt.toISOString(),
                scheduledLater: later,
            };
        }
        finally {
            await this.redis.del(lockKey).catch(() => undefined);
        }
    }
    async enqueue(alertId, at, suffix = '') {
        if (!this.queue)
            return;
        const delay = Math.max(0, at.getTime() - Date.now());
        await this.queue
            .add('send', { alertId }, { jobId: `${alertId}${suffix}`, delay })
            .catch((error) => this.logger.warn(`No se pudo encolar el aviso ${alertId}: ${error instanceof Error ? error.message : error}`));
    }
    async onPropertyRecomputed(propertyId) {
        try {
            const settings = await this.settings();
            if (!settings.alertsAuto)
                return;
            const p = await this.prisma.property.findUnique({ where: { id: propertyId }, select: PROPERTY_SELECT });
            if (!p || p.deletedAt || !p.isPublic || p.status !== client_1.PropertyStatus.Nuevo || p.alertsAutoSentAt)
                return;
            const altos = (await this.candidates(propertyId)).filter((c) => c.level === client_1.MatchLevel.ALTO && !c.excludedReason);
            if (!altos.length)
                return;
            const msg = await this.message(p);
            await this.send(propertyId, { messageText: msg.text, clientIds: altos.map((c) => c.clientId) }, null, client_1.AlertTrigger.AUTO_PUBLISH);
        }
        catch (error) {
            this.logger.warn(`Aviso automático de ${propertyId} no enviado: ${error instanceof Error ? error.message : error}`);
        }
    }
    async process(job) {
        const alert = await this.prisma.propertyAlert.findUnique({
            where: { id: job.data.alertId },
            include: {
                batch: true,
                client: { select: { firstName: true, phone: true, alertsPreference: true, contactPreferences: true } },
            },
        });
        if (!alert || (alert.status !== client_1.PropertyAlertStatus.SCHEDULED && alert.status !== client_1.PropertyAlertStatus.QUEUED))
            return;
        if (alert.batch?.cancelledAt) {
            await this.prisma.propertyAlert.update({ where: { id: alert.id }, data: { status: client_1.PropertyAlertStatus.CANCELLED } });
            return this.finalize(alert.batchId);
        }
        const p = await this.prisma.property.findUnique({ where: { id: alert.propertyId }, select: PROPERTY_SELECT });
        const phone = (0, phone_1.toE164)(alert.client.phone);
        const skip = (reason) => this.prisma.propertyAlert
            .update({ where: { id: alert.id }, data: { status: client_1.PropertyAlertStatus.SKIPPED, skipReason: reason } })
            .then(() => this.bump(alert.batchId, 'skipped'));
        if (!p || p.deletedAt || !p.isPublic || p.status === client_1.PropertyStatus.Vendido)
            return skip('propiedad_no_publica');
        if (alert.client.alertsPreference === client_1.AlertsPreference.OPTED_OUT)
            return skip('opted_out');
        if (!phone)
            return skip('sin_telefono');
        if (await this.guard.isBlacklisted(phone))
            return skip('blacklist');
        const settings = await this.settings();
        const slot = (0, alert_schedule_1.nextAllowedSlot)(new Date(), { ...settings, prefs: alert.client.contactPreferences });
        if (slot.getTime() - Date.now() > 60_000) {
            await this.prisma.propertyAlert.update({ where: { id: alert.id }, data: { scheduledAt: slot } });
            return this.enqueue(alert.id, slot, `-r${Date.now()}`);
        }
        if (await this.qualityIsPoor()) {
            const retryAt = new Date(Date.now() + 6 * 3600_000);
            await this.prisma.propertyAlert.update({ where: { id: alert.id }, data: { scheduledAt: retryAt } });
            await this.warnQualityOnce();
            return this.enqueue(alert.id, retryAt, `-q${Date.now()}`);
        }
        await this.prisma.propertyAlert.update({ where: { id: alert.id }, data: { status: client_1.PropertyAlertStatus.QUEUED } });
        const result = await this.n8n.call('bre-45-aviso-nueva-propiedad', {
            alertId: alert.id,
            to: phone.replace(/\D/g, ''),
            firstName: (alert.client.firstName || '').split(' ')[0] || 'cliente',
            content: alert.batch?.messageText ?? p.alertMessageText ?? '',
            imageUrl: await this.imageUrl(p),
            templateName: alert.templateName ?? settings.templateName,
            language: 'es',
            propertyCode: p.code,
        }, 30_000);
        const ok = result.ok && result.data?.ok === true;
        await this.prisma.propertyAlert.update({
            where: { id: alert.id },
            data: ok
                ? { status: client_1.PropertyAlertStatus.SENT, sentAt: new Date(), messageExternalId: result.data?.messageId ?? null }
                : { status: client_1.PropertyAlertStatus.FAILED, errorReason: String(result.data?.error ?? result.error ?? 'Sin respuesta de n8n').slice(0, 500) },
        });
        await this.bump(alert.batchId, ok ? 'sent' : 'failed');
    }
    async bump(batchId, field) {
        if (!batchId)
            return;
        await this.prisma.propertyAlertBatch.update({ where: { id: batchId }, data: { [field]: { increment: 1 } } });
        await this.finalize(batchId);
    }
    async finalize(batchId) {
        if (!batchId)
            return;
        const pending = await this.prisma.propertyAlert.count({
            where: { batchId, status: { in: [client_1.PropertyAlertStatus.SCHEDULED, client_1.PropertyAlertStatus.QUEUED] } },
        });
        if (pending)
            return;
        const batch = await this.prisma.propertyAlertBatch.findUnique({ where: { id: batchId }, include: { property: { select: { code: true } } } });
        if (!batch || batch.finishedAt)
            return;
        await this.prisma.propertyAlertBatch.update({ where: { id: batchId }, data: { finishedAt: new Date() } });
        const recipients = batch.sentById
            ? [batch.sentById]
            : (await this.prisma.user.findMany({ where: { type: client_1.UserType.ADMIN, isActive: true }, select: { id: true } })).map((u) => u.id);
        for (const userId of recipients) {
            await this.notifications
                .createForUser({
                userId,
                title: 'Aviso de propiedad enviado',
                message: `Se envió el aviso de ${batch.property.code} a ${batch.sent} cliente(s)${batch.failed ? ` · ${batch.failed} fallido(s)` : ''}.`,
                path: `/admin/propiedades/ver/${batch.propertyId}`,
                actionType: client_1.NotificationActionType.NAVIGATE,
                entityType: 'property_alert_batch',
                entityId: batch.id,
            })
                .catch(() => undefined);
        }
    }
    qualityIsPoor() {
        return (0, wa_quality_1.whatsappQualityIsPoor)(this.prisma);
    }
    async warnQualityOnce() {
        const first = await this.redis.set('bre:alerts-quality-warned', '1', 'EX', 6 * 3600, 'NX').catch(() => null);
        if (first !== 'OK')
            return;
        const admins = await this.prisma.user.findMany({ where: { type: client_1.UserType.ADMIN, isActive: true }, select: { id: true } });
        for (const a of admins) {
            await this.notifications
                .createForUser({
                userId: a.id,
                title: 'Avisos de propiedades en pausa',
                message: 'Meta bajó la calidad del número de WhatsApp de la empresa. Los avisos se reintentarán en 6 horas.',
                path: '/admin/configuracion?tab=integrations',
                actionType: client_1.NotificationActionType.NAVIGATE,
            })
                .catch(() => undefined);
        }
    }
    async recover() {
        if (!this.queue)
            return;
        const due = await this.prisma.propertyAlert.findMany({
            where: { status: client_1.PropertyAlertStatus.SCHEDULED, scheduledAt: { lte: new Date(Date.now() - 2 * 60_000) } },
            select: { id: true },
            take: 200,
        });
        for (const a of due) {
            const job = await this.queue.getJob(a.id);
            if (!job)
                await this.enqueue(a.id, new Date(), `-rec${Date.now()}`);
        }
    }
    listBatches(propertyId) {
        return this.prisma.propertyAlertBatch.findMany({
            where: { propertyId },
            orderBy: { createdAt: 'desc' },
            take: 50,
            include: { sentBy: { select: { firstName: true, lastName: true } } },
        });
    }
    async batchDetail(propertyId, batchId) {
        const batch = await this.prisma.propertyAlertBatch.findFirst({
            where: { id: batchId, propertyId },
            include: {
                sentBy: { select: { firstName: true, lastName: true } },
                alerts: {
                    orderBy: [{ matchLevel: 'asc' }, { matchScore: 'desc' }],
                    include: { client: { select: { id: true, firstName: true, lastName: true, phone: true } } },
                },
            },
        });
        if (!batch)
            throw new common_1.NotFoundException('Envío no encontrado');
        const p = await this.loadProperty(propertyId);
        return {
            ...batch,
            imageUrl: await this.imageUrl(p),
            buttons: alert_message_1.ALERT_BUTTONS,
            preview: (0, alert_message_1.renderAlertPreview)(batch.alerts[0]?.client.firstName?.split(' ')[0] ?? null, batch.messageText),
            alerts: batch.alerts.map((a) => ({
                ...a,
                client: { id: a.client.id, name: `${a.client.firstName} ${a.client.lastName}`.trim(), phoneMasked: maskPhone((0, phone_1.toE164)(a.client.phone)) },
            })),
        };
    }
    async cancelBatch(propertyId, batchId) {
        const batch = await this.prisma.propertyAlertBatch.findFirst({ where: { id: batchId, propertyId } });
        if (!batch)
            throw new common_1.NotFoundException('Envío no encontrado');
        const { count } = await this.prisma.propertyAlert.updateMany({
            where: { batchId, status: client_1.PropertyAlertStatus.SCHEDULED },
            data: { status: client_1.PropertyAlertStatus.CANCELLED },
        });
        await this.prisma.propertyAlertBatch.update({ where: { id: batchId }, data: { cancelledAt: new Date() } });
        await this.finalize(batchId);
        return { cancelled: count };
    }
};
exports.PropertyAlertsService = PropertyAlertsService;
__decorate([
    (0, schedule_1.Cron)('*/5 * * * *'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], PropertyAlertsService.prototype, "recover", null);
exports.PropertyAlertsService = PropertyAlertsService = PropertyAlertsService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(8, (0, common_1.Inject)(redis_module_1.REDIS_CLIENT)),
    __metadata("design:paramtypes", [config_1.ConfigService,
        prisma_service_1.PrismaService,
        n8n_client_service_1.N8nClientService,
        notifications_service_1.NotificationsService,
        files_service_1.FilesService,
        property_alert_message_ai_service_1.PropertyAlertMessageAiService,
        recommendations_queue_service_1.RecommendationsQueueService,
        contact_guard_service_1.ContactGuardService, Function])
], PropertyAlertsService);
//# sourceMappingURL=property-alerts.service.js.map