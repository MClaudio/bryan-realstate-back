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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
var ClientCriteriaAiService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ClientCriteriaAiService = void 0;
const common_1 = require("@nestjs/common");
const openai_1 = __importDefault(require("openai"));
const ai_config_1 = __importDefault(require("./ai.config"));
const client_criteria_prompt_1 = require("./prompts/client-criteria.prompt");
let ClientCriteriaAiService = class ClientCriteriaAiService {
    static { ClientCriteriaAiService_1 = this; }
    config;
    logger = new common_1.Logger(ClientCriteriaAiService_1.name);
    client = null;
    pausedUntil = 0;
    static QUOTA_PAUSE_MS = 10 * 60_000;
    constructor(config) {
        this.config = config;
    }
    isEnabled() {
        return this.config.criteria.enabled && Date.now() >= this.pausedUntil;
    }
    promptSignature() {
        return `${this.config.criteria.model}|${client_criteria_prompt_1.CLIENT_CRITERIA_SYSTEM_PROMPT}|${JSON.stringify(client_criteria_prompt_1.CLIENT_CRITERIA_SCHEMA)}`;
    }
    async extract(inputs, context) {
        if (!this.isEnabled())
            return { ok: false, detail: 'IA de criterios desactivada o sin crédito' };
        const items = new Map();
        let calls = 0;
        const { batchSize } = this.config.criteria;
        for (let start = 0; start < inputs.length; start += batchSize) {
            const batch = inputs.slice(start, start + batchSize);
            try {
                const output = await this.request(batch, context);
                calls += 1;
                for (const item of output) {
                    const id = typeof item.id === 'string' ? item.id : '';
                    if (batch.some((b) => b.id === id))
                        items.set(id, item);
                }
            }
            catch (error) {
                return { ok: false, detail: this.describeError(error) };
            }
        }
        this.logger.log(`Criterios IA: ${inputs.length} cliente(s) interpretado(s) en ${calls} llamada(s)`);
        return { ok: true, items, calls };
    }
    getClient() {
        if (!this.client) {
            this.client = new openai_1.default({
                apiKey: this.config.apiKey ?? undefined,
                timeout: this.config.criteria.timeoutMs,
                maxRetries: this.config.maxRetries,
            });
        }
        return this.client;
    }
    async request(batch, context) {
        const { model, temperature, maxOutputTokens } = this.config.criteria;
        const completion = await this.getClient().chat.completions.create({
            model,
            temperature,
            max_completion_tokens: maxOutputTokens,
            response_format: {
                type: 'json_schema',
                json_schema: client_criteria_prompt_1.CLIENT_CRITERIA_SCHEMA,
            },
            messages: [
                { role: 'system', content: client_criteria_prompt_1.CLIENT_CRITERIA_SYSTEM_PROMPT },
                {
                    role: 'user',
                    content: JSON.stringify({
                        ciudades: context.cities,
                        sectores: context.sectors,
                        clientes: batch,
                    }),
                },
            ],
        });
        const content = completion.choices[0]?.message?.content;
        if (!content)
            throw new Error('respuesta vacía de la IA');
        const parsed = JSON.parse(content);
        if (!Array.isArray(parsed.c))
            throw new Error('respuesta de la IA sin el formato esperado');
        return parsed.c;
    }
    describeError(error) {
        const err = (error ?? {});
        const detail = error instanceof Error ? error.message : String(error);
        if (err.type === 'insufficient_quota' ||
            err.code === 'insufficient_quota' ||
            err.code === 'credit_balance_exhausted') {
            this.pausedUntil = Date.now() + ClientCriteriaAiService_1.QUOTA_PAUSE_MS;
            this.logger.error('OpenAI sin crédito: criterios IA pausados por 10 minutos');
        }
        this.logger.warn(`Criterios IA fallaron: ${detail}`);
        return detail;
    }
};
exports.ClientCriteriaAiService = ClientCriteriaAiService;
exports.ClientCriteriaAiService = ClientCriteriaAiService = ClientCriteriaAiService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, common_1.Inject)(ai_config_1.default.KEY)),
    __metadata("design:paramtypes", [void 0])
], ClientCriteriaAiService);
//# sourceMappingURL=client-criteria-ai.service.js.map