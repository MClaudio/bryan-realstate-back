import { CredentialProvider } from '@prisma/client';
export declare const DEFAULT_GRAPH_VERSION = "v21.0";
export interface MetaConfig {
    appId?: string;
    graphVersion?: string;
    redirectUri?: string;
    pageId?: string;
    pageName?: string;
    igUserId?: string;
    igUsername?: string;
    webhookUrl?: string;
    webhookSubscribedAt?: string;
    webhookLastTestAt?: string;
    webhookLastTestField?: string;
}
export interface MetaSecrets {
    appSecret?: string;
    webhookVerifyToken?: string;
}
export interface TikTokConfig {
    clientKey?: string;
    scopes?: string;
    redirectUri?: string;
    businessId?: string;
}
export interface TikTokSecrets {
    clientSecret?: string;
}
export interface WhatsAppConfig {
    phoneNumberId?: string;
    wabaId?: string;
    graphVersion?: string;
    displayPhoneNumber?: string;
    verifiedName?: string;
    qualityRating?: string;
}
export interface GoogleConfig {
    clientId?: string;
    redirectUri?: string;
}
export interface GoogleSecrets {
    clientSecret?: string;
}
export declare const EDITABLE_FIELDS: Record<CredentialProvider, {
    config: string[];
    secrets: string[];
}>;
export interface TokenGrant {
    provider: CredentialProvider;
    accessToken: string;
    expiresAt: string | null;
    cacheTtlSeconds: number;
    extra: Record<string, string | null>;
}
export declare class ProviderApiError extends Error {
    readonly status: number;
    readonly code?: number | string | undefined;
    readonly subcode?: number | undefined;
    constructor(message: string, status: number, code?: number | string | undefined, subcode?: number | undefined);
    get isInvalidToken(): boolean;
}
export declare const mask: (value: string | null | undefined) => string | null;
export declare const MAX_CACHE_SECONDS = 3600;
export declare const CACHE_MARGIN_SECONDS = 600;
export declare function cacheTtl(expiresAt: Date | null, now?: number): number;
