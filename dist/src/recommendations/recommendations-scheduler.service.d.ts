import { OnApplicationBootstrap, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';
import { ClientCriteriaService } from './client-criteria.service';
import { MatchEngineService } from './match-engine.service';
import { RecommendationNotifierService } from './recommendation-notifier.service';
export interface SyncSummary {
    extracted: number;
    byRules: number;
    byAi: number;
    aiCalls: number;
    clientsRecomputed: number;
    propertiesRecomputed: number;
    created: number;
    updated: number;
    deleted: number;
    errors: number;
}
export declare class RecommendationsSchedulerService implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy {
    private readonly configService;
    private readonly schedulerRegistry;
    private readonly criteriaService;
    private readonly matchEngine;
    private readonly notifier;
    private readonly logger;
    private readonly cronJobName;
    private running;
    private startupTimer;
    constructor(configService: ConfigService, schedulerRegistry: SchedulerRegistry, criteriaService: ClientCriteriaService, matchEngine: MatchEngineService, notifier: RecommendationNotifierService);
    onModuleInit(): void;
    onApplicationBootstrap(): void;
    onModuleDestroy(): void;
    startInBackground(userId: string | null): {
        started: boolean;
        alreadyRunning: boolean;
    };
    runSync(): Promise<SyncSummary>;
}
