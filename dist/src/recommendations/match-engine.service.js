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
var MatchEngineService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.MatchEngineService = exports.clientMatchHash = exports.propertyMatchHash = exports.toPropertyMatchData = exports.propertyMatchSelect = void 0;
const common_1 = require("@nestjs/common");
const node_crypto_1 = require("node:crypto");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const client_criteria_service_1 = require("./client-criteria.service");
const criteria_parser_1 = require("./criteria-parser");
const text_utils_1 = require("./text-utils");
const match_rules_1 = require("./match-rules");
const sha = (value) => (0, node_crypto_1.createHash)('sha256').update(value).digest('hex').slice(0, 16);
exports.propertyMatchSelect = {
    id: true,
    status: true,
    deletedAt: true,
    propertyType: true,
    referenceSector: true,
    address: true,
    landArea: true,
    constructionArea: true,
    topography: true,
    zone: true,
    basicServices: true,
    hasBasicServices: true,
    cityTime: true,
    price: true,
    features: true,
    observations: true,
    recommendationHash: true,
    advisorId: true,
    code: true,
    city: { select: { name: true } },
};
const minutesToCenterInText = (text) => {
    const m = /\ba\s+(\d{1,3})\s*(?:min\b|minutos?)\s+(?:del|al)\s+centro\b/.exec(text);
    return m ? Number(m[1]) : null;
};
const positive = (value) => {
    if (value === null || value === undefined)
        return null;
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : null;
};
const toPropertyMatchData = (row) => {
    const text = [row.features, row.observations, row.address]
        .filter(Boolean)
        .join('. ');
    return {
        id: row.id,
        type: row.propertyType,
        city: row.city?.name ?? null,
        sector: row.referenceSector?.trim() || null,
        landArea: positive(row.landArea) ?? (0, criteria_parser_1.firstAreaInText)((0, text_utils_1.normalizeText)(text)),
        constructionArea: positive(row.constructionArea),
        topography: row.topography ?? null,
        zone: row.zone ?? null,
        services: (0, match_rules_1.normalizePropertyServices)(row.hasBasicServices ? row.basicServices : [], text),
        cityTime: positive(row.cityTime) ?? minutesToCenterInText((0, text_utils_1.normalizeText)(text)),
        price: positive(row.price),
        text,
    };
};
exports.toPropertyMatchData = toPropertyMatchData;
const propertyMatchHash = (data) => `${sha(JSON.stringify(data))}:${match_rules_1.MATCH_RULES_VERSION}`;
exports.propertyMatchHash = propertyMatchHash;
const clientMatchHash = (criteriaHash) => `${criteriaHash}:${match_rules_1.MATCH_RULES_VERSION}`;
exports.clientMatchHash = clientMatchHash;
const emptySummary = () => ({
    created: 0,
    updated: 0,
    deleted: 0,
    total: 0,
    newAlto: [],
});
let MatchEngineService = MatchEngineService_1 = class MatchEngineService {
    prisma;
    logger = new common_1.Logger(MatchEngineService_1.name);
    constructor(prisma) {
        this.prisma = prisma;
    }
    async recomputeProperty(propertyId, options = {}) {
        const row = await this.prisma.property.findUnique({
            where: { id: propertyId },
            select: exports.propertyMatchSelect,
        });
        if (!row || row.deletedAt || row.status !== client_1.PropertyStatus.Nuevo) {
            const { count } = await this.prisma.propertyMatch.deleteMany({
                where: { propertyId },
            });
            return { ...emptySummary(), deleted: count };
        }
        const data = (0, exports.toPropertyMatchData)(row);
        if (options.onlyIfChanged &&
            row.recommendationHash === (0, exports.propertyMatchHash)(data))
            return emptySummary();
        const and = [
            { OR: [{ acceptedTypes: { has: data.type } }, { genericType: true }] },
            data.city
                ? {
                    OR: [
                        { acceptedCities: { isEmpty: true } },
                        { acceptedCities: { has: data.city } },
                    ],
                }
                : { acceptedCities: { isEmpty: true } },
        ];
        if (data.city)
            and.push({ NOT: { excludedCities: { has: data.city } } });
        if (data.price !== null)
            and.push({
                OR: [{ maxBudgetUsd: null }, { maxBudgetUsd: { gte: data.price } }],
            });
        if (data.landArea !== null && data.type !== 'Departamento')
            and.push({
                OR: [
                    { minLandM2: null },
                    { minLandM2: { lte: data.landArea / match_rules_1.AREA_TOLERANCE } },
                ],
            });
        const candidates = await this.prisma.clientCriteria.findMany({
            where: {
                intent: 'COMPRA',
                AND: and,
                client: {
                    recommendationFeedback: {
                        none: {
                            propertyId,
                            rating: client_1.FeedbackRating.dislike,
                            deletedAt: null,
                        },
                    },
                },
            },
        });
        if (candidates.length === 0 &&
            (await this.prisma.clientCriteria.count()) === 0) {
            this.logger.warn('Ningún cliente tiene criterios leídos todavía: ejecuta POST /recommendations/sync (o espera la sincronización al arrancar / el cron).');
        }
        const results = new Map();
        for (const criteria of candidates) {
            const result = (0, match_rules_1.evaluateMatch)(data, (0, client_criteria_service_1.criteriaFromRow)(criteria));
            if (result)
                results.set(criteria.clientId, {
                    result,
                    clientVersion: criteria.criteriaHash,
                });
        }
        const propertyVersion = (0, exports.propertyMatchHash)(data);
        const summary = await this.save({ propertyId }, [...results].map(([clientId, r]) => ({ propertyId, clientId, ...r })), propertyVersion, (m) => m.clientId);
        await this.prisma.property.update({
            where: { id: propertyId },
            data: {
                recommendationHash: propertyVersion,
                recommendationRunAt: new Date(),
            },
            select: { id: true },
        });
        this.logger.log(`Matches de ${row.code}: ${summary.total} (${summary.created} nuevos, ${summary.updated} actualizados, ${summary.deleted} quitados)`);
        return summary;
    }
    async recomputeClient(clientId) {
        const criteriaRow = await this.prisma.clientCriteria.findUnique({
            where: { clientId },
        });
        if (!criteriaRow || criteriaRow.intent !== 'COMPRA') {
            const { count } = await this.prisma.propertyMatch.deleteMany({
                where: { clientId },
            });
            if (criteriaRow)
                await this.prisma.clientCriteria.update({
                    where: { clientId },
                    data: { matchedHash: (0, exports.clientMatchHash)(criteriaRow.criteriaHash) },
                });
            return { ...emptySummary(), deleted: count };
        }
        const criteria = (0, client_criteria_service_1.criteriaFromRow)(criteriaRow);
        const where = {
            status: client_1.PropertyStatus.Nuevo,
            deletedAt: null,
            recommendationFeedback: {
                none: { clientId, rating: client_1.FeedbackRating.dislike, deletedAt: null },
            },
        };
        if (!criteria.genericType && criteria.acceptedTypes.length > 0)
            where.propertyType = { in: criteria.acceptedTypes };
        const cityFilter = {};
        if (criteria.acceptedCities.length > 0)
            cityFilter.name = { in: criteria.acceptedCities };
        if (criteria.excludedCities.length > 0)
            cityFilter.AND = [{ name: { notIn: criteria.excludedCities } }];
        if (Object.keys(cityFilter).length > 0)
            where.city = cityFilter;
        if (criteria.maxBudgetUsd !== null)
            where.price = { lte: criteria.maxBudgetUsd };
        const rows = await this.prisma.property.findMany({
            where,
            select: exports.propertyMatchSelect,
        });
        const clientVersion = criteriaRow.criteriaHash;
        const matches = [];
        for (const row of rows) {
            const data = (0, exports.toPropertyMatchData)(row);
            const result = (0, match_rules_1.evaluateMatch)(data, criteria);
            if (result)
                matches.push({
                    propertyId: row.id,
                    clientId,
                    result,
                    clientVersion,
                    propertyVersion: (0, exports.propertyMatchHash)(data),
                });
        }
        const summary = await this.save({ clientId }, matches, null, (m) => m.propertyId);
        await this.prisma.clientCriteria.update({
            where: { clientId },
            data: { matchedHash: (0, exports.clientMatchHash)(criteriaRow.criteriaHash) },
        });
        return summary;
    }
    async save(scope, items, propertyVersion, keyOf) {
        const summary = emptySummary();
        summary.total = items.length;
        const existing = await this.prisma.propertyMatch.findMany({ where: scope });
        const existingByKey = new Map(existing.map((m) => [keyOf(m), m]));
        const wanted = new Set(items.map(keyOf));
        const toCreate = [];
        const toUpdate = [];
        for (const item of items) {
            const prev = existingByKey.get(keyOf(item));
            const data = {
                level: item.result.level,
                score: item.result.score,
                matched: item.result.matched,
                unconfirmed: item.result.unconfirmed,
                explanation: item.result.explanation,
                propertyVersion: item.propertyVersion ?? propertyVersion ?? '',
                clientVersion: item.clientVersion,
                rulesVersion: match_rules_1.MATCH_RULES_VERSION,
            };
            if (!prev) {
                toCreate.push({
                    propertyId: item.propertyId,
                    clientId: item.clientId,
                    ...data,
                });
                if (data.level === 'ALTO')
                    summary.newAlto.push(keyOf(item));
                continue;
            }
            const changed = prev.level !== data.level ||
                prev.score !== data.score ||
                prev.explanation !== data.explanation ||
                prev.propertyVersion !== data.propertyVersion ||
                prev.clientVersion !== data.clientVersion ||
                prev.rulesVersion !== data.rulesVersion;
            if (changed) {
                toUpdate.push({
                    propertyId: item.propertyId,
                    clientId: item.clientId,
                    data: { ...data, calculatedAt: new Date() },
                });
                if (data.level === 'ALTO' && prev.level !== 'ALTO')
                    summary.newAlto.push(keyOf(item));
            }
        }
        const toDelete = existing.filter((m) => !wanted.has(keyOf(m)));
        await this.prisma.$transaction(async (tx) => {
            if (toDelete.length > 0)
                await tx.propertyMatch.deleteMany({
                    where: {
                        OR: toDelete.map((m) => ({
                            propertyId: m.propertyId,
                            clientId: m.clientId,
                        })),
                    },
                });
            if (toCreate.length > 0)
                await tx.propertyMatch.createMany({
                    data: toCreate,
                    skipDuplicates: true,
                });
            for (const u of toUpdate)
                await tx.propertyMatch.update({
                    where: {
                        propertyId_clientId: {
                            propertyId: u.propertyId,
                            clientId: u.clientId,
                        },
                    },
                    data: u.data,
                });
        }, { timeout: 60_000 });
        summary.created = toCreate.length;
        summary.updated = toUpdate.length;
        summary.deleted = toDelete.length;
        return summary;
    }
    async findPropertiesToRecompute() {
        const rows = await this.prisma.property.findMany({
            where: { deletedAt: null, status: client_1.PropertyStatus.Nuevo },
            select: exports.propertyMatchSelect,
        });
        const stale = rows
            .filter((row) => row.recommendationHash !==
            (0, exports.propertyMatchHash)((0, exports.toPropertyMatchData)(row)))
            .map((row) => row.id);
        const orphan = await this.prisma.propertyMatch.findMany({
            where: {
                property: {
                    OR: [
                        { deletedAt: { not: null } },
                        { status: { not: client_1.PropertyStatus.Nuevo } },
                    ],
                },
            },
            select: { propertyId: true },
            distinct: ['propertyId'],
        });
        return [...new Set([...stale, ...orphan.map((o) => o.propertyId)])];
    }
    async findClientsToRecompute() {
        const rows = await this.prisma.clientCriteria.findMany({
            select: { clientId: true, criteriaHash: true, matchedHash: true },
        });
        return rows
            .filter((r) => r.matchedHash !== (0, exports.clientMatchHash)(r.criteriaHash))
            .map((r) => r.clientId);
    }
};
exports.MatchEngineService = MatchEngineService;
exports.MatchEngineService = MatchEngineService = MatchEngineService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], MatchEngineService);
//# sourceMappingURL=match-engine.service.js.map