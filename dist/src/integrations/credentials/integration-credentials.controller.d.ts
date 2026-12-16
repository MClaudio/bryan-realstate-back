import { IntegrationCredentialsService } from './integration-credentials.service';
import { InternalTokenDto, MetaManualDto, MetaPageDto, MetaVerifySignatureDto, MetaWebhookTestDto, MetaWebhookVerifyDto, OAuthCallbackDto, SubscribeWebhooksDto, UpdateCredentialSettingsDto, WhatsAppTokenDto } from './dto/credentials.dto';
type AuthedRequest = {
    user?: {
        userId?: string;
    };
};
export declare class IntegrationCredentialsController {
    private readonly credentials;
    constructor(credentials: IntegrationCredentialsService);
    list(): Promise<({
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
    metaManual(dto: MetaManualDto, req: AuthedRequest): Promise<{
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
    metaPage(dto: MetaPageDto, req: AuthedRequest): Promise<{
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
    subscribe(dto: SubscribeWebhooksDto, req: AuthedRequest): Promise<{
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
    whatsappToken(dto: WhatsAppTokenDto, req: AuthedRequest): Promise<{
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
    update(provider: string, dto: UpdateCredentialSettingsDto, req: AuthedRequest): Promise<{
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
    connect(provider: string): Promise<{
        url: string;
    }>;
    callback(provider: string, dto: OAuthCallbackDto, req: AuthedRequest): Promise<{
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
    test(provider: string): Promise<{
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
    disconnect(provider: string, req: AuthedRequest): Promise<{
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
}
export declare class InternalCredentialsController {
    private readonly credentials;
    constructor(credentials: IntegrationCredentialsService);
    token(dto: InternalTokenDto): Promise<import("./credential-types").TokenGrant>;
    webhookVerify(dto: MetaWebhookVerifyDto): Promise<{
        ok: boolean;
        challenge: string | null;
    }>;
    webhookTest(dto: MetaWebhookTestDto): Promise<{
        ok: true;
        receivedAt: string;
    }>;
    verifySignature(dto: MetaVerifySignatureDto): Promise<{
        valid: boolean;
    }>;
}
export {};
