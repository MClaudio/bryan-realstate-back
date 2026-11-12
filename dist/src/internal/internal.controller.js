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
exports.InternalController = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const inbound_event_dto_1 = require("./dto/inbound-event.dto");
const inbound_queue_service_1 = require("./inbound-queue.service");
const integration_events_service_1 = require("./integration-events.service");
const internal_auth_guard_1 = require("./internal-auth.guard");
let InternalController = class InternalController {
    events;
    queue;
    prisma;
    constructor(events, queue, prisma) {
        this.events = events;
        this.queue = queue;
        this.prisma = prisma;
    }
    inboundComment(dto) {
        return this.accept(dto.source, dto);
    }
    inboundChatwoot(dto) {
        return this.accept(client_1.IntegrationSource.CHATWOOT, dto);
    }
    async heartbeat(dto) {
        const data = {
            lastEventAt: dto.lastEventAt ? new Date(dto.lastEventAt) : undefined,
            lastError: dto.lastError ?? null,
            credentialExpiresAt: dto.credentialExpiresAt
                ? new Date(dto.credentialExpiresAt)
                : undefined,
            meta: dto.meta ?? undefined,
            reportedAt: new Date(),
        };
        await this.prisma.integrationStatus.upsert({
            where: { source: dto.source },
            create: { source: dto.source, ...data },
            update: data,
        });
        return { ok: true };
    }
    async accept(source, dto) {
        const { event, isNew } = await this.events.record({
            source,
            eventId: dto.eventId,
            type: dto.type,
            data: dto.data,
            occurredAt: dto.occurredAt,
        });
        if (isNew)
            await this.queue.enqueue(event);
        return { accepted: true, duplicate: !isNew, id: event.id };
    }
};
exports.InternalController = InternalController;
__decorate([
    (0, common_1.Post)('inbound/comment'),
    (0, common_1.HttpCode)(202),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [inbound_event_dto_1.InboundCommentDto]),
    __metadata("design:returntype", void 0)
], InternalController.prototype, "inboundComment", null);
__decorate([
    (0, common_1.Post)('inbound/chatwoot'),
    (0, common_1.HttpCode)(202),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [inbound_event_dto_1.InboundEventDto]),
    __metadata("design:returntype", void 0)
], InternalController.prototype, "inboundChatwoot", null);
__decorate([
    (0, common_1.Post)('integrations/heartbeat'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [inbound_event_dto_1.HeartbeatDto]),
    __metadata("design:returntype", Promise)
], InternalController.prototype, "heartbeat", null);
exports.InternalController = InternalController = __decorate([
    (0, common_1.Controller)('internal'),
    (0, common_1.UseGuards)(internal_auth_guard_1.InternalAuthGuard),
    __metadata("design:paramtypes", [integration_events_service_1.IntegrationEventsService,
        inbound_queue_service_1.InboundQueueService,
        prisma_service_1.PrismaService])
], InternalController);
//# sourceMappingURL=internal.controller.js.map