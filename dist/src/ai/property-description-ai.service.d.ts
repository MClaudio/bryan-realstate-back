import type { ConfigType } from '@nestjs/config';
import aiConfig from './ai.config';
import { NumberLike } from './utils/property-labels';
export interface PropertyDescriptionSource {
    propertyType?: string | null;
    cityName?: string | null;
    referenceSector?: string | null;
    address?: string | null;
    zone?: string | null;
    topography?: string | null;
    landArea?: NumberLike;
    constructionArea?: NumberLike;
    constructionYears?: NumberLike;
    hasBasicServices?: boolean | null;
    basicServices?: unknown;
    cityTime?: NumberLike;
    features?: string | null;
    observations?: string | null;
    price?: NumberLike;
}
export interface PropertyDescriptions {
    shortDescription: string;
    longDescription: string;
}
export declare class PropertyDescriptionAiService {
    private readonly config;
    private readonly logger;
    private client;
    private pausedUntil;
    private static readonly QUOTA_PAUSE_MS;
    constructor(config: ConfigType<typeof aiConfig>);
    isEnabled(): boolean;
    shouldAutoGenerateOnSave(): boolean;
    getUnavailableReason(): string | null;
    buildPromptData(source: PropertyDescriptionSource): Record<string, unknown>;
    generate(source: PropertyDescriptionSource): Promise<{
        descriptions: PropertyDescriptions | null;
        error: string | null;
    }>;
    validate(output: unknown, promptData: Record<string, unknown>): PropertyDescriptions | null;
    private getClient;
    private requestCompletion;
    private isNoCreditError;
}
