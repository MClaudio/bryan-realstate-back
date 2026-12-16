import { ConvertLeadDto, ListLeadsQuery, UpdateLeadDto } from './dto/leads.dto';
import { LeadsService } from './leads.service';
type AuthReq = {
    user: {
        userId: string;
    };
};
export declare class LeadsController {
    private readonly leads;
    constructor(leads: LeadsService);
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
            profile: import("@prisma/client/runtime/client").JsonValue | null;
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
            contactPreferences: import("@prisma/client/runtime/client").JsonValue | null;
            followupSentAt: Date | null;
            followupsStopped: boolean;
        }[];
    }>;
    export(q: ListLeadsQuery): Promise<string>;
    propertyOptions(q?: string): import("@prisma/client").Prisma.PrismaPromise<{
        id: string;
        city: {
            name: string;
        } | null;
        code: string;
        address: string;
        referenceSector: string | null;
        propertyType: import("@prisma/client").$Enums.PropertyType;
        status: import("@prisma/client").$Enums.PropertyStatus;
        price: import("@prisma/client-runtime-utils").Decimal;
        isPublic: boolean;
    }[]>;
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
            contactPreferences: import("@prisma/client/runtime/client").JsonValue | null;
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
            alertsPreferenceEvidence: import("@prisma/client/runtime/client").JsonValue | null;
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
            price: import("@prisma/client-runtime-utils").Decimal;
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
            detail: import("@prisma/client/runtime/client").JsonValue | null;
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
        profile: import("@prisma/client/runtime/client").JsonValue | null;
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
        contactPreferences: import("@prisma/client/runtime/client").JsonValue | null;
        followupSentAt: Date | null;
        followupsStopped: boolean;
    }>;
    messages(id: string, conversationId?: string): Promise<{
        id: string;
        conversationId: string;
        direction: import("@prisma/client").$Enums.MessageDirection;
        senderType: import("@prisma/client").$Enums.MessageSender;
        content: string | null;
        attachments: import("@prisma/client/runtime/client").JsonValue;
        sentAt: Date;
    }[]>;
    update(req: AuthReq, id: string, dto: UpdateLeadDto): Promise<{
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
        profile: import("@prisma/client/runtime/client").JsonValue | null;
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
        contactPreferences: import("@prisma/client/runtime/client").JsonValue | null;
        followupSentAt: Date | null;
        followupsStopped: boolean;
    }>;
    convert(req: AuthReq, id: string, dto: ConvertLeadDto): Promise<{
        clientId: string;
        existing: boolean;
    }>;
    remove(req: AuthReq, id: string): Promise<{
        deleted: boolean;
        id: string;
    }>;
}
export {};
