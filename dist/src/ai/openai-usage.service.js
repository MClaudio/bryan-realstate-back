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
var OpenAiUsageService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.OpenAiUsageService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const CACHE_TTL_MS = 10 * 60 * 1000;
const MIN_REFRESH_MS = 60 * 1000;
const MAX_PAGES = 20;
const COSTS_URL = 'https://api.openai.com/v1/organization/costs';
const SPEND_LIMIT_URL = 'https://api.openai.com/v1/organization/spend_limit';
const round2 = (value) => Math.round(value * 100) / 100;
const startOfUtcDay = (date) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
const costsErrorMessage = (status) => {
    if (status === 401)
        return 'La Admin Key de OpenAI no es válida';
    if (status === 403)
        return 'La Admin Key no tiene permiso para consultar costos';
    if (status === 429)
        return 'OpenAI limitó las consultas; se reintentará en unos minutos';
    return `OpenAI respondió con un error (${status})`;
};
let OpenAiUsageService = OpenAiUsageService_1 = class OpenAiUsageService {
    prisma;
    logger = new common_1.Logger(OpenAiUsageService_1.name);
    cache = null;
    generation = 0;
    lastMonth = null;
    spendLimitUnavailable = false;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async getSummary() {
        if (this.cache && this.cache.expiresAt > Date.now())
            return this.cache.value;
        const generation = this.generation;
        const value = await this.buildSummary();
        const ttl = value.error ? MIN_REFRESH_MS : CACHE_TTL_MS;
        if (generation === this.generation) {
            this.cache = { value, expiresAt: Date.now() + ttl, builtAt: Date.now() };
        }
        return value;
    }
    async refresh() {
        if (this.cache && Date.now() - this.cache.builtAt >= MIN_REFRESH_MS)
            this.invalidate();
        return this.getSummary();
    }
    async saveBalance(balanceUsd, userId) {
        const adminKey = this.adminKey();
        if (!adminKey) {
            throw new common_1.BadRequestException('Configura OPENAI_ADMIN_KEY en el backend para llevar el saldo');
        }
        const recordedAt = new Date();
        let dayBaselineUsd;
        try {
            dayBaselineUsd = await this.fetchCosts(adminKey, startOfUtcDay(recordedAt));
        }
        catch (error) {
            throw new common_1.ServiceUnavailableException(`No se guardó el saldo. ${this.describe(error)}`);
        }
        await this.prisma.openAiBalanceCheckpoint.create({
            data: {
                balanceUsd,
                dayBaselineUsd,
                recordedAt,
                recordedById: userId,
                lastSpentUsd: 0,
                lastSyncedAt: recordedAt,
            },
        });
        this.invalidate();
        return this.getSummary();
    }
    invalidate() {
        this.generation++;
        this.cache = null;
    }
    adminKey() {
        return process.env.OPENAI_ADMIN_KEY?.trim() || null;
    }
    describe(error) {
        if (!(error instanceof Error) || error.name === 'TypeError' || error.name === 'TimeoutError') {
            return 'No se pudo conectar con OpenAI';
        }
        return error.message;
    }
    async buildSummary() {
        const adminKey = this.adminKey();
        const now = new Date();
        const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
        const summary = {
            aiEnabled: Boolean(process.env.OPENAI_API_KEY?.trim()),
            billingAvailable: Boolean(adminKey),
            spentUsd: null,
            limitUsd: null,
            since,
            fetchedAt: now.toISOString(),
            error: null,
            balance: null,
        };
        const checkpoint = await this.prisma.openAiBalanceCheckpoint.findFirst({
            orderBy: { recordedAt: 'desc' },
        });
        if (adminKey) {
            try {
                const [spent, limitUsd] = await Promise.all([
                    this.fetchCosts(adminKey, new Date(since)),
                    this.fetchSpendLimit(adminKey),
                ]);
                summary.spentUsd = round2(spent);
                summary.limitUsd = limitUsd;
                this.lastMonth = { since, spentUsd: summary.spentUsd, fetchedAt: summary.fetchedAt };
            }
            catch (error) {
                summary.error = this.describe(error);
                this.logger.warn(`No se pudo consultar el gasto de OpenAI: ${summary.error}`);
                if (this.lastMonth?.since === since) {
                    summary.spentUsd = this.lastMonth.spentUsd;
                    summary.fetchedAt = this.lastMonth.fetchedAt;
                }
            }
        }
        if (checkpoint)
            summary.balance = await this.buildBalance(checkpoint, adminKey, now);
        return summary;
    }
    async buildBalance(checkpoint, adminKey, now) {
        let spent = Number(checkpoint.lastSpentUsd ?? 0);
        let syncedAt = checkpoint.lastSyncedAt ?? checkpoint.recordedAt;
        let stale = true;
        if (adminKey) {
            try {
                const total = await this.fetchCosts(adminKey, startOfUtcDay(checkpoint.recordedAt));
                spent = Math.max(0, total - Number(checkpoint.dayBaselineUsd));
                syncedAt = now;
                stale = false;
                await this.prisma.openAiBalanceCheckpoint.update({
                    where: { id: checkpoint.id },
                    data: { lastSpentUsd: spent, lastSyncedAt: now },
                });
            }
            catch (error) {
                this.logger.warn(`No se pudo actualizar el saldo de OpenAI: ${this.describe(error)}`);
            }
        }
        const recordedUsd = Number(checkpoint.balanceUsd);
        return {
            estimatedUsd: Math.max(0, round2(recordedUsd - spent)),
            recordedUsd,
            recordedAt: checkpoint.recordedAt.toISOString(),
            syncedAt: syncedAt.toISOString(),
            stale,
        };
    }
    async fetchCosts(adminKey, since) {
        const startTime = Math.floor(since.getTime() / 1000);
        let page = null;
        let total = 0;
        for (let i = 0; i < MAX_PAGES; i++) {
            const params = new URLSearchParams({
                start_time: String(startTime),
                bucket_width: '1d',
                limit: '180',
            });
            if (page)
                params.set('page', page);
            const res = await fetch(`${COSTS_URL}?${params.toString()}`, {
                headers: { Authorization: `Bearer ${adminKey}` },
                signal: AbortSignal.timeout(15_000),
            });
            if (!res.ok)
                throw new Error(costsErrorMessage(res.status));
            const json = (await res.json());
            for (const bucket of json.data ?? []) {
                for (const result of bucket.results ?? []) {
                    total += Number(result.amount?.value ?? 0);
                }
            }
            if (!json.has_more)
                return total;
            if (!json.next_page)
                break;
            page = json.next_page;
        }
        throw new Error('OpenAI devolvió el gasto incompleto');
    }
    async fetchSpendLimit(adminKey) {
        if (this.spendLimitUnavailable)
            return null;
        try {
            const res = await fetch(SPEND_LIMIT_URL, {
                headers: { Authorization: `Bearer ${adminKey}` },
                signal: AbortSignal.timeout(15_000),
            });
            if (!res.ok) {
                if ([401, 403, 404].includes(res.status))
                    this.spendLimitUnavailable = true;
                this.logger.debug(`Spend limit no disponible (${res.status})`);
                return null;
            }
            const json = (await res.json());
            const candidate = (Array.isArray(json.data) ? json.data[0] : (json.data ?? json));
            const cents = Number(candidate?.threshold_amount);
            return Number.isFinite(cents) && cents > 0 ? cents / 100 : null;
        }
        catch {
            return null;
        }
    }
};
exports.OpenAiUsageService = OpenAiUsageService;
exports.OpenAiUsageService = OpenAiUsageService = OpenAiUsageService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], OpenAiUsageService);
//# sourceMappingURL=openai-usage.service.js.map