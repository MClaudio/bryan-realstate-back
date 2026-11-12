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
exports.RecommendationsService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const client_criteria_service_1 = require("./client-criteria.service");
const match_engine_service_1 = require("./match-engine.service");
const LEVEL_ORDER = { ALTO: 0, MEDIO: 1, BAJO: 2 };
const TO_INTEREST_LEVEL = {
    ALTO: client_1.InterestLevel.Alto,
    MEDIO: client_1.InterestLevel.Medio,
    BAJO: client_1.InterestLevel.Bajo,
};
const sortMatches = (items) => [...items].sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || b.score - a.score);
const matchFields = {
    level: true,
    score: true,
    matched: true,
    unconfirmed: true,
    explanation: true,
    calculatedAt: true,
};
let RecommendationsService = class RecommendationsService {
    prisma;
    criteriaService;
    matchEngine;
    constructor(prisma, criteriaService, matchEngine) {
        this.prisma = prisma;
        this.criteriaService = criteriaService;
        this.matchEngine = matchEngine;
    }
    async assertProperty(propertyId) {
        const property = await this.prisma.property.findFirst({
            where: { id: propertyId, deletedAt: null },
            select: { id: true },
        });
        if (!property)
            throw new common_1.NotFoundException('Propiedad no encontrada');
    }
    async listForProperty(propertyId) {
        await this.assertProperty(propertyId);
        const [matches, feedback, interested] = await Promise.all([
            this.prisma.propertyMatch.findMany({
                where: { propertyId },
                select: {
                    ...matchFields,
                    client: {
                        select: {
                            id: true,
                            firstName: true,
                            lastName: true,
                            phone: true,
                            interestDescription: true,
                            notes: true,
                        },
                    },
                },
            }),
            this.prisma.recommendationFeedback.findMany({
                where: { propertyId, deletedAt: null },
                select: {
                    clientId: true,
                    rating: true,
                    reason: true,
                    comment: true,
                    createdAt: true,
                    client: {
                        select: { id: true, firstName: true, lastName: true, phone: true },
                    },
                },
                orderBy: { createdAt: 'desc' },
            }),
            this.prisma.propertyInterest.findMany({
                where: { propertyId },
                select: { clientId: true },
            }),
        ]);
        const liked = new Set(feedback
            .filter((f) => f.rating === client_1.FeedbackRating.like)
            .map((f) => f.clientId));
        const interestedIds = new Set(interested.map((i) => i.clientId));
        return {
            matches: sortMatches(matches).map((m) => ({
                ...m,
                liked: liked.has(m.client.id),
                alreadyInterested: interestedIds.has(m.client.id),
            })),
            discarded: feedback.filter((f) => f.rating === client_1.FeedbackRating.dislike),
        };
    }
    async recomputeProperty(propertyId) {
        await this.assertProperty(propertyId);
        const summary = await this.matchEngine.recomputeProperty(propertyId);
        return { summary, ...(await this.listForProperty(propertyId)) };
    }
    async listForClient(clientId) {
        const matches = await this.prisma.propertyMatch.findMany({
            where: { clientId },
            select: {
                ...matchFields,
                property: {
                    select: {
                        id: true,
                        code: true,
                        propertyType: true,
                        referenceSector: true,
                        price: true,
                        landArea: true,
                        constructionArea: true,
                        city: { select: { name: true } },
                    },
                },
            },
        });
        return sortMatches(matches);
    }
    async getCriteria(clientId) {
        return this.criteriaService.getForClient(clientId);
    }
    async refreshClient(clientId) {
        const client = await this.prisma.client.findUnique({
            where: { id: clientId },
            select: { id: true },
        });
        if (!client)
            throw new common_1.NotFoundException('Cliente no encontrado');
        const extraction = await this.criteriaService.extractClients([clientId], {
            force: true,
        });
        const summary = await this.matchEngine.recomputeClient(clientId);
        return {
            extraction,
            summary,
            criteria: await this.criteriaService.getForClient(clientId),
            matches: await this.listForClient(clientId),
        };
    }
    async rate(propertyId, clientId, dto, userId) {
        if (dto.rating === client_1.FeedbackRating.dislike && !dto.reason)
            throw new common_1.BadRequestException('Indica el motivo del dislike');
        const [match, property, client] = await Promise.all([
            this.prisma.propertyMatch.findUnique({
                where: { propertyId_clientId: { propertyId, clientId } },
            }),
            this.prisma.property.findUnique({
                where: { id: propertyId },
                select: match_engine_service_1.propertyMatchSelect,
            }),
            this.prisma.client.findUnique({
                where: { id: clientId },
                select: { interestDescription: true, notes: true },
            }),
        ]);
        if (!property || !client)
            throw new common_1.NotFoundException('Propiedad o cliente no encontrado');
        const author = userId
            ? await this.prisma.user.findUnique({
                where: { id: userId },
                select: { id: true },
            })
            : null;
        const clientInterest = [client.interestDescription, client.notes]
            .map((t) => t?.trim())
            .filter(Boolean)
            .join(' | ');
        const summary = { ...(0, match_engine_service_1.toPropertyMatchData)(property), text: undefined };
        return this.prisma.$transaction(async (tx) => {
            await tx.recommendationFeedback.updateMany({
                where: { propertyId, clientId, deletedAt: null },
                data: { deletedAt: new Date() },
            });
            const feedback = await tx.recommendationFeedback.create({
                data: {
                    propertyId,
                    clientId,
                    userId: author?.id ?? null,
                    rating: dto.rating,
                    reason: dto.rating === client_1.FeedbackRating.dislike ? dto.reason : null,
                    comment: dto.comment?.trim() || null,
                    interestLevel: match ? TO_INTEREST_LEVEL[match.level] : null,
                    aiReason: match?.explanation ?? null,
                    clientInterest: clientInterest || null,
                    propertySummary: summary,
                },
            });
            if (dto.rating === client_1.FeedbackRating.dislike)
                await tx.propertyMatch.deleteMany({ where: { propertyId, clientId } });
            return { feedback, removed: dto.rating === client_1.FeedbackRating.dislike };
        });
    }
    async clearRating(propertyId, clientId) {
        const { count } = await this.prisma.recommendationFeedback.updateMany({
            where: { propertyId, clientId, deletedAt: null },
            data: { deletedAt: new Date() },
        });
        if (count === 0)
            throw new common_1.NotFoundException('No hay una calificación activa para este cliente');
        await this.matchEngine.recomputeProperty(propertyId);
        return { cleared: count };
    }
    async registerInterest(propertyId, clientId) {
        const match = await this.prisma.propertyMatch.findUnique({
            where: { propertyId_clientId: { propertyId, clientId } },
        });
        if (!match)
            throw new common_1.NotFoundException('La recomendación ya no existe');
        const existing = await this.prisma.propertyInterest.findFirst({
            where: { propertyId, clientId },
        });
        if (existing)
            return existing;
        return this.prisma.propertyInterest.create({
            data: {
                propertyId,
                clientId,
                interestDate: new Date(),
                interestLevel: TO_INTEREST_LEVEL[match.level],
                notes: match.explanation,
                source: client_1.InterestSource.manual,
            },
        });
    }
};
exports.RecommendationsService = RecommendationsService;
exports.RecommendationsService = RecommendationsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        client_criteria_service_1.ClientCriteriaService,
        match_engine_service_1.MatchEngineService])
], RecommendationsService);
//# sourceMappingURL=recommendations.service.js.map