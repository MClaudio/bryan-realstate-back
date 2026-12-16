import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { N8nClientService } from '../integrations/n8n/n8n-client.service';
import { ClientFlowService } from '../lead-capture/client-flow.service';
import { WhatsappLinesService } from '../lead-capture/whatsapp-lines.service';
import { AgentToolsService } from './agent-tools.service';
export declare const DEBOUNCE_MS: number;
export declare class AgentDispatchService implements OnModuleInit, OnModuleDestroy {
    private readonly config;
    private readonly prisma;
    private readonly n8n;
    private readonly clientFlow;
    private readonly lines;
    private readonly tools;
    private readonly redis;
    private readonly logger;
    private queue?;
    private worker?;
    constructor(config: ConfigService, prisma: PrismaService, n8n: N8nClientService, clientFlow: ClientFlowService, lines: WhatsappLinesService, tools: AgentToolsService, redis: Redis);
    onModuleInit(): void;
    onModuleDestroy(): Promise<void>;
    schedule(conversationId: string): Promise<void>;
    private process;
    buildPayload(conversationId: string): Promise<Record<string, unknown> | null>;
}
