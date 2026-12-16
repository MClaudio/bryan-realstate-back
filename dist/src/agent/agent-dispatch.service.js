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
var AgentDispatchService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AgentDispatchService = exports.DEBOUNCE_MS = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const client_1 = require("@prisma/client");
const bullmq_1 = require("bullmq");
const prisma_service_1 = require("../prisma/prisma.service");
const n8n_client_service_1 = require("../integrations/n8n/n8n-client.service");
const redis_module_1 = require("../redis/redis.module");
const client_flow_service_1 = require("../lead-capture/client-flow.service");
const whatsapp_lines_service_1 = require("../lead-capture/whatsapp-lines.service");
const agent_tools_service_1 = require("./agent-tools.service");
const conversation_token_1 = require("./conversation-token");
const client_profile_1 = require("./client-profile");
const allowed_hosts_1 = require("./allowed-hosts");
const fallback_message_1 = require("./fallback-message");
const outreach_rules_1 = require("../outreach/outreach-rules");
const QUEUE = 'agent-dispatch';
exports.DEBOUNCE_MS = (() => {
    const v = Number(process.env.AGENT_DEBOUNCE_MS);
    return Number.isFinite(v) && v >= 3000 && v <= 60000 ? v : 15000;
})();
const LOCK_TTL_SECONDS = 120;
const HISTORY_SIZE = 20;
let AgentDispatchService = AgentDispatchService_1 = class AgentDispatchService {
    config;
    prisma;
    n8n;
    clientFlow;
    lines;
    tools;
    redis;
    logger = new common_1.Logger(AgentDispatchService_1.name);
    queue;
    worker;
    constructor(config, prisma, n8n, clientFlow, lines, tools, redis) {
        this.config = config;
        this.prisma = prisma;
        this.n8n = n8n;
        this.clientFlow = clientFlow;
        this.lines = lines;
        this.tools = tools;
        this.redis = redis;
    }
    onModuleInit() {
        this.clientFlow.registerDispatcher((id) => this.schedule(id));
        if (this.config.get('LEAD_CAPTURE_ENABLED') !== 'true')
            return;
        const connection = (0, redis_module_1.buildRedisOptions)(this.config);
        this.queue = new bullmq_1.Queue(QUEUE, {
            connection,
            defaultJobOptions: {
                attempts: 2,
                backoff: { type: 'fixed', delay: 5000 },
                removeOnComplete: true,
                removeOnFail: 200,
            },
        });
        this.worker = new bullmq_1.Worker(QUEUE, (job) => this.process(job), {
            connection,
            concurrency: 3,
        });
        this.worker.on('failed', (job, err) => this.logger.error(`Agente falló en ${job?.data.conversationId ?? '?'}: ${err.message}`));
    }
    async onModuleDestroy() {
        await this.worker?.close();
        await this.queue?.close();
    }
    async schedule(conversationId) {
        if (!this.queue)
            return;
        const jobId = `conv-${conversationId}`;
        try {
            const existing = await this.queue.getJob(jobId);
            if (existing) {
                const state = await existing.getState();
                if (state === 'delayed' || state === 'waiting')
                    await existing.remove();
                else if (state === 'active') {
                    await this.queue.add('reply', { conversationId }, { jobId: `${jobId}-${Date.now()}`, delay: exports.DEBOUNCE_MS });
                    return;
                }
                else
                    await existing.remove().catch(() => undefined);
            }
            await this.queue.add('reply', { conversationId }, { jobId, delay: exports.DEBOUNCE_MS });
        }
        catch (error) {
            this.logger.warn(`No se pudo agendar al agente: ${error instanceof Error ? error.message : error}`);
        }
    }
    async process(job) {
        const { conversationId } = job.data;
        const lockKey = (0, client_flow_service_1.agentLockKey)(conversationId);
        const got = await this.redis.set(lockKey, job.id ?? '1', 'EX', LOCK_TTL_SECONDS, 'NX');
        if (got !== 'OK') {
            await this.queue?.add('reply', { conversationId }, { jobId: `conv-${conversationId}-${Date.now()}`, delay: 5000 });
            return;
        }
        try {
            const payload = await this.buildPayload(conversationId);
            if (!payload)
                return;
            const result = await this.n8n.call('bre-31-agente-clientes', payload, 120_000);
            if (!result.ok)
                throw new Error(`BRE-31: ${result.error ?? result.status}`);
        }
        finally {
            await this.redis.del(lockKey).catch(() => undefined);
        }
    }
    async buildPayload(conversationId) {
        const conversation = await this.prisma.conversation.findUnique({
            where: { id: conversationId },
            include: {
                lead: {
                    include: {
                        identity: true,
                        client: true,
                        property: { select: { code: true } },
                    },
                },
                messages: { orderBy: { sentAt: 'desc' }, take: HISTORY_SIZE },
            },
        });
        if (!conversation?.lead)
            return null;
        const lead = conversation.lead;
        const line = conversation.lineCode
            ? await this.lines.byCode(conversation.lineCode)
            : null;
        const decision = await this.clientFlow.shouldAgentReply(line, conversation, lead);
        if (!decision.reply)
            return null;
        const history = [...conversation.messages].reverse();
        const lastOut = [...history]
            .reverse()
            .find((m) => m.direction === client_1.MessageDirection.OUT);
        const pending = history.filter((m) => m.direction === client_1.MessageDirection.IN &&
            (!lastOut || m.sentAt > lastOut.sentAt));
        if (!pending.length)
            return null;
        const settings = await this.prisma.leadCaptureSettings.findFirst();
        const property = lead.property?.code
            ? await this.tools.propertyDetail(lead.property.code)
            : null;
        const now = new Date();
        const [upcoming, template] = await Promise.all([
            this.prisma.appointment.findFirst({
                where: {
                    leadId: lead.id,
                    status: {
                        in: [client_1.AppointmentStatus.AGENDADA, client_1.AppointmentStatus.CONFIRMADA],
                    },
                    startsAt: { gt: new Date(now.getTime() - 3600_000) },
                },
                orderBy: { startsAt: 'asc' },
                include: { property: { select: { code: true } } },
            }),
            this.prisma.leadEvent.findFirst({
                where: {
                    leadId: lead.id,
                    type: { in: ['recordatorio', 'seguimiento'] },
                    createdAt: { gte: new Date(now.getTime() - 7 * 86400_000) },
                },
                orderBy: { createdAt: 'desc' },
            }),
        ]);
        const templateDetail = (template?.detail ?? null);
        const prefs = (lead.client?.contactPreferences ??
            lead.contactPreferences);
        const isEvolution = conversation.lineCode === client_1.WhatsappLineCode.ADMIN ||
            conversation.lineCode === client_1.WhatsappLineCode.ASESOR;
        return {
            conversationToken: (0, conversation_token_1.signConversationToken)(this.config.get('N8N_JWT_SECRET') ?? '', lead.id, conversation.id),
            now: new Date().toISOString(),
            channel: {
                line: conversation.lineCode,
                channel: conversation.channel,
                replyVia: isEvolution ? 'EVOLUTION' : 'CHATWOOT_BOT',
                chatwootConversationId: conversation.chatwootConversationId,
                evolutionInstance: isEvolution
                    ? (line?.evolutionInstance ?? null)
                    : null,
                phone: lead.identity.kind === client_1.IdentityKind.PHONE
                    ? lead.identity.externalId
                    : lead.client?.phone || lead.phone || null,
                isMessengerOrInstagram: conversation.channel === client_1.LeadChannel.MESSENGER ||
                    conversation.channel === client_1.LeadChannel.INSTAGRAM ||
                    conversation.channel === client_1.LeadChannel.WEB_CHAT,
            },
            lead: {
                ref: lead.refCode,
                stage: lead.stage,
                firstName: lead.firstName ?? lead.client?.firstName ?? null,
                lastName: lead.lastName ?? lead.client?.lastName ?? null,
                email: lead.email ?? lead.client?.email ?? null,
                known: lead.profile
                    ? (0, client_profile_1.renderProfile)(lead.profile)
                    : null,
                contactRestrictions: (0, client_profile_1.preferencesSummary)(prefs),
                alertsPreference: lead.client?.alertsPreference ?? null,
                hasClient: !!lead.clientId,
            },
            propertyOfInterest: property && 'encontrada' in property && property.encontrada
                ? property
                : null,
            upcomingAppointment: upcoming
                ? {
                    when: (0, outreach_rules_1.whenLabel)(upcoming.startsAt, now),
                    startsAt: upcoming.startsAt,
                    propertyCode: upcoming.property?.code ?? null,
                    confirmed: upcoming.status === client_1.AppointmentStatus.CONFIRMADA,
                    rescheduleRequested: !!upcoming.rescheduleRequestedAt,
                }
                : null,
            recentTemplate: template && templateDetail?.ok && templateDetail.texto
                ? {
                    kind: template.type,
                    text: templateDetail.texto,
                    buttons: templateDetail.botones ?? [],
                    sentAt: template.createdAt,
                }
                : null,
            pendingMessages: pending.map((m) => ({
                id: m.id,
                text: m.content ?? '',
                sentAt: m.sentAt,
            })),
            history: history.map((m) => ({
                id: m.id,
                role: m.senderType === client_1.MessageSender.CONTACT
                    ? 'cliente'
                    : m.senderType === client_1.MessageSender.BOT
                        ? 'asistente'
                        : 'asesor',
                text: m.senderType === client_1.MessageSender.BOT &&
                    (0, fallback_message_1.isFallbackMessage)(m.content, settings?.guideMessages)
                    ? `${fallback_message_1.FALLBACK_HISTORY_NOTE} ${m.content ?? ''}`
                    : (m.content ?? ''),
                sentAt: m.sentAt,
            })),
            lastBotMessage: [...history].reverse().find((m) => m.senderType === client_1.MessageSender.BOT)
                ?.content ?? null,
            settings: {
                model: settings?.aiModel ?? 'gpt-5.4-mini',
                personaName: settings?.personaName ?? 'Sofía',
                personaStyle: settings?.personaStyle ?? null,
                useTu: settings?.useTuDefault ?? true,
                maxEmojisPerMessage: settings?.maxEmojisPerMessage ?? 1,
                companyWaNumber: settings?.companyWaNumber ?? null,
                styleExamples: settings?.styleExamples ?? [],
                privacyNoticeUrl: settings?.privacyNoticeUrl ?? null,
                firstContact: history.filter((m) => m.senderType === client_1.MessageSender.BOT).length ===
                    0,
            },
            allowedHosts: (0, allowed_hosts_1.allowedHosts)(),
        };
    }
};
exports.AgentDispatchService = AgentDispatchService;
exports.AgentDispatchService = AgentDispatchService = AgentDispatchService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(6, (0, common_1.Inject)(redis_module_1.REDIS_CLIENT)),
    __metadata("design:paramtypes", [config_1.ConfigService,
        prisma_service_1.PrismaService,
        n8n_client_service_1.N8nClientService,
        client_flow_service_1.ClientFlowService,
        whatsapp_lines_service_1.WhatsappLinesService,
        agent_tools_service_1.AgentToolsService, Function])
], AgentDispatchService);
//# sourceMappingURL=agent-dispatch.service.js.map