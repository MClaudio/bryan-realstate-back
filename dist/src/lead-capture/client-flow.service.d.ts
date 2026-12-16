import { ConfigService } from '@nestjs/config';
import { Conversation, Lead, WhatsappLine } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
export declare const agentLockKey: (conversationId: string) => string;
export type AgentSkipReason = 'agent_disabled' | 'bot_disabled' | 'line_off' | 'within_office_hours' | 'conversation_paused' | 'lead_paused' | 'web_rate_limited';
export declare const WEB_CHAT_MAX_PER_CONVERSATION_HOUR = 40;
export declare const WEB_CHAT_MAX_TOTAL_HOUR = 400;
export declare class ClientFlowService {
    private readonly config;
    private readonly prisma;
    private readonly logger;
    constructor(config: ConfigService, prisma: PrismaService);
    shouldAgentReply(line: WhatsappLine | null, conversation: Conversation, lead: Lead, now?: Date): Promise<{
        reply: boolean;
        reason?: AgentSkipReason;
    }>;
    private webChatOverLimit;
    onIncoming(input: {
        line: WhatsappLine | null;
        conversation: Conversation;
        lead: Lead;
    }): Promise<void>;
    private dispatcher?;
    registerDispatcher(fn: (conversationId: string) => Promise<void>): void;
}
