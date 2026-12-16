"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RecommendationsModule = void 0;
const common_1 = require("@nestjs/common");
const prisma_module_1 = require("../prisma/prisma.module");
const ai_module_1 = require("../ai/ai.module");
const notifications_module_1 = require("../notifications/notifications.module");
const client_criteria_service_1 = require("./client-criteria.service");
const match_engine_service_1 = require("./match-engine.service");
const recommendation_notifier_service_1 = require("./recommendation-notifier.service");
const recommendations_queue_service_1 = require("./recommendations-queue.service");
const recommendations_scheduler_service_1 = require("./recommendations-scheduler.service");
const recommendations_service_1 = require("./recommendations.service");
const recommendations_controller_1 = require("./recommendations.controller");
let RecommendationsModule = class RecommendationsModule {
};
exports.RecommendationsModule = RecommendationsModule;
exports.RecommendationsModule = RecommendationsModule = __decorate([
    (0, common_1.Module)({
        imports: [prisma_module_1.PrismaModule, ai_module_1.AiModule, notifications_module_1.NotificationsModule],
        controllers: [recommendations_controller_1.RecommendationsController],
        providers: [
            client_criteria_service_1.ClientCriteriaService,
            match_engine_service_1.MatchEngineService,
            recommendation_notifier_service_1.RecommendationNotifierService,
            recommendations_queue_service_1.RecommendationsQueueService,
            recommendations_scheduler_service_1.RecommendationsSchedulerService,
            recommendations_service_1.RecommendationsService,
        ],
        exports: [
            recommendations_queue_service_1.RecommendationsQueueService,
            match_engine_service_1.MatchEngineService,
            client_criteria_service_1.ClientCriteriaService,
        ],
    })
], RecommendationsModule);
//# sourceMappingURL=recommendations.module.js.map