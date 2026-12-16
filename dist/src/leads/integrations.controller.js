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
exports.IntegrationsController = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const jwt_auth_guard_1 = require("../auth/jwt-auth.guard");
const permissions_guard_1 = require("../profiles/permissions.guard");
const require_permission_decorator_1 = require("../profiles/require-permission.decorator");
const prisma_service_1 = require("../prisma/prisma.service");
const inbound_queue_service_1 = require("../internal/inbound-queue.service");
let IntegrationsController = class IntegrationsController {
    prisma;
    queue;
    constructor(prisma, queue) {
        this.prisma = prisma;
        this.queue = queue;
    }
    async status() {
        const since = new Date(Date.now() - 24 * 3600_000);
        const [statuses, last24h, lastEvents, failed] = await Promise.all([
            this.prisma.integrationStatus.findMany(),
            this.prisma.integrationEvent.groupBy({ by: ['source', 'status'], where: { receivedAt: { gte: since } }, _count: { _all: true } }),
            this.prisma.integrationEvent.groupBy({ by: ['source'], _max: { receivedAt: true } }),
            this.prisma.integrationEvent.findMany({
                where: { status: { in: [client_1.IntegrationEventStatus.FAILED, client_1.IntegrationEventStatus.DEAD] } },
                orderBy: { receivedAt: 'desc' },
                take: 50,
                select: { id: true, source: true, type: true, status: true, attempts: true, error: true, receivedAt: true },
            }),
        ]);
        const sources = ['META', 'INSTAGRAM', 'WHATSAPP', 'TIKTOK', 'GOOGLE', 'CHATWOOT', 'EVOLUTION', 'N8N'];
        return {
            sources: sources.map((source) => {
                const st = statuses.find((s) => s.source === source);
                const rows = last24h.filter((r) => r.source === source);
                const count = (s) => rows.filter((r) => !s || s.includes(r.status)).reduce((a, r) => a + r._count._all, 0);
                return {
                    source,
                    lastEventAt: lastEvents.find((e) => e.source === source)?._max.receivedAt ?? st?.lastEventAt ?? null,
                    lastError: st?.lastError ?? null,
                    credentialExpiresAt: st?.credentialExpiresAt ?? null,
                    reportedAt: st?.reportedAt ?? null,
                    meta: st?.meta ?? null,
                    events24h: count(),
                    failed24h: count([client_1.IntegrationEventStatus.FAILED, client_1.IntegrationEventStatus.DEAD]),
                };
            }),
            failed,
        };
    }
    async retry(id) {
        const event = await this.prisma.integrationEvent.findUnique({ where: { id } });
        if (!event)
            throw new common_1.NotFoundException('Evento no encontrado');
        if (event.status !== client_1.IntegrationEventStatus.FAILED && event.status !== client_1.IntegrationEventStatus.DEAD) {
            throw new common_1.BadRequestException('Solo se reintentan eventos fallidos');
        }
        const updated = await this.prisma.integrationEvent.update({
            where: { id },
            data: { status: client_1.IntegrationEventStatus.RECEIVED, error: null },
        });
        const queued = await this.queue.retry(updated);
        if (!queued)
            throw new common_1.BadRequestException('La cola no está activa (LEAD_CAPTURE_ENABLED=false)');
        return { ok: true };
    }
};
exports.IntegrationsController = IntegrationsController;
__decorate([
    (0, common_1.Get)('status'),
    (0, require_permission_decorator_1.RequirePermission)('configuration', 'access'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], IntegrationsController.prototype, "status", null);
__decorate([
    (0, common_1.Post)('events/:id/retry'),
    (0, require_permission_decorator_1.RequirePermission)('configuration', 'edit'),
    __param(0, (0, common_1.Param)('id', new common_1.ParseUUIDPipe())),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], IntegrationsController.prototype, "retry", null);
exports.IntegrationsController = IntegrationsController = __decorate([
    (0, common_1.Controller)('integrations'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permissions_guard_1.PermissionsGuard),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        inbound_queue_service_1.InboundQueueService])
], IntegrationsController);
//# sourceMappingURL=integrations.controller.js.map