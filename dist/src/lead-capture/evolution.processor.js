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
var EvolutionProcessor_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.EvolutionProcessor = exports.FROM_ME_DELAY_MS = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const n8n_client_service_1 = require("../integrations/n8n/n8n-client.service");
const inbound_queue_service_1 = require("../internal/inbound-queue.service");
const capture_core_service_1 = require("./capture-core.service");
const redis_module_1 = require("../redis/redis.module");
const client_flow_service_1 = require("./client-flow.service");
const contact_guard_service_1 = require("./contact-guard.service");
const keyword_matcher_service_1 = require("./keyword-matcher.service");
const whatsapp_lines_service_1 = require("./whatsapp-lines.service");
const phone_1 = require("./utils/phone");
const ref_code_1 = require("./utils/ref-code");
exports.FROM_ME_DELAY_MS = 4000;
let EvolutionProcessor = EvolutionProcessor_1 = class EvolutionProcessor {
    prisma;
    queue;
    lines;
    guard;
    core;
    matcher;
    clientFlow;
    n8n;
    redis;
    logger = new common_1.Logger(EvolutionProcessor_1.name);
    constructor(prisma, queue, lines, guard, core, matcher, clientFlow, n8n, redis) {
        this.prisma = prisma;
        this.queue = queue;
        this.lines = lines;
        this.guard = guard;
        this.core = core;
        this.matcher = matcher;
        this.clientFlow = clientFlow;
        this.n8n = n8n;
        this.redis = redis;
    }
    async waitForBotDispatch(conversationId) {
        if (!this.redis)
            return;
        const key = (0, client_flow_service_1.agentLockKey)(conversationId);
        const deadline = Date.now() + 130_000;
        let waited = false;
        try {
            while (Date.now() < deadline && (await this.redis.exists(key)) === 1) {
                waited = true;
                await new Promise((resolve) => setTimeout(resolve, 1000));
            }
            if (waited)
                await new Promise((resolve) => setTimeout(resolve, 1500));
        }
        catch (error) {
            this.logger.warn(`No se pudo consultar el lock del agente: ${error instanceof Error ? error.message : error}`);
        }
    }
    onModuleInit() {
        this.queue.register(client_1.IntegrationSource.EVOLUTION, (event) => this.handle(event));
    }
    resolvePhone(data) {
        return (0, phone_1.toE164)(data.phone) ?? (0, phone_1.phoneFromJid)(data.remoteJid);
    }
    async decideRoute(data) {
        const line = await this.lines.byInstance(data.instance);
        if (!line || !line.isActive)
            return { route: 'ignored', reason: 'linea_desconocida' };
        if ((0, phone_1.isGroupOrBroadcastJid)(data.remoteJid))
            return { route: 'ignored', reason: 'grupo_o_difusion' };
        const phone = this.resolvePhone(data);
        if (!phone)
            return { route: 'ignored', reason: 'sin_telefono' };
        if (line.code === client_1.WhatsappLineCode.ADMIN) {
            if (!data.fromMe && (await this.guard.isActiveAdmin(phone)))
                return { route: 'polo' };
            return { route: 'ignored', reason: data.fromMe ? 'respuesta_polo' : 'linea_solo_admin' };
        }
        if (!data.fromMe && (await this.guard.isBlacklisted(phone))) {
            return { route: 'ignored', reason: 'lista_negra' };
        }
        return { route: 'client' };
    }
    async handle(event) {
        const data = event.payload;
        const line = await this.lines.byInstance(data.instance);
        const phone = this.resolvePhone(data);
        if (!line || !phone)
            return 'IGNORED';
        const isImport = data.import === true;
        const channel = line.code === client_1.WhatsappLineCode.ADMIN
            ? client_1.LeadChannel.WHATSAPP_ADMIN
            : line.code === client_1.WhatsappLineCode.ASESOR
                ? client_1.LeadChannel.WHATSAPP_ASESOR
                : client_1.LeadChannel.WHATSAPP_CLOUD;
        const sentAt = new Date((data.timestamp || Math.floor(Date.now() / 1000)) * 1000);
        const identity = await this.core.upsertIdentity({
            kind: client_1.IdentityKind.PHONE,
            externalId: phone,
            displayName: data.fromMe ? null : data.pushName ?? null,
        });
        const conversation = await this.core.upsertConversation({
            channel,
            externalThreadId: `${data.instance}:${phone}`,
            lineCode: line.code,
            chatwootInboxId: line.chatwootInboxId,
        });
        if (data.fromMe && !isImport)
            await this.waitForBotDispatch(conversation.id);
        const content = this.messageContent(data);
        const { message, created } = await this.core.addMessage({
            conversationId: conversation.id,
            externalId: `evo:${data.instance}:${data.messageId}`,
            direction: data.fromMe ? client_1.MessageDirection.OUT : client_1.MessageDirection.IN,
            senderType: data.fromMe ? client_1.MessageSender.AGENT : client_1.MessageSender.CONTACT,
            content,
            attachments: data.mediaType
                ? [{ type: data.mediaType, transcription: data.transcription ?? null }]
                : undefined,
            sentAt,
        });
        if (!created)
            return 'IGNORED';
        const linked = !data.fromMe && !isImport ? await this.core.linkByRefCode(identity, (0, ref_code_1.findRefCode)(content), channel) : null;
        const ensured = linked
            ? { lead: linked, created: false }
            : await this.core.ensureLead({
                identity,
                source: channel,
                stage: data.fromMe || isImport ? client_1.LeadStage.CONTACTADO : client_1.LeadStage.NUEVO,
                assignedUserId: line.ownerUserId,
                firstContactAt: sentAt,
            });
        const { lead, created: leadCreated } = ensured;
        const leadUpdate = { lastMessageAt: sentAt };
        if (data.fromMe && !lead.firstResponseAt)
            leadUpdate.firstResponseAt = sentAt;
        if (!conversation.leadId) {
            await this.prisma.conversation.update({
                where: { id: conversation.id },
                data: {
                    lead: { connect: { id: lead.id } },
                    ...(data.fromMe && !isImport ? { botPaused: true } : {}),
                },
            });
        }
        else if (data.fromMe && !isImport && !conversation.botPaused) {
            await this.prisma.conversation.update({
                where: { id: conversation.id },
                data: { botPaused: true },
            });
        }
        if (!data.fromMe && !lead.propertyId && content) {
            const match = await this.matcher.matchWhatsApp({
                lineCode: line.code,
                text: content,
                quotedStanzaId: data.quotedStanzaId,
            });
            if (match.propertyId) {
                leadUpdate.property = { connect: { id: match.propertyId } };
                if (match.socialPostId)
                    leadUpdate.socialPost = { connect: { id: match.socialPostId } };
                await this.recordKeywordInteraction(data, phone, match, lead.id, sentAt);
                await this.core.addEvent(lead.id, 'palabra_clave', { ...match, line: line.code }, 'sistema');
            }
            else if (match.ambiguousPropertyIds.length) {
                await this.core.addEvent(lead.id, 'palabra_clave_ambigua', { propertyIds: match.ambiguousPropertyIds, line: line.code }, 'sistema');
            }
        }
        const updatedLead = await this.prisma.lead.update({ where: { id: lead.id }, data: leadUpdate });
        if (isImport)
            return;
        if (leadCreated && !data.fromMe) {
            const who = identity.displayName ? `${identity.displayName} (${phone})` : phone;
            await this.core.notifyOwnerOrAdmins(line.ownerUserId, `Nuevo lead – ${line.displayName}`, `${who} escribió por ${line.displayName}: "${(content ?? '').slice(0, 120)}"`, updatedLead, { push: true });
        }
        await this.mirrorToChatwoot(line, conversation.id, identity.displayName, phone, message.id, {
            content,
            fromMe: data.fromMe,
            externalId: message.externalId,
            sentAt,
        });
        if (!data.fromMe) {
            const freshConversation = await this.prisma.conversation.findUniqueOrThrow({
                where: { id: conversation.id },
            });
            await this.clientFlow.onIncoming({ line, conversation: freshConversation, lead: updatedLead });
        }
    }
    async registerOutbound(input) {
        const line = await this.lines.byInstance(input.instance);
        const phone = (0, phone_1.toE164)(input.phone);
        if (!line || !phone)
            return { registered: false };
        const channel = line.code === client_1.WhatsappLineCode.ADMIN ? client_1.LeadChannel.WHATSAPP_ADMIN : client_1.LeadChannel.WHATSAPP_ASESOR;
        const conversation = await this.core.upsertConversation({
            channel,
            externalThreadId: `${input.instance}:${phone}`,
            lineCode: line.code,
        });
        const { message, created } = await this.core.addMessage({
            conversationId: conversation.id,
            externalId: `evo:${input.instance}:${input.messageId}`,
            direction: client_1.MessageDirection.OUT,
            senderType: input.senderType === 'BOT' ? client_1.MessageSender.BOT : client_1.MessageSender.AGENT,
            content: input.text ?? null,
            sentAt: input.sentAt ? new Date(input.sentAt) : new Date(),
        });
        if (input.senderType === 'AGENT' && !conversation.botPaused) {
            await this.prisma.conversation.update({
                where: { id: conversation.id },
                data: { botPaused: true },
            });
        }
        if (created && input.senderType === 'BOT') {
            await this.mirrorToChatwoot(line, conversation.id, null, phone, message.id, {
                content: input.text ?? null,
                fromMe: true,
                externalId: message.externalId,
                sentAt: message.sentAt,
            });
        }
        return { registered: created };
    }
    messageContent(data) {
        const text = (data.text ?? '').trim();
        if (text)
            return text;
        if (data.transcription)
            return data.transcription.trim();
        return data.mediaType ? `[${data.mediaType}]` : null;
    }
    async recordKeywordInteraction(data, phone, match, leadId, sentAt) {
        try {
            await this.prisma.socialComment.create({
                data: {
                    platform: client_1.SocialPlatform.WHATSAPP,
                    externalCommentId: `${data.instance}:${data.messageId}`,
                    externalPostId: data.quotedStanzaId ?? null,
                    socialPostId: match.socialPostId,
                    authorExternalId: phone,
                    authorName: data.pushName ?? null,
                    text: (data.text ?? '').slice(0, 2000),
                    matchedKeyword: match.keyword,
                    propertyId: match.propertyId,
                    status: 'RECEIVED',
                    leadId,
                    commentedAt: sentAt,
                },
            });
        }
        catch (error) {
            if (!(error instanceof client_1.Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) {
                throw error;
            }
        }
    }
    async mirrorToChatwoot(line, conversationId, displayName, phone, messageId, message) {
        if (!line.chatwootInboxId || !this.n8n.enabled)
            return;
        const result = await this.n8n.call('bre-36-espejo-evolution', {
            action: 'mirror',
            line: line.code,
            inboxId: line.chatwootInboxId,
            contact: { phone, name: displayName },
            message: {
                id: messageId,
                externalId: message.externalId,
                content: message.content,
                direction: message.fromMe ? 'outgoing' : 'incoming',
                sentAt: message.sentAt.toISOString(),
            },
        });
        const cwConversationId = Number(result.data?.chatwootConversationId);
        if (result.ok && Number.isInteger(cwConversationId) && cwConversationId > 0) {
            await this.prisma.conversation
                .update({
                where: { id: conversationId },
                data: { chatwootConversationId: cwConversationId },
            })
                .catch(() => undefined);
        }
        const cwContactId = Number(result.data?.chatwootContactId);
        if (result.ok && Number.isInteger(cwContactId) && cwContactId > 0) {
            await this.prisma.contactIdentity
                .update({
                where: { kind_externalId: { kind: client_1.IdentityKind.PHONE, externalId: phone } },
                data: { chatwootContactId: cwContactId },
            })
                .catch(() => undefined);
        }
    }
};
exports.EvolutionProcessor = EvolutionProcessor;
exports.EvolutionProcessor = EvolutionProcessor = EvolutionProcessor_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(8, (0, common_1.Optional)()),
    __param(8, (0, common_1.Inject)(redis_module_1.REDIS_CLIENT)),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        inbound_queue_service_1.InboundQueueService,
        whatsapp_lines_service_1.WhatsappLinesService,
        contact_guard_service_1.ContactGuardService,
        capture_core_service_1.CaptureCoreService,
        keyword_matcher_service_1.KeywordMatcherService,
        client_flow_service_1.ClientFlowService,
        n8n_client_service_1.N8nClientService, Function])
], EvolutionProcessor);
//# sourceMappingURL=evolution.processor.js.map