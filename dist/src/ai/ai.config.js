"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const config_1 = require("@nestjs/config");
const toNumber = (value, fallback) => {
    const parsed = Number(value);
    return value !== undefined && value !== '' && Number.isFinite(parsed)
        ? parsed
        : fallback;
};
const toBoolean = (value, fallback) => {
    if (value === undefined || value === '')
        return fallback;
    return ['true', '1', 'yes', 'on'].includes(value.trim().toLowerCase());
};
exports.default = (0, config_1.registerAs)('ai', () => {
    const apiKey = process.env.OPENAI_API_KEY?.trim() || null;
    return {
        apiKey,
        model: process.env.OPENAI_MODEL?.trim() || 'gpt-4.1-mini',
        temperature: toNumber(process.env.OPENAI_TEMPERATURE, 0),
        maxOutputTokens: toNumber(process.env.OPENAI_MAX_OUTPUT_TOKENS, 600),
        timeoutMs: toNumber(process.env.OPENAI_TIMEOUT_MS, 20_000),
        maxRetries: toNumber(process.env.OPENAI_MAX_RETRIES, 2),
        contactParser: {
            enabled: Boolean(apiKey) &&
                toBoolean(process.env.AI_CONTACT_PARSER_ENABLED, true),
            concurrency: Math.max(1, toNumber(process.env.AI_CONTACT_PARSER_CONCURRENCY, 4)),
            defaultCountry: (process.env.AI_DEFAULT_PHONE_COUNTRY?.trim() || 'EC').toUpperCase(),
        },
        propertyDescription: {
            enabled: Boolean(apiKey) &&
                toBoolean(process.env.AI_PROPERTY_DESCRIPTION_ENABLED, true),
            temperature: toNumber(process.env.OPENAI_DESCRIPTION_TEMPERATURE, 0.4),
            maxOutputTokens: toNumber(process.env.OPENAI_DESCRIPTION_MAX_OUTPUT_TOKENS, 1500),
            autoGenerateOnSave: toBoolean(process.env.AI_PROPERTY_DESCRIPTION_AUTO_ON_SAVE, true),
        },
        criteria: {
            enabled: Boolean(apiKey) && toBoolean(process.env.AI_CRITERIA_ENABLED, true),
            model: process.env.OPENAI_CRITERIA_MODEL?.trim() ||
                process.env.OPENAI_MODEL?.trim() ||
                'gpt-4.1-mini',
            temperature: toNumber(process.env.OPENAI_CRITERIA_TEMPERATURE, 0),
            maxOutputTokens: toNumber(process.env.OPENAI_CRITERIA_MAX_OUTPUT_TOKENS, 4000),
            batchSize: Math.max(1, toNumber(process.env.AI_CRITERIA_BATCH_SIZE, 20)),
            timeoutMs: toNumber(process.env.OPENAI_CRITERIA_TIMEOUT_MS, 60_000),
        },
        replyAuditor: {
            enabled: Boolean(apiKey) &&
                toBoolean(process.env.AI_REPLY_AUDITOR_ENABLED, true),
            model: process.env.OPENAI_AUDITOR_MODEL?.trim() || null,
            timeoutMs: toNumber(process.env.AI_REPLY_AUDITOR_TIMEOUT_MS, 8_000),
        },
    };
});
//# sourceMappingURL=ai.config.js.map