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
var LeadsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.LeadsService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const clients_service_1 = require("../clients/clients.service");
const notifications_service_1 = require("../notifications/notifications.service");
const capture_core_service_1 = require("../lead-capture/capture-core.service");
const client_profile_1 = require("../agent/client-profile");
const OPEN_STAGES = [
    client_1.LeadStage.NUEVO,
    client_1.LeadStage.CONTACTADO,
    client_1.LeadStage.INTERESADO,
    client_1.LeadStage.CITA_AGENDADA,
    client_1.LeadStage.VISITA_REALIZADA,
    client_1.LeadStage.NEGOCIACION,
];
const UNATTENDED_MS = 2 * 3600_000;
const LIST_INCLUDE = {
    identity: {
        select: { kind: true, externalId: true, displayName: true, username: true },
    },
    client: {
        select: { id: true, firstName: true, lastName: true, phone: true },
    },
    property: { select: { id: true, code: true } },
    assignedUser: { select: { id: true, firstName: true, lastName: true } },
    socialPost: { select: { id: true, platform: true, permalink: true } },
};
let LeadsService = LeadsService_1 = class LeadsService {
    prisma;
    clients;
    notifications;
    core;
    logger = new common_1.Logger(LeadsService_1.name);
    constructor(prisma, clients, notifications, core) {
        this.prisma = prisma;
        this.clients = clients;
        this.notifications = notifications;
        this.core = core;
    }
    where(q) {
        const text = q.q?.trim();
        const digits = text?.replace(/\D/g, '');
        return {
            ...(q.stage ? { stage: q.stage } : {}),
            ...(q.source ? { source: q.source } : {}),
            ...(q.propertyId ? { propertyId: q.propertyId } : {}),
            ...(q.assignedUserId === 'none'
                ? { assignedUserId: null }
                : q.assignedUserId
                    ? { assignedUserId: q.assignedUserId }
                    : {}),
            ...(q.from || q.to
                ? {
                    firstContactAt: {
                        ...(q.from ? { gte: new Date(q.from) } : {}),
                        ...(q.to ? { lte: new Date(q.to) } : {}),
                    },
                }
                : {}),
            ...(q.unattended === 'true'
                ? {
                    stage: { in: OPEN_STAGES },
                    firstResponseAt: null,
                    firstContactAt: { lte: new Date(Date.now() - UNATTENDED_MS) },
                }
                : {}),
            ...(text
                ? {
                    OR: [
                        { refCode: { contains: text, mode: 'insensitive' } },
                        { firstName: { contains: text, mode: 'insensitive' } },
                        { lastName: { contains: text, mode: 'insensitive' } },
                        { email: { contains: text, mode: 'insensitive' } },
                        {
                            identity: {
                                displayName: { contains: text, mode: 'insensitive' },
                            },
                        },
                        ...(digits && digits.length >= 4
                            ? [{ identity: { externalId: { contains: digits } } }]
                            : []),
                        { property: { code: { contains: text, mode: 'insensitive' } } },
                    ],
                }
                : {}),
        };
    }
    async list(q) {
        const page = q.page ?? 1;
        const pageSize = q.pageSize ?? 50;
        const where = this.where(q);
        const [total, rows] = await Promise.all([
            this.prisma.lead.count({ where }),
            this.prisma.lead.findMany({
                where,
                include: LIST_INCLUDE,
                orderBy: [
                    { lastMessageAt: { sort: 'desc', nulls: 'last' } },
                    { createdAt: 'desc' },
                ],
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
        ]);
        const last = rows.length
            ? await this.prisma.message.findMany({
                where: { conversation: { leadId: { in: rows.map((r) => r.id) } } },
                orderBy: { sentAt: 'desc' },
                distinct: ['conversationId'],
                select: {
                    content: true,
                    direction: true,
                    sentAt: true,
                    conversation: { select: { leadId: true } },
                },
            })
            : [];
        const now = Date.now();
        return {
            total,
            page,
            pageSize,
            items: rows.map((r) => {
                const msg = last
                    .filter((m) => m.conversation.leadId === r.id)
                    .sort((a, b) => +b.sentAt - +a.sentAt)[0];
                return {
                    ...r,
                    displayName: this.displayName(r),
                    lastMessage: msg
                        ? {
                            content: msg.content?.slice(0, 140) ?? null,
                            direction: msg.direction,
                            sentAt: msg.sentAt,
                        }
                        : null,
                    unattended: OPEN_STAGES.includes(r.stage) &&
                        !r.firstResponseAt &&
                        now - +r.firstContactAt > UNATTENDED_MS,
                };
            }),
        };
    }
    async detail(id) {
        const lead = await this.prisma.lead.findUnique({
            where: { id },
            include: {
                ...LIST_INCLUDE,
                client: true,
                property: {
                    select: {
                        id: true,
                        code: true,
                        address: true,
                        propertyType: true,
                        referenceSector: true,
                        price: true,
                        city: { select: { name: true } },
                    },
                },
                events: { orderBy: { createdAt: 'desc' }, take: 200 },
                conversations: {
                    orderBy: { lastMessageAt: { sort: 'desc', nulls: 'last' } },
                    select: {
                        id: true,
                        channel: true,
                        lineCode: true,
                        chatwootConversationId: true,
                        status: true,
                        botPaused: true,
                        assigneeName: true,
                        lastMessageAt: true,
                        _count: { select: { messages: true } },
                    },
                },
                appointments: {
                    orderBy: { startsAt: 'desc' },
                    include: { property: { select: { code: true } } },
                },
                comments: {
                    orderBy: { commentedAt: 'desc' },
                    take: 20,
                    select: {
                        id: true,
                        platform: true,
                        text: true,
                        status: true,
                        matchedKeyword: true,
                        commentedAt: true,
                        error: true,
                    },
                },
                alerts: {
                    orderBy: { createdAt: 'desc' },
                    take: 20,
                    include: { property: { select: { code: true } } },
                },
            },
        });
        if (!lead)
            throw new common_1.NotFoundException('Lead no encontrado');
        const otherIdentities = lead.clientId
            ? await this.prisma.contactIdentity.findMany({
                where: { clientId: lead.clientId, id: { not: lead.identityId } },
            })
            : [];
        const settings = await this.prisma.leadCaptureSettings.findFirst({
            select: { chatwootBaseUrl: true, chatwootAccountId: true },
        });
        const chatwootBase = settings?.chatwootBaseUrl && settings.chatwootAccountId
            ? `${settings.chatwootBaseUrl.replace(/\/+$/, '')}/app/accounts/${settings.chatwootAccountId}/conversations/`
            : null;
        return {
            ...lead,
            displayName: this.displayName(lead),
            profileText: lead.profile
                ? (0, client_profile_1.renderProfile)(lead.profile)
                : null,
            otherIdentities,
            conversations: lead.conversations.map((c) => ({
                ...c,
                chatwootUrl: chatwootBase && c.chatwootConversationId
                    ? `${chatwootBase}${c.chatwootConversationId}`
                    : null,
            })),
        };
    }
    async messages(leadId, conversationId) {
        const lead = await this.prisma.lead.findUnique({
            where: { id: leadId },
            select: { id: true },
        });
        if (!lead)
            throw new common_1.NotFoundException('Lead no encontrado');
        return this.prisma.message.findMany({
            where: {
                conversation: {
                    leadId,
                    ...(conversationId ? { id: conversationId } : {}),
                },
            },
            orderBy: { sentAt: 'asc' },
            take: 1000,
            select: {
                id: true,
                conversationId: true,
                direction: true,
                senderType: true,
                content: true,
                attachments: true,
                sentAt: true,
            },
        });
    }
    propertyOptions(q) {
        const term = q.trim().slice(0, 60);
        const contains = { contains: term, mode: 'insensitive' };
        return this.prisma.property.findMany({
            where: {
                deletedAt: null,
                ...(term
                    ? {
                        OR: [
                            { code: contains },
                            { address: contains },
                            { referenceSector: contains },
                            { city: { name: contains } },
                        ],
                    }
                    : {}),
            },
            select: {
                id: true,
                code: true,
                address: true,
                propertyType: true,
                referenceSector: true,
                price: true,
                isPublic: true,
                status: true,
                city: { select: { name: true } },
            },
            orderBy: [{ isPublic: 'desc' }, { createdAt: 'desc' }],
            take: 10,
        });
    }
    async update(id, dto, userId) {
        const lead = await this.prisma.lead.findUnique({ where: { id } });
        if (!lead)
            throw new common_1.NotFoundException('Lead no encontrado');
        const actor = `usuario:${userId}`;
        const data = {};
        if (dto.stage && dto.stage !== lead.stage) {
            data.stage = dto.stage;
            if (dto.stage === client_1.LeadStage.PERDIDO)
                data.lostReason = dto.lostReason ?? lead.lostReason;
            await this.core.addEvent(id, 'etapa', { de: lead.stage, a: dto.stage, motivo: dto.lostReason ?? null }, actor);
        }
        if (dto.assignedUserId !== undefined &&
            dto.assignedUserId !== lead.assignedUserId) {
            if (dto.assignedUserId) {
                const user = await this.prisma.user.findFirst({
                    where: { id: dto.assignedUserId, isActive: true },
                    select: { id: true },
                });
                if (!user)
                    throw new common_1.BadRequestException('El asesor no existe o está inactivo');
            }
            data.assignedUser = dto.assignedUserId
                ? { connect: { id: dto.assignedUserId } }
                : { disconnect: true };
            await this.core.addEvent(id, 'asignacion', { de: lead.assignedUserId, a: dto.assignedUserId }, actor);
            if (dto.assignedUserId && dto.assignedUserId !== userId) {
                await this.notifications.createForUser({
                    userId: dto.assignedUserId,
                    title: 'Te asignaron un lead',
                    message: `Lead ${lead.refCode}${lead.firstName ? ` – ${lead.firstName}` : ''}`,
                    path: `/admin/leads/${id}`,
                    actionType: client_1.NotificationActionType.NAVIGATE,
                    entityType: 'lead',
                    entityId: id,
                    push: true,
                });
            }
        }
        if (dto.propertyId !== undefined && dto.propertyId !== lead.propertyId) {
            const property = dto.propertyId
                ? await this.prisma.property.findFirst({
                    where: { id: dto.propertyId, deletedAt: null },
                    select: { code: true },
                })
                : null;
            if (dto.propertyId && !property)
                throw new common_1.BadRequestException('La propiedad no existe');
            data.property = dto.propertyId
                ? { connect: { id: dto.propertyId } }
                : { disconnect: true };
            await this.core.addEvent(id, 'propiedad', { a: dto.propertyId, codigo: property?.code ?? null }, actor);
        }
        if (dto.botPaused !== undefined) {
            if (dto.botPaused !== lead.botPaused)
                data.botPaused = dto.botPaused;
            if (!dto.botPaused) {
                await this.prisma.conversation.updateMany({
                    where: { leadId: id },
                    data: { botPaused: false },
                });
                await this.core.addEvent(id, 'bot_reactivado', null, actor);
            }
            else if (dto.botPaused !== lead.botPaused) {
                await this.core.addEvent(id, 'bot_pausado', null, actor);
            }
        }
        if (dto.lostReason !== undefined && !data.lostReason)
            data.lostReason = dto.lostReason;
        if (dto.firstName !== undefined)
            data.firstName = dto.firstName || null;
        if (dto.lastName !== undefined)
            data.lastName = dto.lastName || null;
        if (dto.email !== undefined)
            data.email = dto.email || null;
        const updated = await this.prisma.lead.update({
            where: { id },
            data,
            include: LIST_INCLUDE,
        });
        if (dto.stage && dto.stage !== lead.stage) {
            await this.core.notifyStageChange({
                ...lead,
                assignedUserId: dto.assignedUserId !== undefined
                    ? dto.assignedUserId
                    : lead.assignedUserId,
            }, lead.stage, dto.stage, userId, dto.stage === client_1.LeadStage.PERDIDO ? (dto.lostReason ?? null) : null);
        }
        return updated;
    }
    async convert(id, dto, userId) {
        const lead = await this.prisma.lead.findUnique({
            where: { id },
            include: { identity: true },
        });
        if (!lead)
            throw new common_1.NotFoundException('Lead no encontrado');
        if (lead.clientId)
            throw new common_1.BadRequestException('Este lead ya está vinculado a un cliente');
        const tail = dto.phone.replace(/\D/g, '').slice(-9);
        const existing = tail.length >= 9
            ? await this.prisma.client.findFirst({
                where: { phone: { endsWith: tail } },
                select: { id: true },
            })
            : null;
        let clientId;
        if (existing) {
            clientId = existing.id;
            if (lead.profile) {
                const current = await this.prisma.client.findUnique({
                    where: { id: clientId },
                    select: { interestDescription: true },
                });
                await this.prisma.client.update({
                    where: { id: clientId },
                    data: {
                        interestDescription: (0, client_profile_1.upsertAssistantBlock)(current?.interestDescription, lead.profile),
                    },
                });
            }
        }
        else {
            const created = await this.clients.create({
                firstName: dto.firstName,
                lastName: dto.lastName,
                phone: dto.phone,
                ...(dto.email ? { email: dto.email } : {}),
                userId: lead.assignedUserId ?? userId,
                interestDescription: lead.profile
                    ? (0, client_profile_1.upsertAssistantBlock)(null, lead.profile)
                    : undefined,
                contactPreferences: lead.contactPreferences ?? undefined,
            });
            clientId = created.id;
        }
        await this.prisma.lead.update({
            where: { id },
            data: {
                client: { connect: { id: clientId } },
                firstName: lead.firstName ?? dto.firstName,
                lastName: lead.lastName ?? dto.lastName,
                email: lead.email ?? dto.email ?? null,
            },
        });
        if (lead.identity.kind === client_1.IdentityKind.PHONE || !lead.identity.clientId) {
            await this.prisma.contactIdentity.update({
                where: { id: lead.identityId },
                data: { clientId },
            });
        }
        await this.core.addEvent(id, 'cliente_creado', { clientId, existente: !!existing }, `usuario:${userId}`);
        return { clientId, existing: !!existing };
    }
    async remove(id, userId) {
        const lead = await this.prisma.lead.findUnique({
            where: { id },
            select: { id: true, refCode: true },
        });
        if (!lead)
            throw new common_1.NotFoundException('Lead no encontrado');
        await this.prisma.$transaction([
            this.prisma.notification.deleteMany({
                where: { entityType: 'lead', entityId: id },
            }),
            this.prisma.lead.delete({ where: { id } }),
        ]);
        this.logger.log(`Lead ${lead.refCode} eliminado por usuario:${userId}`);
        return { deleted: true, id };
    }
    async exportCsv(q) {
        const rows = await this.prisma.lead.findMany({
            where: this.where(q),
            include: LIST_INCLUDE,
            orderBy: { firstContactAt: 'desc' },
            take: 10_000,
        });
        const esc = (v) => {
            const s = v === null || v === undefined ? '' : String(v);
            return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        };
        const header = [
            'Ref',
            'Nombre',
            'Contacto',
            'Canal',
            'Etapa',
            'Propiedad',
            'Asesor',
            'Primer contacto',
            'Último mensaje',
            'Primera respuesta',
            'Correo',
            'Cliente',
        ];
        const lines = rows.map((r) => [
            r.refCode,
            this.displayName(r),
            r.identity.kind === client_1.IdentityKind.PHONE
                ? r.identity.externalId
                : r.client?.phone ||
                    r.phone ||
                    (r.identity.username ?? r.identity.externalId),
            r.source,
            r.stage,
            r.property?.code ?? '',
            r.assignedUser
                ? `${r.assignedUser.firstName} ${r.assignedUser.lastName}`
                : '',
            r.firstContactAt.toISOString(),
            r.lastMessageAt?.toISOString() ?? '',
            r.firstResponseAt?.toISOString() ?? '',
            r.email ?? '',
            r.client ? `${r.client.firstName} ${r.client.lastName}`.trim() : '',
        ]
            .map(esc)
            .join(','));
        return '﻿' + [header.join(','), ...lines].join('\n');
    }
    displayName(r) {
        const own = [r.firstName, r.lastName].filter(Boolean).join(' ');
        const fromClient = r.client
            ? `${r.client.firstName} ${r.client.lastName}`.trim()
            : '';
        return (own ||
            fromClient ||
            r.identity.displayName ||
            (r.identity.username ? `@${r.identity.username}` : r.identity.externalId));
    }
};
exports.LeadsService = LeadsService;
exports.LeadsService = LeadsService = LeadsService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        clients_service_1.ClientsService,
        notifications_service_1.NotificationsService,
        capture_core_service_1.CaptureCoreService])
], LeadsService);
//# sourceMappingURL=leads.service.js.map