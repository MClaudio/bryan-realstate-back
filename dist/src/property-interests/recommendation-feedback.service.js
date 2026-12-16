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
exports.RecommendationFeedbackService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const feedbackSelect = {
    id: true,
    propertyId: true,
    clientId: true,
    rating: true,
    reason: true,
    comment: true,
    interestLevel: true,
    aiReason: true,
    createdAt: true,
    client: {
        select: { id: true, firstName: true, lastName: true, phone: true },
    },
};
let RecommendationFeedbackService = class RecommendationFeedbackService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async clear(propertyId, clientId) {
        const { count } = await this.prisma.recommendationFeedback.updateMany({
            where: { propertyId, clientId, deletedAt: null },
            data: { deletedAt: new Date() },
        });
        if (count === 0)
            throw new common_1.NotFoundException('No hay una calificación activa para este cliente');
        return { cleared: count };
    }
    getActiveForProperty(propertyId) {
        return this.prisma.recommendationFeedback.findMany({
            where: { propertyId, deletedAt: null },
            orderBy: { createdAt: 'desc' },
            select: feedbackSelect,
        });
    }
};
exports.RecommendationFeedbackService = RecommendationFeedbackService;
exports.RecommendationFeedbackService = RecommendationFeedbackService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], RecommendationFeedbackService);
//# sourceMappingURL=recommendation-feedback.service.js.map