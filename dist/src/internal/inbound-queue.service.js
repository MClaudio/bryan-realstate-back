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
var InboundQueueService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.InboundQueueService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const bullmq_1 = require("bullmq");
const redis_module_1 = require("../redis/redis.module");
const integration_events_service_1 = require("./integration-events.service");
const QUEUE_NAME = 'inbound-events';
const ATTEMPTS = 5;
let InboundQueueService = InboundQueueService_1 = class InboundQueueService {
    config;
    events;
    logger = new common_1.Logger(InboundQueueService_1.name);
    handlers = new Map();
    queue;
    worker;
    constructor(config, events) {
        this.config = config;
        this.events = events;
    }
    onModuleInit() {
        if (this.config.get('LEAD_CAPTURE_ENABLED') !== 'true')
            return;
        const connection = (0, redis_module_1.buildRedisOptions)(this.config);
        this.queue = new bullmq_1.Queue(QUEUE_NAME, {
            connection,
            defaultJobOptions: {
                attempts: ATTEMPTS,
                backoff: { type: 'exponential', delay: 3000 },
                removeOnComplete: true,
                removeOnFail: 500,
            },
        });
        this.worker = new bullmq_1.Worker(QUEUE_NAME, (job) => this.process(job), {
            connection,
            concurrency: 4,
        });
        this.worker.on('failed', (job, err) => this.logger.error(`Evento ${job?.data.eventId ?? '?'} falló: ${err.message}`));
    }
    async onModuleDestroy() {
        await this.worker?.close();
        await this.queue?.close();
    }
    register(key, handler) {
        this.handlers.set(key, handler);
    }
    async enqueue(event, delayMs = 0) {
        if (!this.queue)
            return;
        try {
            await this.queue.add(event.type, { eventId: event.id }, { jobId: event.id, ...(delayMs > 0 ? { delay: delayMs } : {}) });
        }
        catch (error) {
            this.logger.warn(`No se pudo encolar ${event.id}: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
    async retry(event) {
        if (!this.queue)
            return false;
        const old = await this.queue.getJob(event.id);
        if (old)
            await old.remove().catch(() => undefined);
        await this.queue.add(event.type, { eventId: event.id }, { jobId: event.id });
        return true;
    }
    async process(job) {
        const event = await this.events.findById(job.data.eventId);
        if (!event || event.status === 'PROCESSED' || event.status === 'IGNORED')
            return;
        const handler = this.handlers.get(`${event.source}:${event.type}`) ??
            this.handlers.get(event.source);
        if (!handler) {
            this.logger.debug(`Sin procesador para ${event.source}:${event.type}; queda RECEIVED.`);
            return;
        }
        try {
            const result = await handler(event);
            await this.events.markProcessed(event.id, result === 'IGNORED' ? 'IGNORED' : 'PROCESSED');
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            const final = job.attemptsMade + 1 >= (job.opts.attempts ?? ATTEMPTS);
            await this.events.markFailed(event.id, message, final);
            throw error;
        }
    }
};
exports.InboundQueueService = InboundQueueService;
exports.InboundQueueService = InboundQueueService = InboundQueueService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService,
        integration_events_service_1.IntegrationEventsService])
], InboundQueueService);
//# sourceMappingURL=inbound-queue.service.js.map