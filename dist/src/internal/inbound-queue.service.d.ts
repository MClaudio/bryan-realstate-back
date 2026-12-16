import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IntegrationEvent } from '@prisma/client';
import { IntegrationEventsService } from './integration-events.service';
export type InboundHandler = (event: IntegrationEvent) => Promise<void | 'IGNORED'>;
export declare class InboundQueueService implements OnModuleInit, OnModuleDestroy {
    private readonly config;
    private readonly events;
    private readonly logger;
    private readonly handlers;
    private queue?;
    private worker?;
    constructor(config: ConfigService, events: IntegrationEventsService);
    onModuleInit(): void;
    onModuleDestroy(): Promise<void>;
    register(key: string, handler: InboundHandler): void;
    enqueue(event: IntegrationEvent, delayMs?: number): Promise<void>;
    retry(event: IntegrationEvent): Promise<boolean>;
    private process;
}
