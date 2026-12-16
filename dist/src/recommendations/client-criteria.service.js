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
var ClientCriteriaService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ClientCriteriaService = exports.criteriaFromRow = exports.sanitizeCriteria = exports.mergeAiCriteria = exports.criteriaHashOf = exports.sourceHashOf = exports.PARSER_VERSION = void 0;
const common_1 = require("@nestjs/common");
const node_crypto_1 = require("node:crypto");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const client_criteria_ai_service_1 = require("../ai/client-criteria-ai.service");
const text_guards_1 = require("../ai/utils/text-guards");
const criteria_parser_1 = require("./criteria-parser");
const text_utils_1 = require("./text-utils");
exports.PARSER_VERSION = 'parser-v3';
const sha = (value) => (0, node_crypto_1.createHash)('sha256').update(value).digest('hex').slice(0, 16);
const PROPERTY_TYPES = new Set(Object.values(client_1.PropertyType));
const TOPOGRAPHIES = new Set(Object.values(client_1.Topography));
const ZONES = new Set(Object.values(client_1.Zone));
const INTENTS = new Set(Object.values(client_1.CriteriaIntent));
const SERVICES = new Set([
    'agua',
    'luz',
    'alcantarillado',
    'riego',
    'internet',
    'telefono',
]);
const USES = new Set([
    'vivienda',
    'agricola',
    'inversion',
    'comercial',
    'recreacion',
]);
const FEATURES = new Set([
    'dormitorios',
    'banos',
    'jardin',
    'parqueadero',
    'frutales',
    'vista',
    'piscina',
    'departamentos',
    'local comercial',
    'acceso vial',
]);
const stringList = (value) => Array.isArray(value)
    ? value
        .filter((v) => typeof v === 'string' && v.trim() !== '')
        .map((v) => v.trim())
    : [];
const sourceHashOf = (interest, notes) => sha(`${(0, text_utils_1.normalizeText)(interest)}|${(0, text_utils_1.normalizeText)(notes)}`);
exports.sourceHashOf = sourceHashOf;
const criteriaHashOf = (criteria) => {
    const sorted = Object.fromEntries(Object.entries(criteria)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [
        k,
        Array.isArray(v) ? [...v].map(String).sort() : v,
    ]));
    return sha(JSON.stringify(sorted));
};
exports.criteriaHashOf = criteriaHashOf;
const mergeAiCriteria = (raw, rules, text, context) => {
    const base = rules.criteria;
    const rejected = [];
    const cityByNorm = new Map(context.cities.map((c) => [(0, text_utils_1.normalizeText)(c), c]));
    const cities = (value) => [
        ...new Set(stringList(value)
            .map((c) => cityByNorm.get((0, text_utils_1.normalizeText)(c)))
            .filter((c) => Boolean(c))),
    ];
    const allowed = new Set([
        ...rules.knownNumbers,
        ...(0, text_guards_1.toNumbers)(text).map(Number),
    ]);
    const number = (field, value, fallback) => {
        if (value === null || value === undefined)
            return null;
        const n = Number(value);
        if (!Number.isFinite(n) || n <= 0)
            return null;
        if (allowed.has(Math.round(n)))
            return Math.round(n);
        rejected.push(`${field}=${n}`);
        return fallback;
    };
    const minutes = Number(raw.max_minutes_center);
    const criteria = {
        intent: INTENTS.has(String(raw.intent))
            ? raw.intent
            : base.intent,
        acceptedTypes: stringList(raw.accepted_types).filter((t) => PROPERTY_TYPES.has(t)),
        genericType: raw.generic_type === true,
        acceptedCities: cities(raw.accepted_cities),
        excludedCities: cities(raw.excluded_cities),
        acceptedSectors: stringList(raw.accepted_sectors)
            .filter((s) => s.length <= 60)
            .slice(0, 6),
        maxMinutesCenter: Number.isInteger(minutes) &&
            minutes > 0 &&
            minutes <= 180 &&
            (0, text_guards_1.toNumbers)(text).includes(String(minutes))
            ? minutes
            : base.maxMinutesCenter,
        nearCenter: raw.near_center === true,
        minLandM2: number('min_land_m2', raw.min_land_m2, base.minLandM2),
        maxLandM2: number('max_land_m2', raw.max_land_m2, base.maxLandM2),
        minConstructionM2: number('min_construction_m2', raw.min_construction_m2, base.minConstructionM2),
        minBudgetUsd: number('min_budget_usd', raw.min_budget_usd, base.minBudgetUsd),
        maxBudgetUsd: number('max_budget_usd', raw.max_budget_usd, base.maxBudgetUsd),
        topographies: stringList(raw.topographies).filter((t) => TOPOGRAPHIES.has(t)),
        zones: stringList(raw.zones).filter((z) => ZONES.has(z)),
        requiredServices: stringList(raw.required_services).filter((s) => SERVICES.has(s)),
        uses: stringList(raw.uses).filter((u) => USES.has(u)),
        wantedFeatures: stringList(raw.wanted_features).filter((f) => FEATURES.has(f)),
    };
    if (criteria.acceptedTypes.length > 0)
        criteria.genericType = false;
    return { criteria, rejected };
};
exports.mergeAiCriteria = mergeAiCriteria;
const sanitizeCriteria = (criteria) => {
    const amount = (v) => v !== null && Number.isFinite(v) && v > 0 && v < 1_000_000_000 ? v : null;
    const minutes = criteria.maxMinutesCenter;
    return {
        ...criteria,
        minLandM2: amount(criteria.minLandM2),
        maxLandM2: amount(criteria.maxLandM2),
        minConstructionM2: amount(criteria.minConstructionM2),
        minBudgetUsd: amount(criteria.minBudgetUsd),
        maxBudgetUsd: amount(criteria.maxBudgetUsd),
        maxMinutesCenter: minutes !== null &&
            Number.isInteger(minutes) &&
            minutes > 0 &&
            minutes <= 600
            ? minutes
            : null,
    };
};
exports.sanitizeCriteria = sanitizeCriteria;
const criteriaFromRow = (row) => {
    const num = (v) => (v === null ? null : Number(v));
    return {
        intent: row.intent,
        acceptedTypes: row.acceptedTypes,
        genericType: row.genericType,
        acceptedCities: row.acceptedCities,
        excludedCities: row.excludedCities,
        acceptedSectors: row.acceptedSectors,
        maxMinutesCenter: row.maxMinutesCenter,
        nearCenter: row.nearCenter,
        minLandM2: num(row.minLandM2),
        maxLandM2: num(row.maxLandM2),
        minConstructionM2: num(row.minConstructionM2),
        minBudgetUsd: num(row.minBudgetUsd),
        maxBudgetUsd: num(row.maxBudgetUsd),
        topographies: row.topographies,
        zones: row.zones,
        requiredServices: row.requiredServices,
        uses: row.uses,
        wantedFeatures: row.wantedFeatures,
    };
};
exports.criteriaFromRow = criteriaFromRow;
let ClientCriteriaService = ClientCriteriaService_1 = class ClientCriteriaService {
    prisma;
    ai;
    logger = new common_1.Logger(ClientCriteriaService_1.name);
    contextCache = null;
    constructor(prisma, ai) {
        this.prisma = prisma;
        this.ai = ai;
    }
    extractorVersion() {
        return sha(`${exports.PARSER_VERSION}|${this.ai.promptSignature()}`);
    }
    async getContext() {
        if (this.contextCache && this.contextCache.expiresAt > Date.now())
            return this.contextCache.value;
        const [cities, sectors] = await Promise.all([
            this.prisma.city.findMany({
                select: { name: true },
                orderBy: { name: 'asc' },
            }),
            this.prisma.property.findMany({
                where: { deletedAt: null, referenceSector: { not: null } },
                select: { referenceSector: true },
                distinct: ['referenceSector'],
            }),
        ]);
        const value = {
            cities: cities.map((c) => c.name),
            sectors: [
                ...new Set(sectors
                    .map((s) => s.referenceSector?.trim() ?? '')
                    .filter((s) => s.length >= 4 && s.length <= 40)),
            ],
        };
        this.contextCache = { value, expiresAt: Date.now() + 10 * 60_000 };
        return value;
    }
    clientSelect = {
        id: true,
        interestDescription: true,
        notes: true,
        criteria: {
            select: { sourceHash: true, extractorVersion: true, criteriaHash: true },
        },
    };
    async findClientsNeedingExtraction() {
        const version = this.extractorVersion();
        const clients = await this.prisma.client.findMany({
            select: this.clientSelect,
        });
        return clients
            .filter((c) => this.needsExtraction(c, version))
            .map((c) => c.id);
    }
    needsExtraction(client, version) {
        const hasText = Boolean((0, text_utils_1.normalizeText)(client.interestDescription) || (0, text_utils_1.normalizeText)(client.notes));
        if (!hasText)
            return client.criteria !== null;
        if (!client.criteria)
            return true;
        return (client.criteria.sourceHash !==
            (0, exports.sourceHashOf)(client.interestDescription, client.notes) ||
            client.criteria.extractorVersion !== version);
    }
    async extractClients(clientIds, options = {}) {
        const summary = {
            extracted: 0,
            byRules: 0,
            byAi: 0,
            aiCalls: 0,
            aiFailed: 0,
            cleared: 0,
            errors: 0,
            changedClientIds: [],
        };
        if (clientIds.length === 0)
            return summary;
        const version = this.extractorVersion();
        const context = await this.getContext();
        const clients = await this.prisma.client.findMany({
            where: { id: { in: clientIds } },
            select: this.clientSelect,
        });
        const pending = [];
        for (const client of clients) {
            if (!options.force && !this.needsExtraction(client, version))
                continue;
            const text = [client.interestDescription, client.notes]
                .map((t) => t?.trim())
                .filter(Boolean)
                .join('. ');
            if (!(0, text_utils_1.normalizeText)(text)) {
                await this.prisma.$transaction([
                    this.prisma.propertyMatch.deleteMany({
                        where: { clientId: client.id },
                    }),
                    this.prisma.clientCriteria.deleteMany({
                        where: { clientId: client.id },
                    }),
                ]);
                summary.cleared += 1;
                continue;
            }
            pending.push({
                client,
                text,
                rules: (0, criteria_parser_1.parseClientCriteria)(client.interestDescription, client.notes, context),
            });
        }
        const needAi = pending.filter((p) => p.rules.ambiguities.length > 0);
        let aiItems = new Map();
        if (needAi.length > 0 && this.ai.isEnabled()) {
            const result = await this.ai.extract(needAi.map((p) => ({
                id: p.client.id,
                texto: p.text.slice(0, 600),
                reglas: p.rules.criteria,
                dudas: p.rules.ambiguities,
            })), context);
            if (result.ok) {
                aiItems = result.items;
                summary.aiCalls = result.calls;
            }
            else {
                summary.aiFailed = needAi.length;
            }
        }
        for (const { client, text, rules } of pending) {
            try {
                const raw = aiItems.get(client.id);
                let criteria = rules.criteria;
                let method = 'rules';
                let aiNotes = rules.ambiguities.length > 0
                    ? `Dudas sin IA: ${rules.ambiguities.join('; ')}`
                    : null;
                if (raw) {
                    const merged = (0, exports.mergeAiCriteria)(raw, rules, text, context);
                    criteria = merged.criteria;
                    method = 'ai';
                    aiNotes =
                        [
                            typeof raw.notes === 'string' ? raw.notes.trim() : '',
                            merged.rejected.length > 0
                                ? `Cifras descartadas: ${merged.rejected.join(', ')}`
                                : '',
                        ]
                            .filter(Boolean)
                            .join(' | ') || null;
                    if (merged.rejected.length > 0)
                        this.logger.warn(`Criterios IA de ${client.id}: cifras que no están en el texto descartadas (${merged.rejected.join(', ')})`);
                }
                criteria = (0, exports.sanitizeCriteria)(criteria);
                const criteriaHash = (0, exports.criteriaHashOf)(criteria);
                const data = {
                    ...criteria,
                    method,
                    extractorVersion: version,
                    sourceHash: (0, exports.sourceHashOf)(client.interestDescription, client.notes),
                    criteriaHash,
                    aiNotes,
                    extractedAt: new Date(),
                };
                await this.prisma.clientCriteria.upsert({
                    where: { clientId: client.id },
                    create: { clientId: client.id, ...data },
                    update: data,
                });
                summary.extracted += 1;
                if (method === 'ai')
                    summary.byAi += 1;
                else
                    summary.byRules += 1;
                if (client.criteria?.criteriaHash !== criteriaHash)
                    summary.changedClientIds.push(client.id);
            }
            catch (error) {
                summary.errors += 1;
                this.logger.warn(`No se pudieron guardar los criterios del cliente ${client.id}: ${error instanceof Error ? error.message : String(error)}`);
            }
        }
        if (summary.extracted > 0 || summary.cleared > 0)
            this.logger.log(`Criterios: ${summary.extracted} extraído(s) (${summary.byRules} por reglas, ${summary.byAi} con IA en ${summary.aiCalls} llamada(s)), ${summary.cleared} sin interés, ${summary.errors} con error`);
        return summary;
    }
    async getForClient(clientId) {
        return this.prisma.clientCriteria.findUnique({ where: { clientId } });
    }
};
exports.ClientCriteriaService = ClientCriteriaService;
exports.ClientCriteriaService = ClientCriteriaService = ClientCriteriaService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        client_criteria_ai_service_1.ClientCriteriaAiService])
], ClientCriteriaService);
//# sourceMappingURL=client-criteria.service.js.map