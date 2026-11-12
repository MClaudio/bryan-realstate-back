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
var PropertyDescriptionAiService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.PropertyDescriptionAiService = void 0;
const common_1 = require("@nestjs/common");
const openai_1 = __importDefault(require("openai"));
const ai_config_1 = __importDefault(require("./ai.config"));
const property_description_prompt_1 = require("./prompts/property-description.prompt");
const text_guards_1 = require("./utils/text-guards");
const property_labels_1 = require("./utils/property-labels");
const SPELLED_NUMBERS = {
    uno: '1',
    una: '1',
    un: '1',
    dos: '2',
    tres: '3',
    cuatro: '4',
    cinco: '5',
    seis: '6',
    siete: '7',
    ocho: '8',
    nueve: '9',
    diez: '10',
};
const NO_CREDIT_MESSAGE = 'La cuenta de OpenAI no tiene crédito. Recárgala en https://platform.openai.com/settings/organization/billing/ e intenta nuevamente.';
const cleanText = (value) => value?.trim() || undefined;
let PropertyDescriptionAiService = class PropertyDescriptionAiService {
    static { PropertyDescriptionAiService_1 = this; }
    config;
    logger = new common_1.Logger(PropertyDescriptionAiService_1.name);
    client = null;
    pausedUntil = 0;
    static QUOTA_PAUSE_MS = 10 * 60_000;
    constructor(config) {
        this.config = config;
    }
    isEnabled() {
        return (this.config.propertyDescription.enabled && Date.now() >= this.pausedUntil);
    }
    shouldAutoGenerateOnSave() {
        return (this.isEnabled() && this.config.propertyDescription.autoGenerateOnSave);
    }
    getUnavailableReason() {
        if (!this.config.apiKey)
            return 'Falta configurar OPENAI_API_KEY.';
        if (!this.config.propertyDescription.enabled) {
            return 'La generación de descripciones con IA está desactivada (AI_PROPERTY_DESCRIPTION_ENABLED).';
        }
        if (Date.now() < this.pausedUntil)
            return NO_CREDIT_MESSAGE;
        return null;
    }
    buildPromptData(source) {
        const label = property_labels_1.propertyEnumLabel;
        const positive = property_labels_1.positiveNumber;
        const services = (0, property_labels_1.stringList)(source.basicServices);
        const data = {
            tipo: label(source.propertyType),
            ciudad: cleanText(source.cityName),
            sector: cleanText(source.referenceSector),
            direccion: cleanText(source.address),
            zona: label(source.zone),
            topografia: label(source.topography),
            areaTerreno_m2: positive(source.landArea),
            areaConstruccion_m2: positive(source.constructionArea),
            aniosDeConstruccion: positive(source.constructionYears),
            serviciosBasicos: source.hasBasicServices && services.length > 0 ? services : undefined,
            tiempoALaCiudad_minutos: positive(source.cityTime),
            caracteristicas: cleanText(source.features),
            observaciones: cleanText(source.observations),
            precioVenta_usd: positive(source.price),
        };
        return Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));
    }
    async generate(source) {
        const unavailable = this.getUnavailableReason();
        if (unavailable)
            return { descriptions: null, error: unavailable };
        const promptData = this.buildPromptData(source);
        if (!promptData.tipo && !promptData.caracteristicas) {
            return {
                descriptions: null,
                error: 'Faltan datos de la propiedad para generar las descripciones.',
            };
        }
        for (let attempt = 1; attempt <= 2; attempt += 1) {
            try {
                const output = await this.requestCompletion(promptData);
                const descriptions = output ? this.validate(output, promptData) : null;
                if (descriptions)
                    return { descriptions, error: null };
            }
            catch (error) {
                const message = error instanceof Error ? error.message : 'Unknown error';
                this.logger.warn(`No se pudieron generar las descripciones con IA: ${message}`);
                if (this.isNoCreditError(error)) {
                    this.pausedUntil =
                        Date.now() + PropertyDescriptionAiService_1.QUOTA_PAUSE_MS;
                    this.logger.error('OpenAI sin crédito: generación de descripciones pausada por 10 minutos');
                    return { descriptions: null, error: NO_CREDIT_MESSAGE };
                }
                return {
                    descriptions: null,
                    error: 'No se pudo conectar con la IA. Intenta nuevamente.',
                };
            }
        }
        return {
            descriptions: null,
            error: 'La IA generó información que no está en los datos de la propiedad. Intenta nuevamente o completa el campo Características.',
        };
    }
    validate(output, promptData) {
        const { shortDescription, longDescription } = (output ?? {});
        const shortText = typeof shortDescription === 'string'
            ? (0, text_guards_1.stripTrailingCallToAction)((0, text_guards_1.toSingleParagraph)((0, text_guards_1.stripEmojis)(shortDescription)))
            : '';
        const short = shortText || null;
        const long = (0, text_guards_1.asMultilineText)(typeof longDescription === 'string' ? (0, text_guards_1.stripEmojis)(longDescription) : null);
        if (!short || !long) {
            this.logger.warn('La IA devolvió descripciones vacías');
            return null;
        }
        const known = new Set();
        for (const value of Object.values(promptData)) {
            if (typeof value === 'number')
                (0, text_guards_1.numericVariants)(value).forEach((v) => known.add(v));
            else
                (0, text_guards_1.toNumbers)(Array.isArray(value) ? value.join(' ') : String(value)).forEach((v) => known.add(v));
        }
        const inputWords = (0, text_guards_1.toWords)(Object.values(promptData)
            .filter((v) => typeof v === 'string')
            .join(' '));
        for (const word of inputWords) {
            if (SPELLED_NUMBERS[word])
                known.add(SPELLED_NUMBERS[word]);
        }
        const unknown = (0, text_guards_1.toNumbers)(`${short}\n${long}`).filter((n) => !(0, text_guards_1.isKnownNumber)(n, known));
        if (unknown.length > 0) {
            this.logger.warn(`Descripciones de IA descartadas por cifras no presentes en los datos: ${unknown.join(', ')}`);
            return null;
        }
        return { shortDescription: short, longDescription: long };
    }
    getClient() {
        if (!this.client) {
            this.client = new openai_1.default({
                apiKey: this.config.apiKey ?? undefined,
                timeout: Math.max(this.config.timeoutMs, 45_000),
                maxRetries: this.config.maxRetries,
            });
        }
        return this.client;
    }
    async requestCompletion(promptData) {
        const completion = await this.getClient().chat.completions.create({
            model: this.config.model,
            temperature: this.config.propertyDescription.temperature,
            max_completion_tokens: this.config.propertyDescription.maxOutputTokens,
            response_format: {
                type: 'json_schema',
                json_schema: property_description_prompt_1.PROPERTY_DESCRIPTION_SCHEMA,
            },
            messages: [
                { role: 'system', content: property_description_prompt_1.PROPERTY_DESCRIPTION_SYSTEM_PROMPT },
                { role: 'user', content: JSON.stringify(promptData) },
            ],
        });
        const content = completion.choices[0]?.message?.content;
        if (!content)
            return null;
        try {
            return JSON.parse(content);
        }
        catch {
            this.logger.warn('La IA devolvió un JSON inválido');
            return null;
        }
    }
    isNoCreditError(error) {
        const { code, type } = (error ?? {});
        return (type === 'insufficient_quota' ||
            code === 'insufficient_quota' ||
            code === 'credit_balance_exhausted');
    }
};
exports.PropertyDescriptionAiService = PropertyDescriptionAiService;
exports.PropertyDescriptionAiService = PropertyDescriptionAiService = PropertyDescriptionAiService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, common_1.Inject)(ai_config_1.default.KEY)),
    __metadata("design:paramtypes", [void 0])
], PropertyDescriptionAiService);
//# sourceMappingURL=property-description-ai.service.js.map