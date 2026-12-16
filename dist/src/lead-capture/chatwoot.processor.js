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
var ChatwootProcessor_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ChatwootProcessor = void 0;
exports.chatwootBotPaused = chatwootBotPaused;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const n8n_client_service_1 = require("../integrations/n8n/n8n-client.service");
const inbound_queue_service_1 = require("../internal/inbound-queue.service");
const alert_replies_service_1 = require("./alert-replies.service");
const capture_core_service_1 = require("./capture-core.service");
const client_flow_service_1 = require("./client-flow.service");
const contact_guard_service_1 = require("./contact-guard.service");
const keyword_matcher_service_1 = require("./keyword-matcher.service");
const outreach_replies_service_1 = require("./outreach-replies.service");
const whatsapp_lines_service_1 = require("./whatsapp-lines.service");
const phone_1 = require("./utils/phone");
const ref_code_1 = require("./utils/ref-code");
const STATUS = {
    open: client_1.ConversationStatus.OPEN,
    pending: client_1.ConversationStatus.PENDING,
    resolved: client_1.ConversationStatus.RESOLVED,
    snoozed: client_1.ConversationStatus.SNOOZED,
};
const HUMAN_LABEL = 'humano';
function chatwootBotPaused(input) {
    if (input.labelPresent && !input.labelSeen)
        return true;
    if (input.status === 'pending' || input.status === 'resolved')
        return false;
    return input.current && (input.humanReplied || input.labelPresent);
}
let ChatwootProcessor = ChatwootProcessor_1 = class ChatwootProcessor {
    prisma;
    queue;
    lines;
    guard;
    core;
    matcher;
    clientFlow;
    n8n;
    alertReplies;
    outreachReplies;
    logger = new common_1.Logger(ChatwootProcessor_1.name);
    constructor(prisma, queue, lines, guard, core, matcher, clientFlow, n8n, alertReplies, outreachReplies) {
        this.prisma = prisma;
        this.queue = queue;
        this.lines = lines;
        this.guard = guard;
        this.core = core;
        this.matcher = matcher;
        this.clientFlow = clientFlow;
        this.n8n = n8n;
        this.alertReplies = alertReplies;
        this.outreachReplies = outreachReplies;
    }
    onModuleInit() {
        this.queue.register(client_1.IntegrationSource.CHATWOOT, (event) => this.handle(event));
    }
    async handle(event) {
        const data = event.payload;
        if (!data?.conversation?.id || !data.conversation.inboxId)
            return 'IGNORED';
        const line = await this.lines.byChatwootInbox(data.conversation.inboxId);
        if (line && line.provider === 'EVOLUTION')
            return this.handleMirrorInbox(line, data);
        const channel = this.channelOf(data.conversation.channelType, line);
        if (!channel) {
            if (data.event === 'message_created') {
                this.logger.warn(`Chatwoot: mensaje ${data.message?.id ?? '?'} de la bandeja ${data.conversation.inboxId} ignorado: ninguna línea de WhatsApp tiene ese ID de bandeja (Configuración → Líneas de WhatsApp).`);
            }
            return 'IGNORED';
        }
        if (data.event === 'message_created')
            return this.handleMessage(channel, line, data);
        return this.handleConversationChange(data);
    }
    channelOf(channelType, line) {
        if (line?.code === client_1.WhatsappLineCode.EMPRESA)
            return client_1.LeadChannel.WHATSAPP_CLOUD;
        switch (channelType) {
            case 'Channel::Whatsapp':
                return client_1.LeadChannel.WHATSAPP_CLOUD;
            case 'Channel::FacebookPage':
                return client_1.LeadChannel.MESSENGER;
            case 'Channel::Instagram':
                return client_1.LeadChannel.INSTAGRAM;
            case 'Channel::WebWidget':
                return client_1.LeadChannel.WEB_CHAT;
            default:
                return null;
        }
    }
    identityFor(channel, data) {
        const c = data.contact;
        if (!c)
            return null;
        if (channel === client_1.LeadChannel.WHATSAPP_CLOUD) {
            const phone = (0, phone_1.toE164)(c.phone) ?? (0, phone_1.toE164)(c.sourceId ? `+${c.sourceId}` : null);
            return phone ? { kind: client_1.IdentityKind.PHONE, externalId: phone } : null;
        }
        if (channel === client_1.LeadChannel.WEB_CHAT) {
            const visitor = c.sourceId || (c.id ? `cw-contact:${c.id}` : null);
            return visitor ? { kind: client_1.IdentityKind.WEB_VISITOR, externalId: String(visitor) } : null;
        }
        const id = c.sourceId || c.identifier;
        if (!id)
            return null;
        return {
            kind: channel === client_1.LeadChannel.INSTAGRAM ? client_1.IdentityKind.INSTAGRAM_IGSID : client_1.IdentityKind.MESSENGER_PSID,
            externalId: String(id),
        };
    }
    webContactData(channel, lead, data) {
        if (channel !== client_1.LeadChannel.WEB_CHAT)
            return {};
        const out = {};
        const phone = (0, phone_1.toE164)(data.contact?.phone ?? null);
        const email = String(data.contact?.email ?? '').trim().toLowerCase();
        if (!lead.phone && phone)
            out.phone = phone;
        if (!lead.email && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email))
            out.email = email;
        return out;
    }
    async handleMessage(channel, line, data) {
        const msg = data.message;
        if (!msg || msg.private || msg.messageType === 'activity')
            return 'IGNORED';
        const identityRef = this.identityFor(channel, data);
        if (!identityRef) {
            this.logger.warn(`Chatwoot: mensaje ${msg.id ?? '?'} de ${this.channelLabel(channel)} ignorado: el contacto ${data.contact?.id ?? '?'} no trae ` +
                (channel === client_1.LeadChannel.WHATSAPP_CLOUD ? 'teléfono' : 'sourceId (PSID/IGSID): revisa el nodo "Releer contacto" de BRE-30'));
            return 'IGNORED';
        }
        const incoming = msg.messageType === 'incoming';
        if (incoming && identityRef.kind === client_1.IdentityKind.PHONE && (await this.guard.isBlacklisted(identityRef.externalId))) {
            return 'IGNORED';
        }
        const identity = await this.core.upsertIdentity({
            ...identityRef,
            displayName: incoming ? data.contact?.name ?? null : null,
        });
        if (data.contact?.id && identity.chatwootContactId !== data.contact.id) {
            await this.prisma.contactIdentity.update({ where: { id: identity.id }, data: { chatwootContactId: data.contact.id } });
        }
        let conversation = await this.core.upsertConversation({
            channel,
            externalThreadId: `cw:${data.conversation.id}`,
            lineCode: line?.code ?? null,
            chatwootConversationId: data.conversation.id,
            chatwootInboxId: data.conversation.inboxId,
        });
        const sentAt = this.toDate(msg.createdAt);
        const senderType = incoming
            ? client_1.MessageSender.CONTACT
            : msg.senderType === 'agent_bot'
                ? client_1.MessageSender.BOT
                : client_1.MessageSender.AGENT;
        const content = (msg.content ?? '').trim() || msg.transcription?.trim() || this.attachmentLabel(msg) || null;
        const { created } = await this.core.addMessage({
            conversationId: conversation.id,
            externalId: `cw:${msg.id}`,
            direction: incoming ? client_1.MessageDirection.IN : client_1.MessageDirection.OUT,
            senderType,
            content,
            attachments: msg.attachments?.length
                ? msg.attachments.map((a) => ({ type: a.fileType ?? 'file', url: a.dataUrl ?? null, transcription: msg.transcription ?? null }))
                : undefined,
            sentAt,
        });
        if (!created)
            return 'IGNORED';
        let lead;
        let leadCreated = false;
        const linked = incoming ? await this.core.linkByRefCode(identity, (0, ref_code_1.findRefCode)(content), channel) : null;
        if (linked) {
            lead = linked;
        }
        else {
            const ensured = await this.core.ensureLead({
                identity,
                source: channel,
                stage: incoming ? client_1.LeadStage.NUEVO : client_1.LeadStage.CONTACTADO,
                assignedUserId: line?.ownerUserId ?? null,
                firstContactAt: sentAt,
            });
            lead = ensured.lead;
            leadCreated = ensured.created;
        }
        const leadUpdate = {
            lastMessageAt: sentAt,
            chatwootConversationId: data.conversation.id,
            ...(incoming ? this.webContactData(channel, lead, data) : {}),
        };
        if (!incoming && senderType === client_1.MessageSender.AGENT && !lead.firstResponseAt)
            leadUpdate.firstResponseAt = sentAt;
        if (!incoming && senderType === client_1.MessageSender.BOT && !lead.firstResponseAt)
            leadUpdate.firstResponseAt = sentAt;
        if (incoming && !lead.propertyId && content) {
            const match = await this.matcher.matchWhatsApp({
                lineCode: line?.code ?? client_1.WhatsappLineCode.EMPRESA,
                text: content,
                referralSourceId: msg.referralSourceId,
            });
            if (match.propertyId) {
                leadUpdate.property = { connect: { id: match.propertyId } };
                if (match.socialPostId)
                    leadUpdate.socialPost = { connect: { id: match.socialPostId } };
                await this.core.addEvent(lead.id, 'palabra_clave', match, 'sistema');
            }
        }
        lead = await this.prisma.lead.update({ where: { id: lead.id }, data: leadUpdate });
        if (incoming && channel === client_1.LeadChannel.WHATSAPP_CLOUD && identityRef.kind === client_1.IdentityKind.PHONE) {
            const reply = await this.alertReplies.onIncoming({
                phone: identityRef.externalId,
                content,
                lead,
                leadCreated,
                messageId: `cw:${msg.id}`,
            });
            const outreach = reply
                ? null
                : await this.outreachReplies.onIncoming({ phone: identityRef.externalId, content, lead, messageId: `cw:${msg.id}` });
            if (reply || outreach)
                lead = await this.prisma.lead.findUniqueOrThrow({ where: { id: lead.id } });
        }
        conversation = await this.prisma.conversation.update({
            where: { id: conversation.id },
            data: {
                leadId: lead.id,
                status: STATUS[data.conversation.status] ?? conversation.status,
                assigneeName: data.conversation.assigneeName ?? conversation.assigneeName,
                ...(senderType === client_1.MessageSender.AGENT ? { botPaused: true } : {}),
                ...(incoming ? { botPaused: await this.isPausedByState(data, conversation) } : {}),
                humanLabel: (data.conversation.labels ?? []).includes(HUMAN_LABEL),
            },
        });
        if (leadCreated && incoming) {
            const who = identity.displayName || identity.externalId;
            await this.core.notifyOwnerOrAdmins(line?.ownerUserId, `Nuevo lead – ${this.channelLabel(channel)}`, `${who}: "${(content ?? '').slice(0, 120)}"`, lead, { push: true });
        }
        if (incoming)
            await this.clientFlow.onIncoming({ line, conversation, lead });
    }
    async isPausedByState(data, conversation) {
        const labelPresent = (data.conversation.labels ?? []).includes(HUMAN_LABEL);
        const status = data.conversation.status;
        const current = conversation.botPaused;
        const needsCheck = current && !labelPresent && status !== 'pending' && status !== 'resolved';
        const humanReplied = needsCheck
            ? (await this.prisma.message.count({ where: { conversationId: conversation.id, senderType: client_1.MessageSender.AGENT } })) > 0
            : false;
        return chatwootBotPaused({ labelPresent, labelSeen: conversation.humanLabel, status, current, humanReplied });
    }
    async handleConversationChange(data) {
        const conversation = await this.prisma.conversation.findUnique({
            where: { chatwootConversationId: data.conversation.id },
        });
        if (!conversation)
            return 'IGNORED';
        const paused = await this.isPausedByState(data, conversation);
        await this.prisma.conversation.update({
            where: { id: conversation.id },
            data: {
                status: STATUS[data.conversation.status] ?? conversation.status,
                assigneeName: data.conversation.assigneeName ?? conversation.assigneeName,
                botPaused: paused,
                humanLabel: (data.conversation.labels ?? []).includes(HUMAN_LABEL),
            },
        });
        if (conversation.botPaused && !paused && conversation.leadId) {
            await this.prisma.lead.update({ where: { id: conversation.leadId }, data: { botPaused: false } });
            await this.core.addEvent(conversation.leadId, 'bot_reactivado', { chatwoot: data.conversation.id }, 'sistema');
        }
    }
    async handleMirrorInbox(line, data) {
        const conversation = await this.prisma.conversation.findUnique({
            where: { chatwootConversationId: data.conversation.id },
            include: { lead: { include: { identity: true } } },
        });
        if (data.event !== 'message_created') {
            if (conversation && (data.conversation.labels ?? []).includes(HUMAN_LABEL) && !conversation.botPaused) {
                await this.prisma.conversation.update({ where: { id: conversation.id }, data: { botPaused: true } });
            }
            return 'IGNORED';
        }
        const msg = data.message;
        const isHumanReply = msg &&
            msg.messageType === 'outgoing' &&
            !msg.private &&
            msg.senderType === 'user' &&
            !(msg.externalId ?? '').startsWith('evo:');
        if (!isHumanReply || !msg?.content?.trim()) {
            if (msg?.messageType === 'outgoing' && !(msg.externalId ?? '').startsWith('evo:')) {
                const why = msg.private
                    ? 'es una nota privada (usa "Responder", no "Nota privada")'
                    : msg.senderType !== 'user'
                        ? `el remitente es "${msg.senderType ?? 'desconocido'}" y se espera "user" (un agente humano)`
                        : 'no tiene texto';
                this.logger.warn(`Chatwoot: respuesta ${msg.id} no enviada por WhatsApp: ${why}.`);
            }
            return 'IGNORED';
        }
        const phone = (conversation?.lead?.identity.kind === client_1.IdentityKind.PHONE ? conversation.lead.identity.externalId : null) ??
            (0, phone_1.toE164)(data.contact?.phone);
        if (!phone || !line.evolutionInstance) {
            this.logger.warn(`Chatwoot: respuesta ${msg.id} no enviada: ${!phone ? 'no se encontró el teléfono del contacto' : `la línea ${line.code} no tiene instancia de Evolution`}.`);
            return 'IGNORED';
        }
        const result = await this.n8n.call('bre-36-espejo-evolution', {
            action: 'send',
            instance: line.evolutionInstance,
            phone,
            text: msg.content.trim(),
            chatwootMessageId: msg.id,
            senderType: 'AGENT',
        });
        if (!result.ok)
            throw new Error(`No se pudo enviar por Evolution: ${result.error ?? result.status}`);
        this.logger.log(`Chatwoot: respuesta ${msg.id} enviada por WhatsApp (${line.evolutionInstance}) a ${phone.slice(0, 6)}***`);
        if (conversation && !conversation.botPaused) {
            await this.prisma.conversation.update({ where: { id: conversation.id }, data: { botPaused: true } });
        }
    }
    toDate(value) {
        if (typeof value === 'number')
            return new Date(value * 1000);
        const d = value ? new Date(value) : new Date();
        return Number.isNaN(d.getTime()) ? new Date() : d;
    }
    attachmentLabel(msg) {
        const type = msg.attachments?.[0]?.fileType;
        return type ? `[${type}]` : null;
    }
    channelLabel(channel) {
        return channel === client_1.LeadChannel.MESSENGER
            ? 'Messenger'
            : channel === client_1.LeadChannel.INSTAGRAM
                ? 'Instagram'
                : channel === client_1.LeadChannel.WEB_CHAT
                    ? 'Chat de la web'
                    : 'WhatsApp Empresa';
    }
};
exports.ChatwootProcessor = ChatwootProcessor;
exports.ChatwootProcessor = ChatwootProcessor = ChatwootProcessor_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        inbound_queue_service_1.InboundQueueService,
        whatsapp_lines_service_1.WhatsappLinesService,
        contact_guard_service_1.ContactGuardService,
        capture_core_service_1.CaptureCoreService,
        keyword_matcher_service_1.KeywordMatcherService,
        client_flow_service_1.ClientFlowService,
        n8n_client_service_1.N8nClientService,
        alert_replies_service_1.AlertRepliesService,
        outreach_replies_service_1.OutreachRepliesService])
], ChatwootProcessor);
//# sourceMappingURL=chatwoot.processor.js.map