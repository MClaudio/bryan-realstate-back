import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ClientsService } from '../clients/clients.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CaptureCoreService } from '../lead-capture/capture-core.service';
import { ConvertLeadDto, ListLeadsQuery, UpdateLeadDto } from './dto/leads.dto';
export declare class LeadsService {
    private readonly prisma;
    private readonly clients;
    private readonly notifications;
    private readonly core;
    constructor(prisma: PrismaService, clients: ClientsService, notifications: NotificationsService, core: CaptureCoreService);
    private where;
    list(q: ListLeadsQuery): Promise<{
        total: number;
        page: number;
        pageSize: number;
        items: {
            displayName: string;
            lastMessage: {
                content: string | null;
                direction: import("@prisma/client").$Enums.MessageDirection;
                sentAt: Date;
            } | null;
            unattended: boolean;
            client: {
                firstName: string;
                lastName: string;
                phone: string;
                id: string;
            } | null;
            property: {
                id: string;
                code: string;
            } | null;
            socialPost: {
                id: string;
                platform: import("@prisma/client").$Enums.SocialPlatform;
                permalink: string | null;
            } | null;
            identity: {
                username: string | null;
                displayName: string | null;
                kind: import("@prisma/client").$Enums.IdentityKind;
                externalId: string;
            };
            assignedUser: {
                firstName: string;
                lastName: string;
                id: string;
            } | null;
            profile: Prisma.JsonValue | null;
            firstName: string | null;
            lastName: string | null;
            email: string | null;
            id: string;
            createdAt: Date;
            updatedAt: Date;
            clientId: string | null;
            contactPreferences: Prisma.JsonValue | null;
            summary: string | null;
            propertyId: string | null;
            source: import("@prisma/client").$Enums.LeadChannel;
            stage: import("@prisma/client").$Enums.LeadStage;
            identityId: string;
            socialPostId: string | null;
            refCode: string;
            assignedUserId: string | null;
            chatwootConversationId: number | null;
            firstContactAt: Date;
            lastMessageAt: Date | null;
            firstResponseAt: Date | null;
            botPaused: boolean;
            lostReason: string | null;
            profileHash: string | null;
            followupSentAt: Date | null;
            followupsStopped: boolean;
        }[];
    }>;
    detail(id: string): Promise<{
        displayName: string;
        profileText: string | null;
        otherIdentities: {
            username: string | null;
            id: string;
            createdAt: Date;
            updatedAt: Date;
            displayName: string | null;
            clientId: string | null;
            kind: import("@prisma/client").$Enums.IdentityKind;
            externalId: string;
            chatwootContactId: number | null;
        }[];
        conversations: {
            chatwootUrl: string | null;
            id: string;
            _count: {
                messages: number;
            };
            status: import("@prisma/client").$Enums.ConversationStatus;
            chatwootConversationId: number | null;
            lastMessageAt: Date | null;
            botPaused: boolean;
            channel: import("@prisma/client").$Enums.LeadChannel;
            lineCode: import("@prisma/client").$Enums.WhatsappLineCode | null;
            assigneeName: string | null;
        }[];
        comments: {
            error: string | null;
            id: string;
            text: string;
            status: import("@prisma/client").$Enums.CommentStatus;
            platform: import("@prisma/client").$Enums.SocialPlatform;
            matchedKeyword: string | null;
            commentedAt: Date;
        }[];
        client: {
            firstName: string;
            lastName: string;
            email: string | null;
            password: string | null;
            phone: string;
            address: string | null;
            ruc: string | null;
            id: string;
            createdAt: Date;
            updatedAt: Date;
            birthDate: Date | null;
            userId: string | null;
            lastLogin: boolean;
            notes: string | null;
            interestDescription: string | null;
            alertsPreference: import("@prisma/client").$Enums.AlertsPreference;
            googleContactId: string | null;
            googleSyncedAt: Date | null;
            interestUpdatedAt: Date | null;
            contactPreferences: Prisma.JsonValue | null;
            alertsPreferenceAt: Date | null;
            alertsPreferenceSource: string | null;
            alertsPreferenceEvidence: Prisma.JsonValue | null;
        } | null;
        property: {
            city: {
                name: string;
            } | null;
            address: string;
            id: string;
            code: string;
            propertyType: import("@prisma/client").$Enums.PropertyType;
            price: Prisma.Decimal;
        } | null;
        socialPost: {
            id: string;
            platform: import("@prisma/client").$Enums.SocialPlatform;
            permalink: string | null;
        } | null;
        appointments: ({
            property: {
                code: string;
            } | null;
        } & {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            notes: string | null;
            clientId: string | null;
            status: import("@prisma/client").$Enums.AppointmentStatus;
            propertyId: string | null;
            leadId: string | null;
            startsAt: Date;
            endsAt: Date;
            googleEventId: string | null;
            reminder24hSent: boolean;
            reminder2hSent: boolean;
            reminder24hAt: Date | null;
            reminder2hAt: Date | null;
            reminderError: string | null;
            confirmedAt: Date | null;
            rescheduleRequestedAt: Date | null;
            createdBy: string;
            createdByUserId: string | null;
        })[];
        alerts: ({
            property: {
                code: string;
            };
        } & {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            clientId: string;
            status: import("@prisma/client").$Enums.PropertyAlertStatus;
            propertyId: string;
            readAt: Date | null;
            trigger: import("@prisma/client").$Enums.AlertTrigger;
            leadId: string | null;
            sentAt: Date | null;
            batchId: string | null;
            matchLevel: import("@prisma/client").$Enums.MatchLevel;
            matchScore: number;
            skipReason: string | null;
            errorReason: string | null;
            scheduledAt: Date | null;
            deliveredAt: Date | null;
            repliedAt: Date | null;
            templateName: string | null;
            messageExternalId: string | null;
        })[];
        identity: {
            username: string | null;
            displayName: string | null;
            kind: import("@prisma/client").$Enums.IdentityKind;
            externalId: string;
        };
        assignedUser: {
            firstName: string;
            lastName: string;
            id: string;
        } | null;
        events: {
            type: string;
            id: string;
            createdAt: Date;
            detail: Prisma.JsonValue | null;
            actor: string | null;
            leadId: string;
        }[];
        profile: Prisma.JsonValue | null;
        firstName: string | null;
        lastName: string | null;
        email: string | null;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        clientId: string | null;
        contactPreferences: Prisma.JsonValue | null;
        summary: string | null;
        propertyId: string | null;
        source: import("@prisma/client").$Enums.LeadChannel;
        stage: import("@prisma/client").$Enums.LeadStage;
        identityId: string;
        socialPostId: string | null;
        refCode: string;
        assignedUserId: string | null;
        chatwootConversationId: number | null;
        firstContactAt: Date;
        lastMessageAt: Date | null;
        firstResponseAt: Date | null;
        botPaused: boolean;
        lostReason: string | null;
        profileHash: string | null;
        followupSentAt: Date | null;
        followupsStopped: boolean;
    }>;
    messages(leadId: string, conversationId?: string): Promise<{
        id: string;
        attachments: Prisma.JsonValue;
        direction: import("@prisma/client").$Enums.MessageDirection;
        content: string | null;
        conversationId: string;
        senderType: import("@prisma/client").$Enums.MessageSender;
        sentAt: Date;
    }[]>;
    update(id: string, dto: UpdateLeadDto, userId: string): Promise<{
        client: {
            firstName: string;
            lastName: string;
            phone: string;
            id: string;
        } | null;
        property: {
            id: string;
            code: string;
        } | null;
        socialPost: {
            id: string;
            platform: import("@prisma/client").$Enums.SocialPlatform;
            permalink: string | null;
        } | null;
        identity: {
            username: string | null;
            displayName: string | null;
            kind: import("@prisma/client").$Enums.IdentityKind;
            externalId: string;
        };
        assignedUser: {
            firstName: string;
            lastName: string;
            id: string;
        } | null;
    } & {
        profile: Prisma.JsonValue | null;
        firstName: string | null;
        lastName: string | null;
        email: string | null;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        clientId: string | null;
        contactPreferences: Prisma.JsonValue | null;
        summary: string | null;
        propertyId: string | null;
        source: import("@prisma/client").$Enums.LeadChannel;
        stage: import("@prisma/client").$Enums.LeadStage;
        identityId: string;
        socialPostId: string | null;
        refCode: string;
        assignedUserId: string | null;
        chatwootConversationId: number | null;
        firstContactAt: Date;
        lastMessageAt: Date | null;
        firstResponseAt: Date | null;
        botPaused: boolean;
        lostReason: string | null;
        profileHash: string | null;
        followupSentAt: Date | null;
        followupsStopped: boolean;
    }>;
    convert(id: string, dto: ConvertLeadDto, userId: string): Promise<{
        clientId: string;
        existing: boolean;
    }>;
    exportCsv(q: ListLeadsQuery): Promise<string>;
    private displayName;
}
