import { ConfigService } from '@nestjs/config';
import { CredentialProvider } from '@prisma/client';
import type Redis from 'ioredis';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { GoogleAuthService } from '../../google-auth/google-auth.service';
import { CredentialsCryptoService } from './credentials-crypto.service';
import { TokenGrant } from './credential-types';
import { FetchFn } from './provider-http';
export declare const INSTAGRAM_WEBHOOK_FIELDS = "comments,messages,messaging_postbacks,messaging_seen";
export declare const PAGE_WEBHOOK_FIELDS = "feed,messages,messaging_postbacks,message_deliveries,message_echoes,message_reads,standby,messaging_handovers";
export declare class IntegrationCredentialsService {
    private readonly prisma;
    private readonly crypto;
    private readonly config;
    private readonly googleAuth;
    private readonly notifications;
    private readonly redis;
    private readonly logger;
    http: FetchFn;
    constructor(prisma: PrismaService, crypto: CredentialsCryptoService, config: ConfigService, googleAuth: GoogleAuthService, notifications: NotificationsService, redis: Redis);
    private row;
    private cfg;
    private sec;
    private token;
    private save;
    private frontUrl;
    defaultRedirectUri(provider: CredentialProvider): string;
    view(): Promise<({
        provider: import("@prisma/client").$Enums.CredentialProvider;
        label: string;
        status: import("@prisma/client").$Enums.CredentialStatus;
        config: Record<string, unknown>;
        secrets: {
            [k: string]: string | null;
        };
        hasAccessToken: boolean;
        accessExpiresAt: Date | null;
        refreshExpiresAt: Date | null;
        userExpiresAt: Date | null;
        lastRefreshAt: Date | null;
        lastCheckedAt: Date | null;
        lastError: string | null;
        defaultRedirectUri: string;
    } | {
        status: "NOT_CONFIGURED" | "CONNECTED" | "NEEDS_REAUTH";
        hasAccessToken: boolean;
        accessExpiresAt: string | null;
        lastRefreshAt: string | null;
        lastError: string | null;
        google: {
            state: import("../../google-auth/google-auth.service").GoogleConnectionState;
            accountEmail: string | null;
            missingScopes: ("https://www.googleapis.com/auth/contacts" | "https://www.googleapis.com/auth/calendar.events")[];
        };
        usesEnvFallback: boolean;
        provider: import("@prisma/client").$Enums.CredentialProvider;
        label: string;
        config: Record<string, unknown>;
        secrets: {
            [k: string]: string | null;
        };
        refreshExpiresAt: Date | null;
        userExpiresAt: Date | null;
        lastCheckedAt: Date | null;
        defaultRedirectUri: string;
    })[]>;
    updateSettings(provider: CredentialProvider, input: {
        config?: Record<string, unknown>;
        secrets?: Record<string, unknown>;
    }, userId: string | null): Promise<{
        provider: import("@prisma/client").$Enums.CredentialProvider;
        label: string;
        status: import("@prisma/client").$Enums.CredentialStatus;
        config: Record<string, unknown>;
        secrets: {
            [k: string]: string | null;
        };
        hasAccessToken: boolean;
        accessExpiresAt: Date | null;
        refreshExpiresAt: Date | null;
        userExpiresAt: Date | null;
        lastRefreshAt: Date | null;
        lastCheckedAt: Date | null;
        lastError: string | null;
        defaultRedirectUri: string;
    } | {
        status: "NOT_CONFIGURED" | "CONNECTED" | "NEEDS_REAUTH";
        hasAccessToken: boolean;
        accessExpiresAt: string | null;
        lastRefreshAt: string | null;
        lastError: string | null;
        google: {
            state: import("../../google-auth/google-auth.service").GoogleConnectionState;
            accountEmail: string | null;
            missingScopes: ("https://www.googleapis.com/auth/contacts" | "https://www.googleapis.com/auth/calendar.events")[];
        };
        usesEnvFallback: boolean;
        provider: import("@prisma/client").$Enums.CredentialProvider;
        label: string;
        config: Record<string, unknown>;
        secrets: {
            [k: string]: string | null;
        };
        refreshExpiresAt: Date | null;
        userExpiresAt: Date | null;
        lastCheckedAt: Date | null;
        defaultRedirectUri: string;
    } | undefined>;
    private viewOne;
    getAccessToken(provider: CredentialProvider, opts?: {
        force?: boolean;
    }): Promise<TokenGrant>;
    private grant;
    private googleGrant;
    private withLock;
    private renew;
    private handleProviderError;
    private meta;
    private metaApp;
    private refreshMeta;
    private checkMeta;
    connectUrl(provider: CredentialProvider): Promise<{
        url: string;
    }>;
    handleCallback(provider: CredentialProvider, code: string, state: string, userId: string | null): Promise<{
        connected: boolean;
        view: {
            provider: import("@prisma/client").$Enums.CredentialProvider;
            label: string;
            status: import("@prisma/client").$Enums.CredentialStatus;
            config: Record<string, unknown>;
            secrets: {
                [k: string]: string | null;
            };
            hasAccessToken: boolean;
            accessExpiresAt: Date | null;
            refreshExpiresAt: Date | null;
            userExpiresAt: Date | null;
            lastRefreshAt: Date | null;
            lastCheckedAt: Date | null;
            lastError: string | null;
            defaultRedirectUri: string;
        } | {
            status: "NOT_CONFIGURED" | "CONNECTED" | "NEEDS_REAUTH";
            hasAccessToken: boolean;
            accessExpiresAt: string | null;
            lastRefreshAt: string | null;
            lastError: string | null;
            google: {
                state: import("../../google-auth/google-auth.service").GoogleConnectionState;
                accountEmail: string | null;
                missingScopes: ("https://www.googleapis.com/auth/contacts" | "https://www.googleapis.com/auth/calendar.events")[];
            };
            usesEnvFallback: boolean;
            provider: import("@prisma/client").$Enums.CredentialProvider;
            label: string;
            config: Record<string, unknown>;
            secrets: {
                [k: string]: string | null;
            };
            refreshExpiresAt: Date | null;
            userExpiresAt: Date | null;
            lastCheckedAt: Date | null;
            defaultRedirectUri: string;
        } | undefined;
        needsPageSelection?: undefined;
        pages?: undefined;
    } | {
        connected: boolean;
        needsPageSelection: boolean;
        pages: {
            id: string;
            name: string;
            igUsername: string | null;
        }[];
        view?: undefined;
    }>;
    metaManual(userToken: string, pageId: string | undefined, userId: string | null): Promise<{
        connected: boolean;
        view: {
            provider: import("@prisma/client").$Enums.CredentialProvider;
            label: string;
            status: import("@prisma/client").$Enums.CredentialStatus;
            config: Record<string, unknown>;
            secrets: {
                [k: string]: string | null;
            };
            hasAccessToken: boolean;
            accessExpiresAt: Date | null;
            refreshExpiresAt: Date | null;
            userExpiresAt: Date | null;
            lastRefreshAt: Date | null;
            lastCheckedAt: Date | null;
            lastError: string | null;
            defaultRedirectUri: string;
        } | {
            status: "NOT_CONFIGURED" | "CONNECTED" | "NEEDS_REAUTH";
            hasAccessToken: boolean;
            accessExpiresAt: string | null;
            lastRefreshAt: string | null;
            lastError: string | null;
            google: {
                state: import("../../google-auth/google-auth.service").GoogleConnectionState;
                accountEmail: string | null;
                missingScopes: ("https://www.googleapis.com/auth/contacts" | "https://www.googleapis.com/auth/calendar.events")[];
            };
            usesEnvFallback: boolean;
            provider: import("@prisma/client").$Enums.CredentialProvider;
            label: string;
            config: Record<string, unknown>;
            secrets: {
                [k: string]: string | null;
            };
            refreshExpiresAt: Date | null;
            userExpiresAt: Date | null;
            lastCheckedAt: Date | null;
            defaultRedirectUri: string;
        } | undefined;
        needsPageSelection?: undefined;
        pages?: undefined;
    } | {
        connected: boolean;
        needsPageSelection: boolean;
        pages: {
            id: string;
            name: string;
            igUsername: string | null;
        }[];
        view?: undefined;
    }>;
    private finishMeta;
    selectMetaPage(pageId: string, userId: string | null): Promise<{
        connected: boolean;
        view: {
            provider: import("@prisma/client").$Enums.CredentialProvider;
            label: string;
            status: import("@prisma/client").$Enums.CredentialStatus;
            config: Record<string, unknown>;
            secrets: {
                [k: string]: string | null;
            };
            hasAccessToken: boolean;
            accessExpiresAt: Date | null;
            refreshExpiresAt: Date | null;
            userExpiresAt: Date | null;
            lastRefreshAt: Date | null;
            lastCheckedAt: Date | null;
            lastError: string | null;
            defaultRedirectUri: string;
        } | {
            status: "NOT_CONFIGURED" | "CONNECTED" | "NEEDS_REAUTH";
            hasAccessToken: boolean;
            accessExpiresAt: string | null;
            lastRefreshAt: string | null;
            lastError: string | null;
            google: {
                state: import("../../google-auth/google-auth.service").GoogleConnectionState;
                accountEmail: string | null;
                missingScopes: ("https://www.googleapis.com/auth/contacts" | "https://www.googleapis.com/auth/calendar.events")[];
            };
            usesEnvFallback: boolean;
            provider: import("@prisma/client").$Enums.CredentialProvider;
            label: string;
            config: Record<string, unknown>;
            secrets: {
                [k: string]: string | null;
            };
            refreshExpiresAt: Date | null;
            userExpiresAt: Date | null;
            lastCheckedAt: Date | null;
            defaultRedirectUri: string;
        } | undefined;
    }>;
    private saveMetaPage;
    subscribeMetaWebhooks(callbackUrl: string, userId: string | null): Promise<{
        subscribed: boolean;
        instagram: boolean;
        view: {
            provider: import("@prisma/client").$Enums.CredentialProvider;
            label: string;
            status: import("@prisma/client").$Enums.CredentialStatus;
            config: Record<string, unknown>;
            secrets: {
                [k: string]: string | null;
            };
            hasAccessToken: boolean;
            accessExpiresAt: Date | null;
            refreshExpiresAt: Date | null;
            userExpiresAt: Date | null;
            lastRefreshAt: Date | null;
            lastCheckedAt: Date | null;
            lastError: string | null;
            defaultRedirectUri: string;
        } | {
            status: "NOT_CONFIGURED" | "CONNECTED" | "NEEDS_REAUTH";
            hasAccessToken: boolean;
            accessExpiresAt: string | null;
            lastRefreshAt: string | null;
            lastError: string | null;
            google: {
                state: import("../../google-auth/google-auth.service").GoogleConnectionState;
                accountEmail: string | null;
                missingScopes: ("https://www.googleapis.com/auth/contacts" | "https://www.googleapis.com/auth/calendar.events")[];
            };
            usesEnvFallback: boolean;
            provider: import("@prisma/client").$Enums.CredentialProvider;
            label: string;
            config: Record<string, unknown>;
            secrets: {
                [k: string]: string | null;
            };
            refreshExpiresAt: Date | null;
            userExpiresAt: Date | null;
            lastCheckedAt: Date | null;
            defaultRedirectUri: string;
        } | undefined;
    }>;
    verifyMetaWebhook(mode: string, verifyToken: string, challenge: string): Promise<{
        ok: boolean;
        challenge: string | null;
    }>;
    recordMetaWebhookTest(object: string, field: string): Promise<{
        ok: true;
        receivedAt: string;
    }>;
    verifyMetaWebhookSignature(rawBodyBase64: string, signature: string): Promise<{
        valid: boolean;
    }>;
    private refreshTikTok;
    private saveTikTok;
    setWhatsAppToken(token: string, phoneNumberId: string | undefined, userId: string | null): Promise<{
        connected: boolean;
        view: {
            provider: import("@prisma/client").$Enums.CredentialProvider;
            label: string;
            status: import("@prisma/client").$Enums.CredentialStatus;
            config: Record<string, unknown>;
            secrets: {
                [k: string]: string | null;
            };
            hasAccessToken: boolean;
            accessExpiresAt: Date | null;
            refreshExpiresAt: Date | null;
            userExpiresAt: Date | null;
            lastRefreshAt: Date | null;
            lastCheckedAt: Date | null;
            lastError: string | null;
            defaultRedirectUri: string;
        } | {
            status: "NOT_CONFIGURED" | "CONNECTED" | "NEEDS_REAUTH";
            hasAccessToken: boolean;
            accessExpiresAt: string | null;
            lastRefreshAt: string | null;
            lastError: string | null;
            google: {
                state: import("../../google-auth/google-auth.service").GoogleConnectionState;
                accountEmail: string | null;
                missingScopes: ("https://www.googleapis.com/auth/contacts" | "https://www.googleapis.com/auth/calendar.events")[];
            };
            usesEnvFallback: boolean;
            provider: import("@prisma/client").$Enums.CredentialProvider;
            label: string;
            config: Record<string, unknown>;
            secrets: {
                [k: string]: string | null;
            };
            refreshExpiresAt: Date | null;
            userExpiresAt: Date | null;
            lastCheckedAt: Date | null;
            defaultRedirectUri: string;
        } | undefined;
    }>;
    private checkWhatsApp;
    test(provider: CredentialProvider): Promise<{
        provider: import("@prisma/client").$Enums.CredentialProvider;
        label: string;
        status: import("@prisma/client").$Enums.CredentialStatus;
        config: Record<string, unknown>;
        secrets: {
            [k: string]: string | null;
        };
        hasAccessToken: boolean;
        accessExpiresAt: Date | null;
        refreshExpiresAt: Date | null;
        userExpiresAt: Date | null;
        lastRefreshAt: Date | null;
        lastCheckedAt: Date | null;
        lastError: string | null;
        defaultRedirectUri: string;
    } | {
        status: "NOT_CONFIGURED" | "CONNECTED" | "NEEDS_REAUTH";
        hasAccessToken: boolean;
        accessExpiresAt: string | null;
        lastRefreshAt: string | null;
        lastError: string | null;
        google: {
            state: import("../../google-auth/google-auth.service").GoogleConnectionState;
            accountEmail: string | null;
            missingScopes: ("https://www.googleapis.com/auth/contacts" | "https://www.googleapis.com/auth/calendar.events")[];
        };
        usesEnvFallback: boolean;
        provider: import("@prisma/client").$Enums.CredentialProvider;
        label: string;
        config: Record<string, unknown>;
        secrets: {
            [k: string]: string | null;
        };
        refreshExpiresAt: Date | null;
        userExpiresAt: Date | null;
        lastCheckedAt: Date | null;
        defaultRedirectUri: string;
    } | undefined>;
    disconnect(provider: CredentialProvider, userId: string | null): Promise<{
        provider: import("@prisma/client").$Enums.CredentialProvider;
        label: string;
        status: import("@prisma/client").$Enums.CredentialStatus;
        config: Record<string, unknown>;
        secrets: {
            [k: string]: string | null;
        };
        hasAccessToken: boolean;
        accessExpiresAt: Date | null;
        refreshExpiresAt: Date | null;
        userExpiresAt: Date | null;
        lastRefreshAt: Date | null;
        lastCheckedAt: Date | null;
        lastError: string | null;
        defaultRedirectUri: string;
    } | {
        status: "NOT_CONFIGURED" | "CONNECTED" | "NEEDS_REAUTH";
        hasAccessToken: boolean;
        accessExpiresAt: string | null;
        lastRefreshAt: string | null;
        lastError: string | null;
        google: {
            state: import("../../google-auth/google-auth.service").GoogleConnectionState;
            accountEmail: string | null;
            missingScopes: ("https://www.googleapis.com/auth/contacts" | "https://www.googleapis.com/auth/calendar.events")[];
        };
        usesEnvFallback: boolean;
        provider: import("@prisma/client").$Enums.CredentialProvider;
        label: string;
        config: Record<string, unknown>;
        secrets: {
            [k: string]: string | null;
        };
        refreshExpiresAt: Date | null;
        userExpiresAt: Date | null;
        lastCheckedAt: Date | null;
        defaultRedirectUri: string;
    } | undefined>;
    checkAll(): Promise<void>;
    private report;
    private warnAdminsOnce;
}
