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
Object.defineProperty(exports, "__esModule", { value: true });
exports.IntegrationEventsService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const sanitize_payload_1 = require("./sanitize-payload");
let IntegrationEventsService = class IntegrationEventsService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async record(input) {
        const payload = (0, sanitize_payload_1.sanitizePayload)({
            ...input.data,
            ...(input.occurredAt ? { occurredAt: input.occurredAt } : {}),
        });
        try {
            const event = await this.prisma.integrationEvent.create({
                data: {
                    source: input.source,
                    eventId: input.eventId,
                    type: input.type,
                    payload,
                },
            });
            return { event, isNew: true };
        }
        catch (error) {
            if (error instanceof client_1.Prisma.PrismaClientKnownRequestError &&
                error.code === 'P2002') {
                const event = await this.prisma.integrationEvent.findUniqueOrThrow({
                    where: {
                        source_eventId: { source: input.source, eventId: input.eventId },
                    },
                });
                return { event, isNew: false };
            }
            throw error;
        }
    }
    markProcessed(id, status = 'PROCESSED') {
        return this.prisma.integrationEvent.update({
            where: { id },
            data: { status, processedAt: new Date(), error: null },
        });
    }
    markFailed(id, error, final) {
        return this.prisma.integrationEvent.update({
            where: { id },
            data: {
                status: final ? 'DEAD' : 'FAILED',
                attempts: { increment: 1 },
                error: error.slice(0, 2000),
            },
        });
    }
    findById(id) {
        return this.prisma.integrationEvent.findUnique({ where: { id } });
    }
};
exports.IntegrationEventsService = IntegrationEventsService;
exports.IntegrationEventsService = IntegrationEventsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], IntegrationEventsService);
//# sourceMappingURL=integration-events.service.js.map