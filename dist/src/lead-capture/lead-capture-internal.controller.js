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
exports.LeadCaptureInternalController = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const class_validator_1 = require("class-validator");
const prisma_service_1 = require("../prisma/prisma.service");
const inbound_queue_service_1 = require("../internal/inbound-queue.service");
const integration_events_service_1 = require("../internal/integration-events.service");
const internal_auth_guard_1 = require("../internal/internal-auth.guard");
const evolution_dto_1 = require("./dto/evolution.dto");
const evolution_processor_1 = require("./evolution.processor");
class ActivePostsDto {
    platform;
}
__decorate([
    (0, class_validator_1.IsEnum)(client_1.SocialPlatform),
    __metadata("design:type", String)
], ActivePostsDto.prototype, "platform", void 0);
let LeadCaptureInternalController = class LeadCaptureInternalController {
    events;
    queue;
    evolution;
    prisma;
    constructor(events, queue, evolution, prisma) {
        this.events = events;
        this.queue = queue;
        this.evolution = evolution;
        this.prisma = prisma;
    }
    async inboundEvolution(dto) {
        const decision = await this.evolution.decideRoute(dto.data);
        if (decision.route !== 'client') {
            const { event } = await this.events.record({
                source: client_1.IntegrationSource.EVOLUTION,
                eventId: dto.eventId,
                type: dto.type,
                data: {
                    instance: dto.data.instance,
                    route: decision.route,
                    reason: decision.reason ?? null,
                },
                occurredAt: dto.occurredAt,
            });
            await this.events.markProcessed(event.id, 'IGNORED');
            return { route: decision.route, reason: decision.reason };
        }
        const { event, isNew } = await this.events.record({
            source: client_1.IntegrationSource.EVOLUTION,
            eventId: dto.eventId,
            type: dto.type,
            data: dto.data,
            occurredAt: dto.occurredAt,
        });
        if (isNew) {
            await this.queue.enqueue(event, dto.data.fromMe ? evolution_processor_1.FROM_ME_DELAY_MS : 0);
        }
        return { route: 'client', duplicate: !isNew };
    }
    async activePosts(dto) {
        const now = new Date();
        const posts = await this.prisma.socialPost.findMany({
            where: {
                platform: dto.platform,
                isActive: true,
                autoReplyEnabled: true,
                externalPostId: { not: null },
                propertyId: { not: null },
                AND: [
                    { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
                    { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
                ],
            },
            select: { externalPostId: true, permalink: true },
            orderBy: { createdAt: 'desc' },
            take: 50,
        });
        return { posts };
    }
    outbound(dto) {
        return this.evolution.registerOutbound(dto);
    }
};
exports.LeadCaptureInternalController = LeadCaptureInternalController;
__decorate([
    (0, common_1.Post)('inbound/evolution'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [evolution_dto_1.InboundEvolutionDto]),
    __metadata("design:returntype", Promise)
], LeadCaptureInternalController.prototype, "inboundEvolution", null);
__decorate([
    (0, common_1.Post)('social-posts/active'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [ActivePostsDto]),
    __metadata("design:returntype", Promise)
], LeadCaptureInternalController.prototype, "activePosts", null);
__decorate([
    (0, common_1.Post)('messages/outbound'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [evolution_dto_1.OutboundEvolutionMessageDto]),
    __metadata("design:returntype", void 0)
], LeadCaptureInternalController.prototype, "outbound", null);
exports.LeadCaptureInternalController = LeadCaptureInternalController = __decorate([
    (0, common_1.Controller)('internal'),
    (0, common_1.UseGuards)(internal_auth_guard_1.InternalAuthGuard),
    __metadata("design:paramtypes", [integration_events_service_1.IntegrationEventsService,
        inbound_queue_service_1.InboundQueueService,
        evolution_processor_1.EvolutionProcessor,
        prisma_service_1.PrismaService])
], LeadCaptureInternalController);
//# sourceMappingURL=lead-capture-internal.controller.js.map