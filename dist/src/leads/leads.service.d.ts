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
    private readonly logger;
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
                id: string;
                firstName: string;
                lastName: string;
                phone: string;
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
                externalId: string;
                username: string | null;
                displayName: string | null;
                kind: import("@prisma/client").$Enums.IdentityKind;
            };
            assignedUser: {
                id: string;
                firstName: string;
                lastName: string;
            } | null;
            id: string;
            profile: Prisma.JsonValue | null;
            createdAt: Date;
            updatedAt: Date;
            refCode: string;
            identityId: string;
            clientId: string | null;
            source: import("@prisma/client").$Enums.LeadChannel;
            stage: import("@prisma/client").$Enums.LeadStage;
            propertyId: string | null;
            socialPostId: string | null;
            assignedUserId: string | null;
            chatwootConversationId: number | null;
            firstContactAt: Date;
            lastMessageAt: Date | null;
            firstResponseAt: Date | null;
            botPaused: boolean;
            lostReason: string | null;
            summary: string | null;
            firstName: string | null;
            lastName: string | null;
            email: string | null;
            phone: string | null;
            profileHash: string | null;
            contactPreferences: Prisma.JsonValue | null;
            followupSentAt: Date | null;
            followupsStopped: boolean;
        }[];
    }>;
    detail(id: string): Promise<{
        displayName: string;
        profileText: string | null;
        otherIdentities: {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            clientId: string | null;
            externalId: string;
            username: string | null;
            displayName: string | null;
            kind: import("@prisma/client").$Enums.IdentityKind;
            chatwootContactId: number | null;
        }[];
        conversations: {
            chatwootUrl: string | null;
            id: string;
            chatwootConversationId: number | null;
            lastMessageAt: Date | null;
            botPaused: boolean;
            _count: {
                messages: number;
            };
            status: import("@prisma/client").$Enums.ConversationStatus;
            channel: import("@prisma/client").$Enums.LeadChannel;
            lineCode: import("@prisma/client").$Enums.WhatsappLineCode | null;
            assigneeName: string | null;
        }[];
        comments: {
            text: string;
            id: string;
            error: string | null;
            status: import("@prisma/client").$Enums.CommentStatus;
            platform: import("@prisma/client").$Enums.SocialPlatform;
            matchedKeyword: string | null;
            commentedAt: Date;
        }[];
        client: {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            firstName: string;
            lastName: string;
            email: string | null;
            phone: string;
            contactPreferences: Prisma.JsonValue | null;
            address: string | null;
            password: string | null;
            ruc: string | null;
            birthDate: Date | null;
            googleContactId: string | null;
            googleSyncedAt: Date | null;
            userId: string | null;
            lastLogin: boolean;
            notes: string | null;
            interestDescription: string | null;
            interestUpdatedAt: Date | null;
            alertsPreference: import("@prisma/client").$Enums.AlertsPreference;
            alertsPreferenceAt: Date | null;
            alertsPreferenceSource: string | null;
            alertsPreferenceEvidence: Prisma.JsonValue | null;
        } | null;
        property: {
            id: string;
            city: {
                name: string;
            } | null;
            code: string;
            address: string;
            referenceSector: string | null;
            propertyType: import("@prisma/client").$Enums.PropertyType;
            price: Prisma.Decimal;
        } | null;
        socialPost: {
            id: string;
            platform: import("@prisma/client").$Enums.SocialPlatform;
            permalink: string | null;
        } | null;
        identity: {
            externalId: string;
            username: string | null;
            displayName: string | null;
            kind: import("@prisma/client").$Enums.IdentityKind;
        };
        assignedUser: {
            id: string;
            firstName: string;
            lastName: string;
        } | null;
        events: {
            type: string;
            id: string;
            createdAt: Date;
            leadId: string;
            detail: Prisma.JsonValue | null;
            actor: string | null;
        }[];
        appointments: ({
            property: {
                code: string;
            } | null;
        } & {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            clientId: string | null;
            propertyId: string | null;
            assignedUserId: string | null;
            status: import("@prisma/client").$Enums.AppointmentStatus;
            notes: string | null;
            leadId: string | null;
            startsAt: Date;
            endsAt: Date;
            googleEventId: string | null;
            googleSyncPending: boolean;
            googleSyncError: string | null;
            reminder24hSent: boolean;
            reminder2hSent: boolean;
            reminder24hAt: Date | null;
            reminder2hAt: Date | null;
            reminderError: string | null;
            confirmedAt: Date | null;
            rescheduleRequestedAt: Date | null;
            createdBy: string;
            createdByUserId: string | null;
            assignedNoticeAt: Date | null;
            advisorReminderAt: Date | null;
            advisorNoticeError: string | null;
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
            propertyId: string;
            status: import("@prisma/client").$Enums.PropertyAlertStatus;
            sentAt: Date | null;
            leadId: string | null;
            readAt: Date | null;
            trigger: import("@prisma/client").$Enums.AlertTrigger;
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
        id: string;
        profile: Prisma.JsonValue | null;
        createdAt: Date;
        updatedAt: Date;
        refCode: string;
        identityId: string;
        clientId: string | null;
        source: import("@prisma/client").$Enums.LeadChannel;
        stage: import("@prisma/client").$Enums.LeadStage;
        propertyId: string | null;
        socialPostId: string | null;
        assignedUserId: string | null;
        chatwootConversationId: number | null;
        firstContactAt: Date;
        lastMessageAt: Date | null;
        firstResponseAt: Date | null;
        botPaused: boolean;
        lostReason: string | null;
        summary: string | null;
        firstName: string | null;
        lastName: string | null;
        email: string | null;
        phone: string | null;
        profileHash: string | null;
        contactPreferences: Prisma.JsonValue | null;
        followupSentAt: Date | null;
        followupsStopped: boolean;
    }>;
    messages(leadId: string, conversationId?: string): Promise<{
        id: string;
        conversationId: string;
        direction: import("@prisma/client").$Enums.MessageDirection;
        senderType: import("@prisma/client").$Enums.MessageSender;
        content: string | null;
        attachments: Prisma.JsonValue;
        sentAt: Date;
    }[]>;
    propertyOptions(q: string): Prisma.PrismaPromise<{
        id: string;
        city: {
            name: string;
        } | null;
        code: string;
        address: string;
        referenceSector: string | null;
        propertyType: import("@prisma/client").$Enums.PropertyType;
        status: import("@prisma/client").$Enums.PropertyStatus;
        price: Prisma.Decimal;
        isPublic: boolean;
    }[]>;
    update(id: string, dto: UpdateLeadDto, userId: string): Promise<{
        client: {
            id: string;
            firstName: string;
            lastName: string;
            phone: string;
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
            externalId: string;
            username: string | null;
            displayName: string | null;
            kind: import("@prisma/client").$Enums.IdentityKind;
        };
        assignedUser: {
            id: string;
            firstName: string;
            lastName: string;
        } | null;
    } & {
        id: string;
        profile: Prisma.JsonValue | null;
        createdAt: Date;
        updatedAt: Date;
        refCode: string;
        identityId: string;
        clientId: string | null;
        source: import("@prisma/client").$Enums.LeadChannel;
        stage: import("@prisma/client").$Enums.LeadStage;
        propertyId: string | null;
        socialPostId: string | null;
        assignedUserId: string | null;
        chatwootConversationId: number | null;
        firstContactAt: Date;
        lastMessageAt: Date | null;
        firstResponseAt: Date | null;
        botPaused: boolean;
        lostReason: string | null;
        summary: string | null;
        firstName: string | null;
        lastName: string | null;
        email: string | null;
        phone: string | null;
        profileHash: string | null;
        contactPreferences: Prisma.JsonValue | null;
        followupSentAt: Date | null;
        followupsStopped: boolean;
    }>;
    convert(id: string, dto: ConvertLeadDto, userId: string): Promise<{
        clientId: string;
        existing: boolean;
    }>;
    remove(id: string, userId: string): Promise<{
        deleted: boolean;
        id: string;
    }>;
    exportCsv(q: ListLeadsQuery): Promise<string>;
    private displayName;
}
