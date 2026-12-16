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
var ClientFlowService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ClientFlowService = exports.WEB_CHAT_MAX_TOTAL_HOUR = exports.WEB_CHAT_MAX_PER_CONVERSATION_HOUR = exports.agentLockKey = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const schedule_1 = require("./utils/schedule");
const agentLockKey = (conversationId) => `bre:agent-lock:${conversationId}`;
exports.agentLockKey = agentLockKey;
exports.WEB_CHAT_MAX_PER_CONVERSATION_HOUR = 40;
exports.WEB_CHAT_MAX_TOTAL_HOUR = 400;
let ClientFlowService = ClientFlowService_1 = class ClientFlowService {
    config;
    prisma;
    logger = new common_1.Logger(ClientFlowService_1.name);
    constructor(config, prisma) {
        this.config = config;
        this.prisma = prisma;
    }
    async shouldAgentReply(line, conversation, lead, now = new Date()) {
        if (this.config.get('LEAD_AGENT_ENABLED') !== 'true') {
            return { reply: false, reason: 'agent_disabled' };
        }
        const settings = await this.prisma.leadCaptureSettings.findFirst();
        if (settings && !settings.botEnabled)
            return { reply: false, reason: 'bot_disabled' };
        if (line?.botMode === client_1.BotMode.OFF)
            return { reply: false, reason: 'line_off' };
        if (line?.botMode === client_1.BotMode.AFTER_HOURS &&
            (0, schedule_1.isWithinSchedule)(settings?.visitHours ?? null, now)) {
            return { reply: false, reason: 'within_office_hours' };
        }
        if (conversation.botPaused)
            return { reply: false, reason: 'conversation_paused' };
        if (lead.botPaused)
            return { reply: false, reason: 'lead_paused' };
        if (conversation.channel === client_1.LeadChannel.WEB_CHAT && (await this.webChatOverLimit(conversation.id, now))) {
            return { reply: false, reason: 'web_rate_limited' };
        }
        return { reply: true };
    }
    async webChatOverLimit(conversationId, now) {
        const since = new Date(now.getTime() - 60 * 60 * 1000);
        const incoming = { direction: client_1.MessageDirection.IN, senderType: client_1.MessageSender.CONTACT, sentAt: { gte: since } };
        const inConversation = await this.prisma.message.count({ where: { ...incoming, conversationId } });
        if (inConversation > exports.WEB_CHAT_MAX_PER_CONVERSATION_HOUR)
            return true;
        const total = await this.prisma.message.count({
            where: { ...incoming, conversation: { channel: client_1.LeadChannel.WEB_CHAT } },
        });
        if (total > exports.WEB_CHAT_MAX_TOTAL_HOUR) {
            this.logger.warn(`Chat de la web: más de ${exports.WEB_CHAT_MAX_TOTAL_HOUR} mensajes en la última hora; la IA deja de responder en la web.`);
            return true;
        }
        return false;
    }
    async onIncoming(input) {
        const decision = await this.shouldAgentReply(input.line, input.conversation, input.lead);
        if (!decision.reply) {
            this.logger.debug(`Agente no responde a ${input.lead.refCode}: ${decision.reason}`);
            return;
        }
        if (!this.dispatcher) {
            this.logger.warn('No hay despachador del agente registrado (AgentModule).');
            return;
        }
        await this.dispatcher(input.conversation.id);
    }
    dispatcher;
    registerDispatcher(fn) {
        this.dispatcher = fn;
    }
};
exports.ClientFlowService = ClientFlowService;
exports.ClientFlowService = ClientFlowService = ClientFlowService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService,
        prisma_service_1.PrismaService])
], ClientFlowService);
//# sourceMappingURL=client-flow.service.js.map