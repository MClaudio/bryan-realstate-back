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
var GoogleAuthService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.GoogleAuthService = exports.REQUIRED_GOOGLE_SCOPES = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const prisma_service_1 = require("../prisma/prisma.service");
const googleapis_1 = require("googleapis");
const client_1 = require("@prisma/client");
const credentials_crypto_service_1 = require("../integrations/credentials/credentials-crypto.service");
exports.REQUIRED_GOOGLE_SCOPES = [
    'https://www.googleapis.com/auth/contacts',
    'https://www.googleapis.com/auth/calendar.events',
];
const EMAIL_SCOPE = 'https://www.googleapis.com/auth/userinfo.email';
let GoogleAuthService = GoogleAuthService_1 = class GoogleAuthService {
    prisma;
    configService;
    crypto;
    logger = new common_1.Logger(GoogleAuthService_1.name);
    clientConfig = {};
    constructor(prisma, configService, crypto) {
        this.prisma = prisma;
        this.configService = configService;
        this.crypto = crypto;
    }
    async onModuleInit() {
        await this.reloadClientConfig().catch((error) => this.logger.warn(`No se pudo leer la configuración de Google guardada: ${error.message}`));
        await this.encryptStoredTokens().catch((error) => this.logger.error('No se pudieron cifrar los tokens de Google guardados', error));
    }
    async reloadClientConfig() {
        const row = await this.prisma.integrationCredential.findUnique({ where: { provider: client_1.CredentialProvider.GOOGLE } });
        const config = (row?.config ?? {});
        const secrets = this.crypto.decryptJson(row?.secrets, {});
        this.clientConfig = { clientId: config.clientId, clientSecret: secrets.clientSecret, redirectUri: config.redirectUri };
    }
    async encryptStoredTokens() {
        const token = await this.prisma.googleAuthToken.findUnique({ where: { provider: 'google' } });
        if (!token)
            return;
        if (!this.crypto.needsReencrypt(token.accessToken) && !this.crypto.needsReencrypt(token.refreshToken))
            return;
        await this.prisma.googleAuthToken.update({
            where: { provider: 'google' },
            data: {
                accessToken: this.crypto.encrypt(this.crypto.open(token.accessToken) ?? ''),
                refreshToken: this.crypto.encryptOrNull(this.crypto.open(token.refreshToken)),
            },
        });
        this.logger.log('Tokens de Google cifrados en la base de datos.');
    }
    getAuthorizationUrl() {
        const client = this.createOAuthClient();
        const scopes = this.getConfiguredScopes();
        return client.generateAuthUrl({
            access_type: 'offline',
            prompt: 'consent',
            scope: scopes,
            include_granted_scopes: true,
        });
    }
    async exchangeCodeForTokens(code) {
        const client = this.createOAuthClient();
        const { tokens } = await client.getToken(code);
        if (!tokens.access_token) {
            throw new common_1.BadRequestException('No se pudo obtener access_token de Google');
        }
        client.setCredentials(tokens);
        const accountEmail = await this.fetchAccountEmail(client);
        await this.persistTokens(tokens, accountEmail);
        return {
            hasRefreshToken: Boolean(tokens.refresh_token),
            expiresAt: tokens.expiry_date ? new Date(tokens.expiry_date).toISOString() : null,
            accountEmail,
        };
    }
    async getTokenStatus() {
        const token = await this.prisma.googleAuthToken.findUnique({
            where: { provider: 'google' },
        });
        if (!token) {
            return {
                state: 'disconnected',
                connected: false,
                needsReauth: false,
                accountEmail: null,
                scopes: [],
                missingScopes: [...exports.REQUIRED_GOOGLE_SCOPES],
                hasRefreshToken: false,
                expiresAt: null,
                lastRefreshAt: null,
                lastError: null,
            };
        }
        const scopes = (token.scope ?? '').split(/\s+/).filter(Boolean);
        const missingScopes = exports.REQUIRED_GOOGLE_SCOPES.filter((scope) => !scopes.includes(scope));
        let state = 'connected';
        if (token.needsReauth)
            state = 'needs_reauth';
        else if (missingScopes.length > 0)
            state = 'missing_scopes';
        return {
            state,
            connected: state === 'connected',
            needsReauth: token.needsReauth,
            accountEmail: token.accountEmail ?? null,
            scopes,
            missingScopes,
            hasRefreshToken: Boolean(token.refreshToken),
            expiresAt: token.expiryDate ? token.expiryDate.toISOString() : null,
            lastRefreshAt: token.lastRefreshAt ? token.lastRefreshAt.toISOString() : null,
            lastError: token.lastError,
        };
    }
    async disconnect() {
        const token = await this.prisma.googleAuthToken.findUnique({
            where: { provider: 'google' },
        });
        let revoked = false;
        if (token) {
            try {
                const client = this.createOAuthClient();
                await client.revokeToken(this.crypto.open(token.refreshToken) ?? this.crypto.open(token.accessToken) ?? '');
                revoked = true;
            }
            catch (error) {
                this.logger.warn(`No se pudo revocar el token en Google: ${error.message}`);
            }
        }
        await this.prisma.googleAuthToken.deleteMany({ where: { provider: 'google' } });
        return { disconnected: true, revoked };
    }
    async getAuthorizedClient() {
        const oauthClient = this.createOAuthClient();
        const token = await this.prisma.googleAuthToken.findUnique({
            where: { provider: 'google' },
        });
        if (!token) {
            throw new common_1.BadRequestException('Google no está conectado. Autoriza la aplicación primero.');
        }
        if (token.needsReauth) {
            throw new common_1.BadRequestException('La autorización de Google expiró o fue revocada. Vuelve a iniciar sesión con Google.');
        }
        const missing = exports.REQUIRED_GOOGLE_SCOPES.filter((scope) => !(token.scope ?? '').split(/\s+/).includes(scope));
        if (missing.length > 0) {
            throw new common_1.BadRequestException('La sesión de Google no tiene todos los permisos necesarios. Reconecta Google.');
        }
        oauthClient.setCredentials({
            access_token: this.crypto.open(token.accessToken) ?? undefined,
            refresh_token: this.crypto.open(token.refreshToken) ?? undefined,
            expiry_date: token.expiryDate ? token.expiryDate.getTime() : undefined,
            token_type: token.tokenType ?? undefined,
            scope: token.scope ?? undefined,
        });
        oauthClient.on('tokens', (tokens) => {
            void this.persistTokens(tokens).catch((error) => {
                this.logger.error('No se pudieron persistir tokens renovados de Google', error);
            });
        });
        const REFRESH_MARGIN_MS = 5 * 60_000;
        const isExpired = token.expiryDate
            ? token.expiryDate.getTime() <= Date.now() + REFRESH_MARGIN_MS
            : true;
        if (isExpired && token.refreshToken) {
            try {
                const accessTokenResponse = await oauthClient.getAccessToken();
                if (!accessTokenResponse.token) {
                    throw new common_1.BadRequestException('Google no devolvió un access_token al renovar');
                }
            }
            catch (error) {
                if (await this.handleInvalidGrantError(error)) {
                    throw new common_1.BadRequestException('La autorización de Google expiró o fue revocada. Vuelve a iniciar sesión con Google.');
                }
                throw error;
            }
        }
        return oauthClient;
    }
    async ensureFreshToken() {
        const oauthClient = await this.getAuthorizedClient();
        const expiryDate = oauthClient.credentials.expiry_date;
        return { expiresAt: expiryDate ? new Date(expiryDate).toISOString() : null };
    }
    async withRetry(callback, maxAttempts = 3) {
        let currentError;
        for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
            try {
                return await callback();
            }
            catch (error) {
                currentError = error;
                if (await this.handleInvalidGrantError(error)) {
                    throw new common_1.BadRequestException('La autorización de Google expiró o fue revocada. Vuelve a iniciar sesión con Google.');
                }
                const status = error?.code ??
                    error?.response?.status;
                const shouldRetry = status === 429 || status === 500 || status === 502 || status === 503;
                if (!shouldRetry || attempt === maxAttempts) {
                    throw error;
                }
                const backoffMs = 250 * 2 ** (attempt - 1);
                await new Promise((resolve) => setTimeout(resolve, backoffMs));
            }
        }
        throw currentError;
    }
    createOAuthClient() {
        const clientId = this.clientConfig.clientId || this.configService.get('GOOGLE_CLIENT_ID');
        const clientSecret = this.clientConfig.clientSecret || this.configService.get('GOOGLE_CLIENT_SECRET');
        const redirectUri = this.clientConfig.redirectUri || this.configService.get('GOOGLE_REDIRECT_URI');
        if (!clientId || !clientSecret || !redirectUri) {
            throw new common_1.BadRequestException('Falta configurar Google (Client ID, Client Secret y URL de retorno) en Configuración → Conexiones o en el .env');
        }
        return new googleapis_1.google.auth.OAuth2(clientId, clientSecret, redirectUri);
    }
    getConfiguredScopes() {
        const configured = this.configService.get('GOOGLE_SCOPE') ?? exports.REQUIRED_GOOGLE_SCOPES.join(' ');
        const scopes = configured
            .split(/[\s,]+/)
            .map((scope) => scope.trim())
            .filter(Boolean);
        for (const required of exports.REQUIRED_GOOGLE_SCOPES) {
            if (!scopes.includes(required))
                scopes.push(required);
        }
        if (!scopes.includes(EMAIL_SCOPE))
            scopes.push(EMAIL_SCOPE);
        return scopes;
    }
    async fetchAccountEmail(client) {
        try {
            const oauth2 = googleapis_1.google.oauth2({ version: 'v2', auth: client });
            const { data } = await oauth2.userinfo.get();
            return data.email ?? null;
        }
        catch (error) {
            this.logger.warn(`No se pudo leer el correo de la cuenta de Google: ${error.message}`);
            return null;
        }
    }
    async persistTokens(tokens, accountEmail) {
        const existing = await this.prisma.googleAuthToken.findUnique({
            where: { provider: 'google' },
        });
        const accessToken = tokens.access_token ? this.crypto.encrypt(tokens.access_token) : existing?.accessToken;
        const refreshToken = tokens.refresh_token ? this.crypto.encrypt(tokens.refresh_token) : existing?.refreshToken ?? null;
        if (!accessToken) {
            throw new common_1.BadRequestException('No se pudo persistir token de Google sin access_token');
        }
        const emailToStore = accountEmail !== undefined ? accountEmail : existing?.accountEmail ?? null;
        await this.prisma.googleAuthToken.upsert({
            where: { provider: 'google' },
            create: {
                provider: 'google',
                accessToken,
                refreshToken,
                tokenType: tokens.token_type ?? null,
                scope: tokens.scope ?? null,
                expiryDate: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
                accountEmail: emailToStore,
                needsReauth: false,
                lastError: null,
                lastRefreshAt: new Date(),
            },
            update: {
                accessToken,
                refreshToken,
                tokenType: tokens.token_type ?? existing?.tokenType ?? null,
                scope: tokens.scope ?? existing?.scope ?? null,
                expiryDate: tokens.expiry_date ? new Date(tokens.expiry_date) : existing?.expiryDate ?? null,
                accountEmail: emailToStore,
                needsReauth: false,
                lastError: null,
                lastRefreshAt: new Date(),
            },
        });
    }
    async handleInvalidGrantError(error) {
        const gaxiosError = error;
        const text = (v) => typeof v === 'string' ? v : v && typeof v === 'object' && 'status' in v ? String(v.status) : '';
        const message = text(gaxiosError.message).toLowerCase();
        const responseError = text(gaxiosError.response?.data?.error).toLowerCase();
        const responseDescription = text(gaxiosError.response?.data?.error_description).toLowerCase();
        const isInvalidGrant = message.includes('invalid_grant') ||
            responseError === 'invalid_grant' ||
            responseDescription.includes('invalid_grant');
        if (!isInvalidGrant) {
            return false;
        }
        this.logger.error('Google OAuth devolvió invalid_grant. Se requiere volver a iniciar sesión.');
        await this.prisma.googleAuthToken.updateMany({
            where: { provider: 'google' },
            data: {
                needsReauth: true,
                lastError: text(gaxiosError.response?.data?.error_description) || text(gaxiosError.message) || 'invalid_grant',
            },
        });
        return true;
    }
};
exports.GoogleAuthService = GoogleAuthService;
exports.GoogleAuthService = GoogleAuthService = GoogleAuthService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        config_1.ConfigService,
        credentials_crypto_service_1.CredentialsCryptoService])
], GoogleAuthService);
//# sourceMappingURL=google-auth.service.js.map