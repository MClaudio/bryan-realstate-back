import { OnModuleInit } from '@nestjs/common';
import type Redis from 'ioredis';
import { IntegrationEvent } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { N8nClientService } from '../integrations/n8n/n8n-client.service';
import { InboundQueueService } from '../internal/inbound-queue.service';
import { CaptureCoreService } from './capture-core.service';
import { ClientFlowService } from './client-flow.service';
import { ContactGuardService } from './contact-guard.service';
import { KeywordMatcherService } from './keyword-matcher.service';
import { WhatsappLinesService } from './whatsapp-lines.service';
import type { EvolutionMessageDataDto } from './dto/evolution.dto';
export type EvolutionRoute = 'polo' | 'client' | 'ignored';
export interface RouteDecision {
    route: EvolutionRoute;
    reason?: string;
}
export declare const FROM_ME_DELAY_MS = 4000;
export declare class EvolutionProcessor implements OnModuleInit {
    private readonly prisma;
    private readonly queue;
    private readonly lines;
    private readonly guard;
    private readonly core;
    private readonly matcher;
    private readonly clientFlow;
    private readonly n8n;
    private readonly redis?;
    private readonly logger;
    constructor(prisma: PrismaService, queue: InboundQueueService, lines: WhatsappLinesService, guard: ContactGuardService, core: CaptureCoreService, matcher: KeywordMatcherService, clientFlow: ClientFlowService, n8n: N8nClientService, redis?: Redis | undefined);
    private waitForBotDispatch;
    onModuleInit(): void;
    resolvePhone(data: Pick<EvolutionMessageDataDto, 'phone' | 'remoteJid'>): string | null;
    decideRoute(data: EvolutionMessageDataDto): Promise<RouteDecision>;
    handle(event: IntegrationEvent): Promise<void | 'IGNORED'>;
    registerOutbound(input: {
        instance: string;
        messageId: string;
        phone: string;
        text?: string;
        senderType: 'BOT' | 'AGENT';
        sentAt?: string;
    }): Promise<{
        registered: boolean;
    }>;
    private messageContent;
    private recordKeywordInteraction;
    private mirrorToChatwoot;
}
