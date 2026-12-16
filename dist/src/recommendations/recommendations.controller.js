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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RecommendationsController = void 0;
const common_1 = require("@nestjs/common");
const jwt_auth_guard_1 = require("../auth/jwt-auth.guard");
const permissions_guard_1 = require("../profiles/permissions.guard");
const require_permission_decorator_1 = require("../profiles/require-permission.decorator");
const recommendations_service_1 = require("./recommendations.service");
const rate_match_dto_1 = require("./dto/rate-match.dto");
const recommendations_scheduler_service_1 = require("./recommendations-scheduler.service");
let RecommendationsController = class RecommendationsController {
    service;
    scheduler;
    constructor(service, scheduler) {
        this.service = service;
        this.scheduler = scheduler;
    }
    sync(req) {
        return this.scheduler.startInBackground(req.user?.userId ?? null);
    }
    listForProperty(propertyId) {
        return this.service.listForProperty(propertyId);
    }
    recomputeProperty(propertyId) {
        return this.service.recomputeProperty(propertyId);
    }
    rate(propertyId, clientId, dto, req) {
        return this.service.rate(propertyId, clientId, dto, req.user?.userId ?? null);
    }
    clearRating(propertyId, clientId) {
        return this.service.clearRating(propertyId, clientId);
    }
    registerInterest(propertyId, clientId) {
        return this.service.registerInterest(propertyId, clientId);
    }
    listForClient(clientId) {
        return this.service.listForClient(clientId);
    }
    getCriteria(clientId) {
        return this.service.getCriteria(clientId);
    }
    refreshClient(clientId) {
        return this.service.refreshClient(clientId);
    }
};
exports.RecommendationsController = RecommendationsController;
__decorate([
    (0, common_1.Post)('sync'),
    (0, require_permission_decorator_1.RequirePermission)('properties', 'edit'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], RecommendationsController.prototype, "sync", null);
__decorate([
    (0, common_1.Get)('properties/:propertyId'),
    __param(0, (0, common_1.Param)('propertyId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], RecommendationsController.prototype, "listForProperty", null);
__decorate([
    (0, common_1.Post)('properties/:propertyId/recompute'),
    __param(0, (0, common_1.Param)('propertyId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], RecommendationsController.prototype, "recomputeProperty", null);
__decorate([
    (0, common_1.Post)('properties/:propertyId/clients/:clientId/feedback'),
    __param(0, (0, common_1.Param)('propertyId')),
    __param(1, (0, common_1.Param)('clientId')),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, rate_match_dto_1.RateMatchDto, Object]),
    __metadata("design:returntype", void 0)
], RecommendationsController.prototype, "rate", null);
__decorate([
    (0, common_1.Delete)('properties/:propertyId/clients/:clientId/feedback'),
    __param(0, (0, common_1.Param)('propertyId')),
    __param(1, (0, common_1.Param)('clientId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], RecommendationsController.prototype, "clearRating", null);
__decorate([
    (0, common_1.Post)('properties/:propertyId/clients/:clientId/interest'),
    __param(0, (0, common_1.Param)('propertyId')),
    __param(1, (0, common_1.Param)('clientId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], RecommendationsController.prototype, "registerInterest", null);
__decorate([
    (0, common_1.Get)('clients/:clientId'),
    __param(0, (0, common_1.Param)('clientId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], RecommendationsController.prototype, "listForClient", null);
__decorate([
    (0, common_1.Get)('clients/:clientId/criteria'),
    __param(0, (0, common_1.Param)('clientId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], RecommendationsController.prototype, "getCriteria", null);
__decorate([
    (0, common_1.Post)('clients/:clientId/refresh'),
    __param(0, (0, common_1.Param)('clientId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], RecommendationsController.prototype, "refreshClient", null);
exports.RecommendationsController = RecommendationsController = __decorate([
    (0, common_1.Controller)('recommendations'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permissions_guard_1.PermissionsGuard),
    __metadata("design:paramtypes", [recommendations_service_1.RecommendationsService,
        recommendations_scheduler_service_1.RecommendationsSchedulerService])
], RecommendationsController);
//# sourceMappingURL=recommendations.controller.js.map