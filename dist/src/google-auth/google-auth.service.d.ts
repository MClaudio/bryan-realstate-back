import { OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { google } from 'googleapis';
import { CredentialsCryptoService } from '../integrations/credentials/credentials-crypto.service';
export declare const REQUIRED_GOOGLE_SCOPES: readonly ["https://www.googleapis.com/auth/contacts", "https://www.googleapis.com/auth/calendar.events"];
export type GoogleConnectionState = 'disconnected' | 'needs_reauth' | 'missing_scopes' | 'connected';
type OAuth2Client = InstanceType<typeof google.auth.OAuth2>;
export declare class GoogleAuthService implements OnModuleInit {
    private readonly prisma;
    private readonly configService;
    private readonly crypto;
    private readonly logger;
    private clientConfig;
    constructor(prisma: PrismaService, configService: ConfigService, crypto: CredentialsCryptoService);
    onModuleInit(): Promise<void>;
    reloadClientConfig(): Promise<void>;
    private encryptStoredTokens;
    getAuthorizationUrl(): string;
    exchangeCodeForTokens(code: string): Promise<{
        hasRefreshToken: boolean;
        expiresAt: string | null;
        accountEmail: string | null;
    }>;
    getTokenStatus(): Promise<{
        state: GoogleConnectionState;
        connected: boolean;
        needsReauth: boolean;
        accountEmail: null;
        scopes: string[];
        missingScopes: ("https://www.googleapis.com/auth/contacts" | "https://www.googleapis.com/auth/calendar.events")[];
        hasRefreshToken: boolean;
        expiresAt: null;
        lastRefreshAt: null;
        lastError: null;
    } | {
        state: "needs_reauth" | "missing_scopes" | "connected";
        connected: boolean;
        needsReauth: boolean;
        accountEmail: string | null;
        scopes: string[];
        missingScopes: ("https://www.googleapis.com/auth/contacts" | "https://www.googleapis.com/auth/calendar.events")[];
        hasRefreshToken: boolean;
        expiresAt: string | null;
        lastRefreshAt: string | null;
        lastError: string | null;
    }>;
    disconnect(): Promise<{
        disconnected: true;
        revoked: boolean;
    }>;
    getAuthorizedClient(): Promise<OAuth2Client>;
    ensureFreshToken(): Promise<{
        expiresAt: string | null;
    }>;
    withRetry<T>(callback: () => Promise<T>, maxAttempts?: number): Promise<T>;
    createOAuthClient(): OAuth2Client;
    private getConfiguredScopes;
    private fetchAccountEmail;
    private persistTokens;
    private handleInvalidGrantError;
}
export {};
