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
var RecommendationsSchedulerService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.RecommendationsSchedulerService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const schedule_1 = require("@nestjs/schedule");
const cron_1 = require("cron");
const client_criteria_service_1 = require("./client-criteria.service");
const match_engine_service_1 = require("./match-engine.service");
const recommendation_notifier_service_1 = require("./recommendation-notifier.service");
let RecommendationsSchedulerService = RecommendationsSchedulerService_1 = class RecommendationsSchedulerService {
    configService;
    schedulerRegistry;
    criteriaService;
    matchEngine;
    notifier;
    logger = new common_1.Logger(RecommendationsSchedulerService_1.name);
    cronJobName = 'recommendations-sync';
    running = false;
    startupTimer = null;
    constructor(configService, schedulerRegistry, criteriaService, matchEngine, notifier) {
        this.configService = configService;
        this.schedulerRegistry = schedulerRegistry;
        this.criteriaService = criteriaService;
        this.matchEngine = matchEngine;
        this.notifier = notifier;
    }
    onModuleInit() {
        if (this.configService.get('RECOMMENDER_SYNC_ENABLED') === 'false') {
            this.logger.log('Sincronización de recomendaciones desactivada (RECOMMENDER_SYNC_ENABLED=false)');
            return;
        }
        const expression = String(this.configService.get('RECOMMENDER_SYNC_CRON') || '').trim() || '0 */5 * * *';
        const timezone = String(this.configService.get('RECOMMENDER_SYNC_TZ') || '').trim() ||
            String(this.configService.get('TZ') || 'America/Guayaquil').trim();
        const job = new cron_1.CronJob(expression, () => {
            this.runSync().catch((err) => this.logger.error(`Sincronización de recomendaciones falló: ${err instanceof Error ? err.message : String(err)}`));
        }, null, false, timezone);
        this.schedulerRegistry.addCronJob(this.cronJobName, job);
        job.start();
        this.logger.log(`Cron '${this.cronJobName}' iniciado con '${expression}' (TZ=${timezone})`);
    }
    onApplicationBootstrap() {
        if (this.configService.get('RECOMMENDER_SYNC_ENABLED') === 'false' ||
            this.configService.get('RECOMMENDER_SYNC_ON_START') === 'false')
            return;
        const delayMs = Number(this.configService.get('RECOMMENDER_SYNC_START_DELAY_MS') ||
            30_000);
        this.startupTimer = setTimeout(() => {
            this.startupTimer = null;
            this.logger.log('Sincronización de recomendaciones al arrancar');
            this.runSync().catch((err) => this.logger.error(`Sincronización al arrancar falló: ${err instanceof Error ? err.message : String(err)}`));
        }, delayMs);
    }
    onModuleDestroy() {
        if (this.startupTimer)
            clearTimeout(this.startupTimer);
    }
    startInBackground(userId) {
        if (this.running)
            return { started: false, alreadyRunning: true };
        void this.runSync()
            .then((summary) => this.notifier.notifySyncFinished(userId, summary))
            .catch((err) => this.logger.error(`Sincronización manual falló: ${err instanceof Error ? err.message : String(err)}`));
        return { started: true, alreadyRunning: false };
    }
    async runSync() {
        const summary = {
            extracted: 0,
            byRules: 0,
            byAi: 0,
            aiCalls: 0,
            clientsRecomputed: 0,
            propertiesRecomputed: 0,
            created: 0,
            updated: 0,
            deleted: 0,
            errors: 0,
        };
        if (this.running) {
            this.logger.warn('Sincronización ya en curso: se omite esta ejecución');
            return summary;
        }
        this.running = true;
        try {
            try {
                const toExtract = await this.criteriaService.findClientsNeedingExtraction();
                this.logger.log(`Sincronización de recomendaciones: ${toExtract.length} cliente(s) por leer`);
                if (toExtract.length > 0) {
                    const extraction = await this.criteriaService.extractClients(toExtract);
                    summary.extracted = extraction.extracted;
                    summary.byRules = extraction.byRules;
                    summary.byAi = extraction.byAi;
                    summary.aiCalls = extraction.aiCalls;
                    summary.errors += extraction.errors;
                }
            }
            catch (error) {
                summary.errors += 1;
                this.logger.error(`Leer criterios de clientes falló: ${error instanceof Error ? error.message : String(error)}`);
            }
            for (const propertyId of await this.matchEngine.findPropertiesToRecompute()) {
                try {
                    const result = await this.matchEngine.recomputeProperty(propertyId);
                    summary.propertiesRecomputed += 1;
                    summary.created += result.created;
                    summary.updated += result.updated;
                    summary.deleted += result.deleted;
                    await this.notifier.notifyPropertyRecompute(propertyId, result, 'scheduler', null);
                }
                catch (error) {
                    summary.errors += 1;
                    this.logger.error(`Recalcular propiedad ${propertyId} falló: ${error instanceof Error ? error.message : String(error)}`);
                }
            }
            for (const clientId of await this.matchEngine.findClientsToRecompute()) {
                try {
                    const result = await this.matchEngine.recomputeClient(clientId);
                    summary.clientsRecomputed += 1;
                    summary.created += result.created;
                    summary.updated += result.updated;
                    summary.deleted += result.deleted;
                    await this.notifier.notifyNewAltoForClient(clientId, result.newAlto);
                }
                catch (error) {
                    summary.errors += 1;
                    this.logger.error(`Recalcular cliente ${clientId} falló: ${error instanceof Error ? error.message : String(error)}`);
                }
            }
            this.logger.log(`Sincronización de recomendaciones: ${JSON.stringify(summary)}`);
            return summary;
        }
        finally {
            this.running = false;
        }
    }
};
exports.RecommendationsSchedulerService = RecommendationsSchedulerService;
exports.RecommendationsSchedulerService = RecommendationsSchedulerService = RecommendationsSchedulerService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService,
        schedule_1.SchedulerRegistry,
        client_criteria_service_1.ClientCriteriaService,
        match_engine_service_1.MatchEngineService,
        recommendation_notifier_service_1.RecommendationNotifierService])
], RecommendationsSchedulerService);
//# sourceMappingURL=recommendations-scheduler.service.js.map