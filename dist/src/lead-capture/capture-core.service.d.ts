import { ContactIdentity, Conversation, IdentityKind, Lead, LeadChannel, LeadStage, Message, MessageDirection, MessageSender, Prisma, WhatsappLineCode } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
export interface UpsertIdentityInput {
    kind: IdentityKind;
    externalId: string;
    displayName?: string | null;
    username?: string | null;
}
export interface EnsureLeadInput {
    identity: ContactIdentity;
    source: LeadChannel;
    stage?: LeadStage;
    assignedUserId?: string | null;
    propertyId?: string | null;
    socialPostId?: string | null;
    firstContactAt?: Date;
}
export interface AddMessageInput {
    conversationId: string;
    externalId: string;
    direction: MessageDirection;
    senderType: MessageSender;
    content: string | null;
    attachments?: Prisma.InputJsonValue;
    sentAt: Date;
}
export declare class CaptureCoreService {
    private readonly prisma;
    private readonly notifications;
    private readonly logger;
    constructor(prisma: PrismaService, notifications: NotificationsService);
    upsertIdentity(input: UpsertIdentityInput): Promise<ContactIdentity>;
    private linkClientByPhone;
    findOpenLead(identityId: string): Promise<Lead | null>;
    ensureLead(input: EnsureLeadInput): Promise<{
        lead: Lead;
        created: boolean;
    }>;
    linkByRefCode(identity: ContactIdentity, refCode: string | null, channel: LeadChannel): Promise<Lead | null>;
    addEvent(leadId: string, type: string, detail: unknown, actor: string): Prisma.Prisma__LeadEventClient<{
        type: string;
        id: string;
        createdAt: Date;
        leadId: string;
        detail: Prisma.JsonValue | null;
        actor: string | null;
    }, never, import("@prisma/client/runtime/client").DefaultArgs, Prisma.PrismaClientOptions>;
    upsertConversation(input: {
        channel: LeadChannel;
        externalThreadId: string;
        lineCode?: WhatsappLineCode | null;
        leadId?: string | null;
        chatwootConversationId?: number | null;
        chatwootInboxId?: number | null;
    }): Promise<Conversation>;
    addMessage(input: AddMessageInput): Promise<{
        message: Message;
        created: boolean;
    }>;
    notifyOwnerOrAdmins(ownerUserId: string | null | undefined, title: string, message: string, lead: Lead, opts?: {
        push?: boolean;
    }): Promise<void>;
    notifyStageChange(lead: {
        id: string;
        refCode: string;
        firstName: string | null;
        lastName?: string | null;
        assignedUserId: string | null;
    }, from: LeadStage, to: LeadStage, actorUserId: string | null, reason?: string | null): Promise<void>;
}
export declare const STAGE_LABEL: Record<LeadStage, string>;
