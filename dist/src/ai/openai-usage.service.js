"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var OpenAiUsageService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.OpenAiUsageService = void 0;
const common_1 = require("@nestjs/common");
const CACHE_TTL_MS = 10 * 60 * 1000;
const COSTS_URL = 'https://api.openai.com/v1/organization/costs';
const SPEND_LIMIT_URL = 'https://api.openai.com/v1/organization/spend_limit';
let OpenAiUsageService = OpenAiUsageService_1 = class OpenAiUsageService {
    logger = new common_1.Logger(OpenAiUsageService_1.name);
    cache = null;
    async getSummary() {
        if (this.cache && this.cache.expiresAt > Date.now())
            return this.cache.value;
        const value = await this.buildSummary();
        const ttl = value.error ? 60_000 : CACHE_TTL_MS;
        this.cache = { value, expiresAt: Date.now() + ttl };
        return value;
    }
    async buildSummary() {
        const aiEnabled = Boolean(process.env.OPENAI_API_KEY?.trim());
        const adminKey = process.env.OPENAI_ADMIN_KEY?.trim() || null;
        const now = new Date();
        const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
        const base = {
            aiEnabled,
            billingAvailable: Boolean(adminKey),
            spentUsd: null,
            limitUsd: null,
            since: since.toISOString(),
            fetchedAt: now.toISOString(),
            error: null,
        };
        if (!adminKey)
            return base;
        try {
            const [spentUsd, limitUsd] = await Promise.all([
                this.fetchCosts(adminKey, since),
                this.fetchSpendLimit(adminKey),
            ]);
            return { ...base, spentUsd, limitUsd };
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            this.logger.warn(`No se pudo consultar el gasto de OpenAI: ${message}`);
            return { ...base, error: message };
        }
    }
    async fetchCosts(adminKey, since) {
        const startTime = Math.floor(since.getTime() / 1000);
        let page = null;
        let total = 0;
        for (let i = 0; i < 10; i++) {
            const params = new URLSearchParams({
                start_time: String(startTime),
                bucket_width: '1d',
                limit: '31',
            });
            if (page)
                params.set('page', page);
            const res = await fetch(`${COSTS_URL}?${params.toString()}`, {
                headers: { Authorization: `Bearer ${adminKey}` },
                signal: AbortSignal.timeout(15_000),
            });
            if (!res.ok) {
                const body = await res.text().catch(() => '');
                throw new Error(`OpenAI Costs API ${res.status}: ${body.slice(0, 200)}`);
            }
            const json = (await res.json());
            for (const bucket of json.data ?? []) {
                for (const result of bucket.results ?? []) {
                    total += Number(result.amount?.value ?? 0);
                }
            }
            if (!json.has_more || !json.next_page)
                break;
            page = json.next_page;
        }
        return Math.round(total * 100) / 100;
    }
    async fetchSpendLimit(adminKey) {
        try {
            const res = await fetch(SPEND_LIMIT_URL, {
                headers: { Authorization: `Bearer ${adminKey}` },
                signal: AbortSignal.timeout(15_000),
            });
            if (!res.ok) {
                this.logger.debug(`Spend limit no disponible (${res.status})`);
                return null;
            }
            const json = (await res.json());
            const candidate = (Array.isArray(json.data) ? json.data[0] : json.data ?? json);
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
    (0, common_1.Injectable)()
], OpenAiUsageService);
//# sourceMappingURL=openai-usage.service.js.map