export interface AiConfig {
    apiKey: string | null;
    model: string;
    temperature: number;
    maxOutputTokens: number;
    timeoutMs: number;
    maxRetries: number;
    contactParser: {
        enabled: boolean;
        concurrency: number;
        defaultCountry: string;
    };
    propertyDescription: {
        enabled: boolean;
        temperature: number;
        maxOutputTokens: number;
        autoGenerateOnSave: boolean;
    };
    criteria: {
        enabled: boolean;
        model: string;
        temperature: number;
        maxOutputTokens: number;
        batchSize: number;
        timeoutMs: number;
    };
    replyAuditor: {
        enabled: boolean;
        model: string | null;
        timeoutMs: number;
    };
}
declare const _default: (() => AiConfig) & import("@nestjs/config").ConfigFactoryKeyHost<AiConfig>;
export default _default;
