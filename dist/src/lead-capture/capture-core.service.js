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
var CaptureCoreService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.STAGE_LABEL = exports.CaptureCoreService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const notifications_service_1 = require("../notifications/notifications.service");
const phone_1 = require("./utils/phone");
const ref_code_1 = require("./utils/ref-code");
const CLOSED_STAGES = [client_1.LeadStage.GANADO, client_1.LeadStage.PERDIDO];
let CaptureCoreService = CaptureCoreService_1 = class CaptureCoreService {
    prisma;
    notifications;
    logger = new common_1.Logger(CaptureCoreService_1.name);
    constructor(prisma, notifications) {
        this.prisma = prisma;
        this.notifications = notifications;
    }
    async upsertIdentity(input) {
        const identity = await this.prisma.contactIdentity.upsert({
            where: { kind_externalId: { kind: input.kind, externalId: input.externalId } },
            create: {
                kind: input.kind,
                externalId: input.externalId,
                displayName: input.displayName ?? null,
                username: input.username ?? null,
            },
            update: {
                ...(input.displayName ? { displayName: input.displayName } : {}),
                ...(input.username ? { username: input.username } : {}),
            },
        });
        if (!identity.clientId && identity.kind === client_1.IdentityKind.PHONE) {
            return this.linkClientByPhone(identity);
        }
        return identity;
    }
    async linkClientByPhone(identity) {
        const tail = (0, phone_1.phoneTail)(identity.externalId);
        if (tail.length < 9)
            return identity;
        const client = await this.prisma.client.findFirst({
            where: { phone: { endsWith: tail } },
            select: { id: true },
            orderBy: { createdAt: 'asc' },
        });
        if (!client)
            return identity;
        return this.prisma.contactIdentity.update({
            where: { id: identity.id },
            data: { clientId: client.id },
        });
    }
    findOpenLead(identityId) {
        return this.prisma.lead.findFirst({
            where: { identityId, stage: { notIn: CLOSED_STAGES } },
            orderBy: { createdAt: 'desc' },
        });
    }
    async ensureLead(input) {
        const identityId = input.identity.id;
        const result = await this.prisma.$transaction(async (tx) => {
            await tx.$executeRaw `SELECT pg_advisory_xact_lock(hashtext(${`bre:lead:${identityId}`}))`;
            const existing = await tx.lead.findFirst({
                where: { identityId, stage: { notIn: CLOSED_STAGES } },
                orderBy: { createdAt: 'desc' },
            });
            if (existing)
                return { lead: existing, created: false };
            let refCode = (0, ref_code_1.generateRefCode)(input.source);
            for (let attempt = 0; attempt < 5; attempt += 1) {
                if (!(await tx.lead.findUnique({ where: { refCode }, select: { id: true } })))
                    break;
                refCode = (0, ref_code_1.generateRefCode)(input.source);
            }
            const lead = await tx.lead.create({
                data: {
                    identityId,
                    clientId: input.identity.clientId,
                    source: input.source,
                    stage: input.stage ?? client_1.LeadStage.NUEVO,
                    refCode,
                    assignedUserId: input.assignedUserId ?? null,
                    propertyId: input.propertyId ?? null,
                    socialPostId: input.socialPostId ?? null,
                    firstContactAt: input.firstContactAt ?? new Date(),
                    lastMessageAt: input.firstContactAt ?? new Date(),
                },
            });
            return { lead, created: true };
        }, { timeout: 10_000 });
        if (result.created)
            await this.addEvent(result.lead.id, 'lead_creado', { source: input.source }, 'sistema');
        return result;
    }
    async linkByRefCode(identity, refCode, channel) {
        if (!refCode)
            return null;
        const refLead = await this.prisma.lead.findUnique({ where: { refCode } });
        if (!refLead || refLead.identityId === identity.id)
            return null;
        const open = await this.findOpenLead(identity.id);
        if (!open) {
            const lead = await this.prisma.lead.update({
                where: { id: refLead.id },
                data: {
                    identityId: identity.id,
                    ...(identity.clientId && !refLead.clientId ? { clientId: identity.clientId } : {}),
                },
            });
            await this.addEvent(lead.id, 'enlace_ref', { ref: refCode, canal: channel }, 'sistema');
            return lead;
        }
        await this.prisma.lead.update({
            where: { id: open.id },
            data: {
                propertyId: open.propertyId ?? refLead.propertyId,
                socialPostId: open.socialPostId ?? refLead.socialPostId,
            },
        });
        await this.addEvent(open.id, 'enlace_ref', { ref: refCode, leadOrigen: refLead.id, canal: channel }, 'sistema');
        return null;
    }
    addEvent(leadId, type, detail, actor) {
        return this.prisma.leadEvent.create({
            data: {
                leadId,
                type,
                detail: detail ?? undefined,
                actor,
            },
        });
    }
    async upsertConversation(input) {
        return this.prisma.conversation.upsert({
            where: {
                channel_externalThreadId: {
                    channel: input.channel,
                    externalThreadId: input.externalThreadId,
                },
            },
            create: {
                channel: input.channel,
                externalThreadId: input.externalThreadId,
                lineCode: input.lineCode ?? null,
                leadId: input.leadId ?? null,
                chatwootConversationId: input.chatwootConversationId ?? null,
                chatwootInboxId: input.chatwootInboxId ?? null,
            },
            update: {
                ...(input.leadId ? { leadId: input.leadId } : {}),
                ...(input.chatwootConversationId
                    ? { chatwootConversationId: input.chatwootConversationId }
                    : {}),
                ...(input.chatwootInboxId ? { chatwootInboxId: input.chatwootInboxId } : {}),
            },
        });
    }
    async addMessage(input) {
        const existing = await this.prisma.message.findUnique({
            where: { externalId: input.externalId },
        });
        if (existing)
            return { message: existing, created: false };
        try {
            const message = await this.prisma.message.create({ data: input });
            await this.prisma.conversation.update({
                where: { id: input.conversationId },
                data: { lastMessageAt: input.sentAt },
            });
            return { message, created: true };
        }
        catch (error) {
            if (error instanceof client_1.Prisma.PrismaClientKnownRequestError &&
                error.code === 'P2002') {
                const message = await this.prisma.message.findUniqueOrThrow({
                    where: { externalId: input.externalId },
                });
                return { message, created: false };
            }
            throw error;
        }
    }
    async notifyOwnerOrAdmins(ownerUserId, title, message, lead, opts = {}) {
        const recipients = ownerUserId
            ? [ownerUserId]
            : (await this.prisma.user.findMany({
                where: { type: client_1.UserType.ADMIN, isActive: true },
                select: { id: true },
            })).map((u) => u.id);
        for (const userId of recipients) {
            try {
                await this.notifications.createForUser({
                    userId,
                    title,
                    message,
                    path: `/admin/leads/${lead.id}`,
                    actionType: client_1.NotificationActionType.NAVIGATE,
                    entityType: 'lead',
                    entityId: lead.id,
                    push: !!opts.push && !!ownerUserId,
                });
            }
            catch (error) {
                this.logger.warn(`No se pudo notificar a ${userId}: ${error instanceof Error ? error.message : error}`);
            }
        }
    }
    async notifyStageChange(lead, from, to, actorUserId, reason) {
        if (from === to)
            return;
        const recipients = (lead.assignedUserId
            ? [lead.assignedUserId]
            : (await this.prisma.user.findMany({ where: { type: client_1.UserType.ADMIN, isActive: true }, select: { id: true } })).map((u) => u.id)).filter((id) => id !== actorUserId);
        const who = [lead.firstName, lead.lastName].filter(Boolean).join(' ') || lead.refCode;
        for (const userId of recipients) {
            try {
                await this.notifications.createForUser({
                    userId,
                    title: `Lead ${who}: ${exports.STAGE_LABEL[to]}`,
                    message: `Pasó de ${exports.STAGE_LABEL[from]} a ${exports.STAGE_LABEL[to]}${reason ? ` (${reason})` : ''}.`,
                    path: `/admin/leads/${lead.id}`,
                    actionType: client_1.NotificationActionType.NAVIGATE,
                    entityType: 'lead',
                    entityId: lead.id,
                    push: true,
                });
            }
            catch (error) {
                this.logger.warn(`No se pudo notificar el cambio de etapa a ${userId}: ${error instanceof Error ? error.message : error}`);
            }
        }
    }
};
exports.CaptureCoreService = CaptureCoreService;
exports.CaptureCoreService = CaptureCoreService = CaptureCoreService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        notifications_service_1.NotificationsService])
], CaptureCoreService);
exports.STAGE_LABEL = {
    NUEVO: 'Nuevo',
    CONTACTADO: 'Contactado',
    INTERESADO: 'Interesado',
    CITA_AGENDADA: 'Cita agendada',
    VISITA_REALIZADA: 'Visita realizada',
    NEGOCIACION: 'Negociación',
    GANADO: 'Ganado',
    PERDIDO: 'Perdido',
};
//# sourceMappingURL=capture-core.service.js.map