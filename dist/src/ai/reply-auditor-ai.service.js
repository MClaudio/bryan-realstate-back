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
var ReplyAuditorAiService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReplyAuditorAiService = exports.AUDIT_RULES = void 0;
const common_1 = require("@nestjs/common");
const openai_1 = __importDefault(require("openai"));
const ai_config_1 = __importDefault(require("./ai.config"));
const reply_auditor_prompt_1 = require("./prompts/reply-auditor.prompt");
exports.AUDIT_RULES = [
    'R1',
    'R2',
    'R3',
    'R4',
    'R5',
    'R6',
    'R7',
    'R8',
];
const AUDIT_SCHEMA = {
    name: 'reply_audit',
    strict: true,
    schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
            verdict: { type: 'string', enum: ['PASS', 'FIX', 'BLOCK'] },
            fixed_reply: { type: 'string' },
            issues: {
                type: 'array',
                items: {
                    type: 'object',
                    additionalProperties: false,
                    properties: {
                        rule: { type: 'string', enum: [...exports.AUDIT_RULES] },
                        quote: { type: 'string' },
                        reason: { type: 'string' },
                    },
                    required: ['rule', 'quote', 'reason'],
                },
            },
            handoff_reply: { type: 'string' },
            advisor_note: { type: 'string' },
        },
        required: [
            'verdict',
            'fixed_reply',
            'issues',
            'handoff_reply',
            'advisor_note',
        ],
    },
};
const HANDOFF_SCHEMA = {
    name: 'handoff_message',
    strict: true,
    schema: {
        type: 'object',
        additionalProperties: false,
        properties: { message: { type: 'string' } },
        required: ['message'],
    },
};
const str = (v) => (typeof v === 'string' ? v : '');
const isReasoningModel = (model) => /^(gpt-5|o\d)/i.test(model);
let ReplyAuditorAiService = ReplyAuditorAiService_1 = class ReplyAuditorAiService {
    config;
    logger = new common_1.Logger(ReplyAuditorAiService_1.name);
    client = null;
    constructor(config) {
        this.config = config;
    }
    isEnabled() {
        return this.config.replyAuditor.enabled;
    }
    setClient(client) {
        this.client = client;
    }
    modelFor(agentModel) {
        return this.config.replyAuditor.model || agentModel || this.config.model;
    }
    async complete(model, system, user, schema, maxTokens) {
        this.client ??= new openai_1.default({ apiKey: this.config.apiKey ?? undefined });
        const completion = await this.client.chat.completions.create({
            model,
            ...(isReasoningModel(model)
                ? { reasoning_effort: 'low' }
                : { temperature: 0 }),
            max_completion_tokens: maxTokens,
            response_format: {
                type: 'json_schema',
                json_schema: schema,
            },
            messages: [
                { role: 'system', content: system },
                { role: 'user', content: JSON.stringify(user) },
            ],
        }, { timeout: this.config.replyAuditor.timeoutMs, maxRetries: 0 });
        const raw = completion.choices[0]?.message?.content;
        return raw ? JSON.parse(raw) : null;
    }
    async audit(input, agentModel) {
        if (!this.isEnabled())
            return null;
        const model = this.modelFor(agentModel);
        const started = Date.now();
        try {
            const parsed = await this.complete(model, reply_auditor_prompt_1.REPLY_AUDITOR_SYSTEM_PROMPT, input, AUDIT_SCHEMA, 2000);
            if (!parsed ||
                !['PASS', 'FIX', 'BLOCK'].includes(String(parsed.verdict))) {
                this.logger.warn('Auditor: respuesta sin veredicto válido');
                return null;
            }
            const issues = Array.isArray(parsed.issues)
                ? parsed.issues
                : [];
            return {
                verdict: parsed.verdict,
                fixedReply: str(parsed.fixed_reply),
                issues: issues.map((i) => ({
                    rule: String(i.rule ?? ''),
                    quote: String(i.quote ?? '').slice(0, 300),
                    reason: String(i.reason ?? '').slice(0, 300),
                })),
                handoffReply: str(parsed.handoff_reply).trim(),
                advisorNote: str(parsed.advisor_note).trim().slice(0, 600),
                model,
                latencyMs: Date.now() - started,
            };
        }
        catch (error) {
            this.logger.warn(`Auditor no disponible (${Date.now() - started} ms): ${error instanceof Error ? error.message : error}`);
            return null;
        }
    }
    async handoffMessage(input, agentModel) {
        if (!this.isEnabled())
            return null;
        try {
            const parsed = await this.complete(this.modelFor(agentModel), reply_auditor_prompt_1.HANDOFF_MESSAGE_SYSTEM_PROMPT, input, HANDOFF_SCHEMA, 400);
            const message = str(parsed?.message).trim();
            return message || null;
        }
        catch (error) {
            this.logger.warn(`No se pudo redactar el aviso de traspaso: ${error instanceof Error ? error.message : error}`);
            return null;
        }
    }
};
exports.ReplyAuditorAiService = ReplyAuditorAiService;
exports.ReplyAuditorAiService = ReplyAuditorAiService = ReplyAuditorAiService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, common_1.Inject)(ai_config_1.default.KEY)),
    __metadata("design:paramtypes", [void 0])
], ReplyAuditorAiService);
//# sourceMappingURL=reply-auditor-ai.service.js.map