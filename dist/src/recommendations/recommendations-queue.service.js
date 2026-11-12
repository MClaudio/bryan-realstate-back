"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var RecommendationsQueueService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.RecommendationsQueueService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const bullmq_1 = require("bullmq");
const client_criteria_service_1 = require("./client-criteria.service");
const match_engine_service_1 = require("./match-engine.service");
const recommendation_notifier_service_1 = require("./recommendation-notifier.service");
const QUEUE_NAME = 'recommendations';
const PENDING_STATES = [
    'waiting',
    'delayed',
    'prioritized',
    'waiting-children',
];
let RecommendationsQueueService = RecommendationsQueueService_1 = class RecommendationsQueueService {
    configService;
    criteriaService;
    matchEngine;
    notifier;
    logger = new common_1.Logger(RecommendationsQueueService_1.name);
    queue;
    worker;
    propertyHooks = [];
    constructor(configService, criteriaService, matchEngine, notifier) {
        this.configService = configService;
        this.criteriaService = criteriaService;
        this.matchEngine = matchEngine;
        this.notifier = notifier;
    }
    onModuleInit() {
        const connection = this.getRedisConnection();
        this.queue = new bullmq_1.Queue(QUEUE_NAME, {
            connection,
            defaultJobOptions: {
                attempts: 3,
                backoff: { type: 'exponential', delay: 2000 },
                removeOnComplete: true,
                removeOnFail: 200,
            },
        });
        this.worker = new bullmq_1.Worker(QUEUE_NAME, (job) => this.process(job), {
            connection,
            concurrency: 2,
        });
        this.worker.on('failed', (job, err) => this.logger.error(`Trabajo de recomendaciones falló (${job?.id ?? '?'}): ${err.message}`));
    }
    async onModuleDestroy() {
        await this.worker?.close();
        await this.queue?.close();
    }
    registerPropertyHook(hook) {
        this.propertyHooks.push(hook);
    }
    enqueueClient(clientId) {
        return this.add(`client-${clientId}`, { kind: 'client', clientId });
    }
    enqueueProperty(propertyId, trigger, userId) {
        return this.add(`property-${propertyId}`, {
            kind: 'property',
            propertyId,
            trigger,
            userId,
        });
    }
    async add(jobId, data) {
        try {
            const existing = await this.queue.getJob(jobId);
            if (existing) {
                const state = await existing.getState();
                if (PENDING_STATES.includes(state))
                    return;
                if (state === 'active') {
                    await this.queue.add(data.kind, data, {
                        jobId: `${jobId}-${Date.now()}`,
                    });
                    return;
                }
                await existing.remove();
            }
            await this.queue.add(data.kind, data, { jobId });
        }
        catch (error) {
            this.logger.warn(`No se pudo encolar ${jobId}: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
    async process(job) {
        const data = job.data;
        if (data.kind === 'client') {
            await this.criteriaService.extractClients([data.clientId]);
            const summary = await this.matchEngine.recomputeClient(data.clientId);
            await this.notifier.notifyNewAltoForClient(data.clientId, summary.newAlto);
            return;
        }
        const summary = await this.matchEngine.recomputeProperty(data.propertyId, {
            onlyIfChanged: data.trigger === 'update',
        });
        await this.notifier.notifyPropertyRecompute(data.propertyId, summary, data.trigger, data.userId ?? null);
        for (const hook of this.propertyHooks) {
            await hook(data.propertyId).catch((error) => this.logger.warn(`Gancho de propiedad ${data.propertyId} falló: ${error instanceof Error ? error.message : String(error)}`));
        }
    }
    getRedisConnection() {
        return {
            host: this.configService.get('REDIS_HOST') || '127.0.0.1',
            port: Number(this.configService.get('REDIS_PORT') || '6379'),
            username: this.configService.get('REDIS_USER') || undefined,
            password: this.configService.get('REDIS_PASSWORD') || undefined,
            maxRetriesPerRequest: null,
        };
    }
};
exports.RecommendationsQueueService = RecommendationsQueueService;
exports.RecommendationsQueueService = RecommendationsQueueService = RecommendationsQueueService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService,
        client_criteria_service_1.ClientCriteriaService,
        match_engine_service_1.MatchEngineService,
        recommendation_notifier_service_1.RecommendationNotifierService])
], RecommendationsQueueService);
//# sourceMappingURL=recommendations-queue.service.js.map