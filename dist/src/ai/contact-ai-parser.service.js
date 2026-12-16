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
var ContactAiParserService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ContactAiParserService = void 0;
const common_1 = require("@nestjs/common");
const openai_1 = __importDefault(require("openai"));
const ai_config_1 = __importDefault(require("./ai.config"));
const contact_parser_prompt_1 = require("./prompts/contact-parser.prompt");
const phoneFormatter_1 = require("../utils/phoneFormatter");
const contact_normalization_1 = require("../sync-contacts/utils/contact-normalization");
const text_guards_1 = require("./utils/text-guards");
const INTEREST_START_WORDS = new Set([
    'busca', 'buscan', 'buscando', 'quiere', 'quieren', 'desea', 'necesita', 'interesado', 'interesada',
    'interzado', 'interzada', 'interesa', 'interes', 'compra', 'comprar', 'vende', 'venta', 'vender',
    'arriendo', 'arrienda', 'arrendar', 'alquiler', 'alquilar', 'casa', 'casas', 'terreno', 'terrenos',
    'lote', 'departamento', 'dpto', 'depa', 'local', 'oficina', 'propiedad', 'propiedades', 'quinta',
    'hacienda', 'suite', 'en', 'para', 'por', 'con', 'que', 'ref', 'referido', 'cliente',
]);
let ContactAiParserService = class ContactAiParserService {
    static { ContactAiParserService_1 = this; }
    config;
    logger = new common_1.Logger(ContactAiParserService_1.name);
    client = null;
    constructor(config) {
        this.config = config;
    }
    pausedUntil = 0;
    static QUOTA_PAUSE_MS = 10 * 60_000;
    static NO_CREDIT_MESSAGE = 'La cuenta de OpenAI no tiene crédito. Recárgala en https://platform.openai.com/settings/organization/billing/ e intenta nuevamente.';
    isEnabled() {
        return this.config.contactParser.enabled && Date.now() >= this.pausedUntil;
    }
    getUnavailableReason() {
        if (!this.config.apiKey)
            return 'Falta configurar OPENAI_API_KEY.';
        if (!this.config.contactParser.enabled)
            return 'La normalización con IA está desactivada (AI_CONTACT_PARSER_ENABLED).';
        if (Date.now() < this.pausedUntil)
            return ContactAiParserService_1.NO_CREDIT_MESSAGE;
        return null;
    }
    async parseContact(input) {
        return (await this.parseContactDetailed(input)).contact;
    }
    async parseContactDetailed(input) {
        const unavailable = this.getUnavailableReason();
        if (unavailable)
            return { contact: null, error: unavailable };
        try {
            const output = await this.requestCompletion(input);
            if (!output)
                return { contact: null, error: 'La IA devolvió una respuesta inválida. Intenta nuevamente.' };
            return { contact: this.sanitize(output, input), error: null };
        }
        catch (error) {
            const message = error instanceof Error ? error.message : 'Unknown error';
            this.logger.warn(`No se pudo normalizar el contacto con IA: ${message}`);
            if (this.isNoCreditError(error)) {
                this.pausedUntil = Date.now() + ContactAiParserService_1.QUOTA_PAUSE_MS;
                this.logger.error('OpenAI sin crédito: normalización con IA pausada por 10 minutos');
                return { contact: null, error: ContactAiParserService_1.NO_CREDIT_MESSAGE };
            }
            return { contact: null, error: 'No se pudo conectar con la IA. Intenta nuevamente.' };
        }
    }
    isNoCreditError(error) {
        const { code, type } = (error ?? {});
        return (type === 'insufficient_quota' ||
            code === 'insufficient_quota' ||
            code === 'credit_balance_exhausted');
    }
    async parseMany(inputs) {
        const results = new Array(inputs.length).fill(null);
        if (!this.isEnabled() || inputs.length === 0)
            return results;
        let cursor = 0;
        const worker = async () => {
            while (cursor < inputs.length) {
                const index = cursor++;
                results[index] = await this.parseContact(inputs[index]);
            }
        };
        const workers = Math.min(this.config.contactParser.concurrency, inputs.length);
        await Promise.all(Array.from({ length: workers }, worker));
        return results;
    }
    getClient() {
        if (!this.client) {
            this.client = new openai_1.default({
                apiKey: this.config.apiKey ?? undefined,
                timeout: this.config.timeoutMs,
                maxRetries: this.config.maxRetries,
            });
        }
        return this.client;
    }
    async requestCompletion(input) {
        const completion = await this.getClient().chat.completions.create({
            model: this.config.model,
            temperature: this.config.temperature,
            max_completion_tokens: this.config.maxOutputTokens,
            response_format: {
                type: 'json_schema',
                json_schema: contact_parser_prompt_1.CONTACT_PARSER_SCHEMA,
            },
            messages: [
                {
                    role: 'system',
                    content: (0, contact_parser_prompt_1.buildContactParserSystemPrompt)(this.config.contactParser.defaultCountry),
                },
                { role: 'user', content: JSON.stringify(this.compactInput(input)) },
            ],
        });
        const content = completion.choices[0]?.message?.content;
        if (!content) {
            this.logger.warn('La IA devolvió una respuesta vacía');
            return null;
        }
        try {
            return JSON.parse(content);
        }
        catch {
            this.logger.warn('La IA devolvió un JSON inválido');
            return null;
        }
    }
    compactInput(input) {
        return Object.fromEntries(Object.entries(input).filter(([, value]) => Array.isArray(value) ? value.length > 0 : value !== null && value !== undefined && value !== ''));
    }
    sanitize(output, input) {
        const sourceText = [
            input.givenName,
            input.familyName,
            input.displayName,
            input.organization,
            input.biography,
            input.notes,
            input.interestDescription,
            input.address,
            input.birthday,
            ...(input.emails ?? []),
        ]
            .filter(Boolean)
            .join(' ');
        const sourceWords = new Set((0, text_guards_1.toWords)(sourceText));
        const sourceNumbers = new Set((0, text_guards_1.toNumbers)(sourceText));
        const allWordsInSource = (value) => (0, text_guards_1.toWords)(value).every((word) => sourceWords.has(word));
        const allNumbersInSource = (value) => (0, text_guards_1.toNumbers)(value).every((n) => sourceNumbers.has(n));
        let firstName = (0, text_guards_1.asText)(output.firstName) ?? '';
        let lastName = (0, text_guards_1.asText)(output.lastName) ?? '';
        if (!firstName || !allWordsInSource(`${firstName} ${lastName}`)) {
            if (firstName) {
                this.logger.warn(`Nombre de IA descartado por no estar en la entrada: "${firstName} ${lastName}"`);
            }
            const fallback = (0, contact_normalization_1.normalizeNamePair)(input.givenName, input.familyName, input.displayName);
            firstName = fallback.firstName;
            lastName = fallback.lastName;
        }
        else {
            const recovered = this.recoverDroppedNameWords(input, firstName, lastName, [
                (0, text_guards_1.asText)(output.interestDescription),
                (0, text_guards_1.asText)(output.notes),
            ]);
            firstName = recovered.firstName;
            lastName = recovered.lastName;
        }
        let interestDescription = (0, text_guards_1.asMultilineText)(output.interestDescription);
        if (interestDescription && !allNumbersInSource(interestDescription)) {
            this.logger.warn('Intereses de IA descartados por contener cifras que no están en la entrada');
            interestDescription = (0, text_guards_1.asMultilineText)(input.interestDescription);
        }
        let notes = (0, text_guards_1.asMultilineText)(output.notes);
        if (notes && !allNumbersInSource(notes)) {
            this.logger.warn('Nota de IA descartada por contener cifras que no están en la entrada');
            notes = (0, text_guards_1.asMultilineText)(input.notes);
        }
        const inputEmails = (input.emails ?? []).map((e) => (0, contact_normalization_1.normalizeEmail)(e)).filter(Boolean);
        const aiEmail = (0, contact_normalization_1.normalizeEmail)((0, text_guards_1.asText)(output.email));
        const email = aiEmail && inputEmails.includes(aiEmail) ? aiEmail : (inputEmails[0] ?? null);
        const aiAddress = (0, text_guards_1.asText)(output.address);
        const address = aiAddress && allWordsInSource(aiAddress) ? aiAddress : (0, text_guards_1.asText)(input.address);
        return {
            firstName,
            lastName,
            phone: this.resolvePhone(output, input),
            email,
            birthDate: this.resolveBirthDate((0, text_guards_1.asText)(output.birthDate), sourceNumbers),
            address,
            notes,
            interestDescription,
        };
    }
    recoverDroppedNameWords(input, firstName, lastName, otherOutputs) {
        const nameWords = new Set((0, text_guards_1.toWords)(`${firstName} ${lastName}`));
        const otherWords = new Set((0, text_guards_1.toWords)(otherOutputs.filter(Boolean).join(' ')));
        const recoveredFirst = [];
        const recoveredLast = [];
        let stopped = false;
        const walk = (value, target) => {
            for (const token of (value ?? '').split(/\s+/)) {
                if (stopped)
                    return;
                const words = (0, text_guards_1.toWords)(token);
                if (words.length === 0)
                    continue;
                const [word] = words;
                if (INTEREST_START_WORDS.has(word) || /\d/.test(word) || otherWords.has(word)) {
                    stopped = true;
                    return;
                }
                if (words.every((w) => nameWords.has(w)))
                    continue;
                target.push(token.replace(/[,;:]+$/, ''));
            }
        };
        walk(input.givenName, recoveredFirst);
        walk(input.familyName, recoveredLast);
        if (recoveredFirst.length || recoveredLast.length) {
            this.logger.warn(`Palabras del nombre recuperadas tras la IA: "${[...recoveredFirst, ...recoveredLast].join(' ')}"`);
        }
        const join = (base, extra) => [base === 'N/A' ? '' : base, ...extra].filter(Boolean).join(' ');
        return {
            firstName: join(firstName, recoveredFirst),
            lastName: join(lastName, recoveredLast),
        };
    }
    resolvePhone(output, input) {
        const rawPhones = (input.phones ?? []).filter(Boolean);
        const rawDigits = rawPhones.map((p) => p.replace(/\D/g, ''));
        const matchesInput = (e164) => {
            const tail = e164.replace(/\D/g, '').slice(-8);
            return rawDigits.some((digits) => digits.includes(tail));
        };
        const candidates = [(0, text_guards_1.asText)(output.phone), ...rawPhones].filter(Boolean);
        for (const candidate of candidates) {
            const { formatted, isValid } = (0, phoneFormatter_1.formatPhoneNumber)(candidate);
            if (isValid && matchesInput(formatted))
                return formatted;
        }
        return null;
    }
    resolveBirthDate(value, sourceNumbers) {
        if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value))
            return null;
        const date = new Date(`${value}T00:00:00Z`);
        if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value)
            return null;
        if (date.getTime() > Date.now() || date.getUTCFullYear() < 1900)
            return null;
        const year = value.slice(0, 4);
        const yearInSource = [...sourceNumbers].some((n) => n.includes(year));
        return yearInSource ? value : null;
    }
};
exports.ContactAiParserService = ContactAiParserService;
exports.ContactAiParserService = ContactAiParserService = ContactAiParserService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, common_1.Inject)(ai_config_1.default.KEY)),
    __metadata("design:paramtypes", [void 0])
], ContactAiParserService);
//# sourceMappingURL=contact-ai-parser.service.js.map