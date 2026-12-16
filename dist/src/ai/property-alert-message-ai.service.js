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
var PropertyAlertMessageAiService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.PropertyAlertMessageAiService = void 0;
const common_1 = require("@nestjs/common");
const openai_1 = __importDefault(require("openai"));
const ai_config_1 = __importDefault(require("./ai.config"));
const SYSTEM_PROMPT = `Redactas el contenido de un aviso de WhatsApp de Brian Real Estate (Ecuador) para un cliente al que le podría interesar una propiedad recién publicada.

Reglas OBLIGATORIAS:
- Usa SOLO los datos del JSON. No inventes ni supongas nada (ni distancias, ni vistas, ni financiamiento, ni "ideal para…" si no está en los datos).
- Las cifras (precio, áreas) se copian tal cual; precio en formato "USD 28.000"; áreas en "m²".
- 2 o 3 frases, máximo 380 caracteres, en una sola línea (sin saltos de línea).
- No saludes ni uses el nombre (la plantilla ya dice "Hola {nombre}"). No incluyas enlaces.
- Tono cálido, cercano y entusiasta, como una asesora inmobiliaria cuencana; tutea con cordialidad.
- Máximo 1 emoji, opcional.
- Termina con una pregunta suave que invite a responder (por ejemplo, si quiere conocerla o recibir más detalles).`;
const SCHEMA = {
    name: 'property_alert_message',
    strict: true,
    schema: {
        type: 'object',
        additionalProperties: false,
        properties: { content: { type: 'string' } },
        required: ['content'],
    },
};
let PropertyAlertMessageAiService = PropertyAlertMessageAiService_1 = class PropertyAlertMessageAiService {
    config;
    logger = new common_1.Logger(PropertyAlertMessageAiService_1.name);
    client = null;
    constructor(config) {
        this.config = config;
    }
    isEnabled() {
        const flag = (process.env.AI_PROPERTY_ALERT_MESSAGE_ENABLED ?? 'true').trim().toLowerCase();
        return !!this.config.apiKey && !['false', '0', 'off', 'no'].includes(flag);
    }
    async generate(facts) {
        if (!this.isEnabled())
            return null;
        try {
            this.client ??= new openai_1.default({
                apiKey: this.config.apiKey ?? undefined,
                timeout: Math.max(this.config.timeoutMs, 30_000),
                maxRetries: this.config.maxRetries,
            });
            const completion = await this.client.chat.completions.create({
                model: this.config.model,
                temperature: 0.5,
                max_completion_tokens: 400,
                response_format: { type: 'json_schema', json_schema: SCHEMA },
                messages: [
                    { role: 'system', content: SYSTEM_PROMPT },
                    { role: 'user', content: JSON.stringify(facts) },
                ],
            });
            const raw = completion.choices[0]?.message?.content;
            if (!raw)
                return null;
            const parsed = JSON.parse(raw);
            return parsed.content?.trim() || null;
        }
        catch (error) {
            this.logger.warn(`No se pudo generar el texto del aviso: ${error instanceof Error ? error.message : error}`);
            return null;
        }
    }
};
exports.PropertyAlertMessageAiService = PropertyAlertMessageAiService;
exports.PropertyAlertMessageAiService = PropertyAlertMessageAiService = PropertyAlertMessageAiService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, common_1.Inject)(ai_config_1.default.KEY)),
    __metadata("design:paramtypes", [void 0])
], PropertyAlertMessageAiService);
//# sourceMappingURL=property-alert-message-ai.service.js.map