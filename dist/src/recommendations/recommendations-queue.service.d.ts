import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClientCriteriaService } from './client-criteria.service';
import { MatchEngineService } from './match-engine.service';
import { RecommendationNotifierService } from './recommendation-notifier.service';
export declare class RecommendationsQueueService implements OnModuleInit, OnModuleDestroy {
    private readonly configService;
    private readonly criteriaService;
    private readonly matchEngine;
    private readonly notifier;
    private readonly logger;
    private queue;
    private worker;
    private readonly propertyHooks;
    constructor(configService: ConfigService, criteriaService: ClientCriteriaService, matchEngine: MatchEngineService, notifier: RecommendationNotifierService);
    onModuleInit(): void;
    onModuleDestroy(): Promise<void>;
    registerPropertyHook(hook: (propertyId: string) => Promise<void>): void;
    enqueueClient(clientId: string): Promise<void>;
    enqueueProperty(propertyId: string, trigger: 'create' | 'update' | 'manual', userId?: string | null): Promise<void>;
    private add;
    private process;
    private getRedisConnection;
}
