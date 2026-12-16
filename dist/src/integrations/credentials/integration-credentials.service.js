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
var IntegrationCredentialsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.IntegrationCredentialsService = exports.PAGE_WEBHOOK_FIELDS = exports.INSTAGRAM_WEBHOOK_FIELDS = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const schedule_1 = require("@nestjs/schedule");
const client_1 = require("@prisma/client");
const crypto_1 = require("crypto");
const prisma_service_1 = require("../../prisma/prisma.service");
const redis_module_1 = require("../../redis/redis.module");
const notifications_service_1 = require("../../notifications/notifications.service");
const google_auth_service_1 = require("../../google-auth/google-auth.service");
const credentials_crypto_service_1 = require("./credentials-crypto.service");
const credential_types_1 = require("./credential-types");
const meta_api_1 = require("./providers/meta-api");
const tiktok_api_1 = require("./providers/tiktok-api");
const whatsapp_api_1 = require("./providers/whatsapp-api");
const H = 3600_000;
const TIKTOK_REFRESH_BEFORE_MS = 12 * H;
const TIKTOK_REFRESH_TOKEN_WARN_MS = 7 * 24 * H;
const META_USER_TOKEN_EXTEND_BEFORE_MS = 10 * 24 * H;
const META_CHECK_EVERY_MS = 24 * H;
const WHATSAPP_CHECK_EVERY_MS = 6 * H;
const OAUTH_STATE_TTL_S = 600;
const FORCE_REFRESH_EVERY_S = 60;
exports.INSTAGRAM_WEBHOOK_FIELDS = 'comments,messages,messaging_postbacks,messaging_seen';
exports.PAGE_WEBHOOK_FIELDS = 'feed,messages,messaging_postbacks,message_deliveries,message_echoes,message_reads,standby,messaging_handovers';
const PROVIDERS = [
    client_1.CredentialProvider.META,
    client_1.CredentialProvider.WHATSAPP,
    client_1.CredentialProvider.TIKTOK,
    client_1.CredentialProvider.GOOGLE,
];
const LABEL = { META: 'Meta (Facebook e Instagram)', TIKTOK: 'TikTok', WHATSAPP: 'WhatsApp Cloud API', GOOGLE: 'Google' };
let IntegrationCredentialsService = IntegrationCredentialsService_1 = class IntegrationCredentialsService {
    prisma;
    crypto;
    config;
    googleAuth;
    notifications;
    redis;
    logger = new common_1.Logger(IntegrationCredentialsService_1.name);
    http = (input, init) => fetch(input, init);
    constructor(prisma, crypto, config, googleAuth, notifications, redis) {
        this.prisma = prisma;
        this.crypto = crypto;
        this.config = config;
        this.googleAuth = googleAuth;
        this.notifications = notifications;
        this.redis = redis;
    }
    row(provider) {
        return this.prisma.integrationCredential.findUnique({ where: { provider } });
    }
    cfg(row) {
        return (row?.config ?? {});
    }
    sec(row) {
        return this.crypto.decryptJson(row?.secrets, {});
    }
    token(value) {
        return this.crypto.open(value);
    }
    async save(provider, input) {
        const current = await this.row(provider);
        const data = { provider };
        if (input.config)
            data.config = { ...this.cfg(current), ...input.config };
        if (input.secrets)
            data.secrets = this.crypto.encryptJson({ ...this.sec(current), ...input.secrets });
        for (const key of ['accessToken', 'refreshToken', 'userToken']) {
            if (input[key] !== undefined)
                data[key] = this.crypto.encryptOrNull(input[key]);
        }
        for (const key of [
            'accessExpiresAt',
            'refreshExpiresAt',
            'userExpiresAt',
            'status',
            'lastRefreshAt',
            'lastCheckedAt',
            'lastError',
            'updatedById',
        ]) {
            if (input[key] !== undefined)
                data[key] = input[key];
        }
        const { provider: _p, ...update } = data;
        return this.prisma.integrationCredential.upsert({ where: { provider }, create: data, update });
    }
    frontUrl() {
        return String(this.config.get('FRONT_URL') || this.config.get('FRONTEND_URL') || '').replace(/\/+$/, '');
    }
    defaultRedirectUri(provider) {
        return `${this.frontUrl()}/oauth/${provider.toLowerCase()}/callback`;
    }
    async view() {
        const rows = await this.prisma.integrationCredential.findMany();
        const byProvider = new Map(rows.map((r) => [r.provider, r]));
        const google = await this.googleAuth.getTokenStatus().catch(() => null);
        return PROVIDERS.map((provider) => {
            const row = byProvider.get(provider) ?? null;
            const secrets = this.sec(row);
            const maskedSecrets = Object.fromEntries(credential_types_1.EDITABLE_FIELDS[provider].secrets.map((k) => [k, (0, credential_types_1.mask)(secrets[k])]));
            const base = {
                provider,
                label: LABEL[provider],
                status: row?.status ?? client_1.CredentialStatus.NOT_CONFIGURED,
                config: this.cfg(row),
                secrets: maskedSecrets,
                hasAccessToken: !!row?.accessToken,
                accessExpiresAt: row?.accessExpiresAt ?? null,
                refreshExpiresAt: row?.refreshExpiresAt ?? null,
                userExpiresAt: row?.userExpiresAt ?? null,
                lastRefreshAt: row?.lastRefreshAt ?? null,
                lastCheckedAt: row?.lastCheckedAt ?? null,
                lastError: row?.lastError ?? null,
                defaultRedirectUri: this.defaultRedirectUri(provider),
            };
            if (provider !== client_1.CredentialProvider.GOOGLE || !google)
                return base;
            const status = google.state === 'connected' ? 'CONNECTED' : google.state === 'disconnected' ? 'NOT_CONFIGURED' : 'NEEDS_REAUTH';
            return {
                ...base,
                status,
                hasAccessToken: google.connected,
                accessExpiresAt: google.expiresAt,
                lastRefreshAt: google.lastRefreshAt,
                lastError: google.lastError,
                google: { state: google.state, accountEmail: google.accountEmail, missingScopes: google.missingScopes },
                usesEnvFallback: !this.cfg(row).clientId,
            };
        });
    }
    async updateSettings(provider, input, userId) {
        const allowed = credential_types_1.EDITABLE_FIELDS[provider];
        const config = {};
        for (const key of allowed.config) {
            if (input.config && key in input.config) {
                const value = String(input.config[key] ?? '').trim();
                config[key] = value || undefined;
            }
        }
        if (config.graphVersion && !/^v\d+\.\d+$/.test(String(config.graphVersion))) {
            throw new common_1.BadRequestException('La versión de Graph debe tener la forma v21.0.');
        }
        const secrets = {};
        for (const key of allowed.secrets) {
            const value = String(input.secrets?.[key] ?? '').trim();
            if (value)
                secrets[key] = value;
        }
        const current = await this.row(provider);
        await this.save(provider, {
            config,
            ...(Object.keys(secrets).length ? { secrets } : {}),
            updatedById: userId,
            ...(current ? {} : { status: client_1.CredentialStatus.NOT_CONFIGURED }),
        });
        if (provider === client_1.CredentialProvider.GOOGLE)
            await this.googleAuth.reloadClientConfig();
        return this.viewOne(provider);
    }
    async viewOne(provider) {
        return (await this.view()).find((v) => v.provider === provider);
    }
    async getAccessToken(provider, opts = {}) {
        if (provider === client_1.CredentialProvider.GOOGLE)
            return this.googleGrant();
        let row = await this.row(provider);
        if (!row?.accessToken) {
            throw new common_1.ConflictException(`${LABEL[provider]} no está conectado. Conéctalo en Configuración → Conexiones.`);
        }
        if (row.status === client_1.CredentialStatus.NEEDS_REAUTH && !opts.force) {
            throw new common_1.ConflictException(`${LABEL[provider]} necesita reconectarse en Configuración → Conexiones: ${row.lastError ?? ''}`.trim());
        }
        const nearExpiry = provider === client_1.CredentialProvider.TIKTOK &&
            !!row.accessExpiresAt &&
            row.accessExpiresAt.getTime() - Date.now() < TIKTOK_REFRESH_BEFORE_MS;
        const forceAllowed = opts.force
            ? (await this.redis.set(`bre:cred-force:${provider}`, '1', 'EX', FORCE_REFRESH_EVERY_S, 'NX').catch(() => 'OK')) === 'OK'
            : false;
        if (nearExpiry || forceAllowed) {
            await this.withLock(provider, () => this.renew(provider));
            row = await this.row(provider);
            if (!row?.accessToken || row.status === client_1.CredentialStatus.NEEDS_REAUTH) {
                throw new common_1.ConflictException(`${LABEL[provider]} necesita reconectarse en Configuración → Conexiones: ${row?.lastError ?? ''}`.trim());
            }
        }
        return this.grant(row);
    }
    grant(row) {
        const extra = {};
        if (row.provider === client_1.CredentialProvider.META) {
            const c = this.cfg(row);
            Object.assign(extra, { pageId: c.pageId ?? null, igUserId: c.igUserId ?? null, graphVersion: c.graphVersion ?? credential_types_1.DEFAULT_GRAPH_VERSION });
        }
        else if (row.provider === client_1.CredentialProvider.TIKTOK) {
            extra.businessId = this.cfg(row).businessId ?? null;
        }
        else if (row.provider === client_1.CredentialProvider.WHATSAPP) {
            const c = this.cfg(row);
            Object.assign(extra, { phoneNumberId: c.phoneNumberId ?? null, wabaId: c.wabaId ?? null, graphVersion: c.graphVersion ?? credential_types_1.DEFAULT_GRAPH_VERSION });
        }
        return {
            provider: row.provider,
            accessToken: this.token(row.accessToken) ?? '',
            expiresAt: row.accessExpiresAt?.toISOString() ?? null,
            cacheTtlSeconds: (0, credential_types_1.cacheTtl)(row.accessExpiresAt),
            extra,
        };
    }
    async googleGrant() {
        try {
            const client = await this.googleAuth.getAuthorizedClient();
            const expiry = client.credentials.expiry_date ? new Date(client.credentials.expiry_date) : null;
            return {
                provider: client_1.CredentialProvider.GOOGLE,
                accessToken: client.credentials.access_token ?? '',
                expiresAt: expiry?.toISOString() ?? null,
                cacheTtlSeconds: (0, credential_types_1.cacheTtl)(expiry),
                extra: {},
            };
        }
        catch (error) {
            throw new common_1.ConflictException(error.message);
        }
    }
    async withLock(provider, fn) {
        const key = `bre:oauth-refresh-lock:${provider}`;
        const got = await this.redis.set(key, '1', 'EX', 30, 'NX').catch(() => 'OK');
        if (got !== 'OK') {
            for (let i = 0; i < 20; i += 1) {
                await new Promise((r) => setTimeout(r, 500));
                if (!(await this.redis.exists(key).catch(() => 0)))
                    return;
            }
            return;
        }
        try {
            await fn();
        }
        finally {
            await this.redis.del(key).catch(() => undefined);
        }
    }
    async renew(provider) {
        const row = await this.row(provider);
        if (!row)
            return;
        try {
            if (provider === client_1.CredentialProvider.TIKTOK)
                await this.refreshTikTok(row);
            else if (provider === client_1.CredentialProvider.META)
                await this.refreshMeta(row);
            else if (provider === client_1.CredentialProvider.WHATSAPP)
                await this.checkWhatsApp(row);
        }
        catch (error) {
            await this.handleProviderError(provider, error);
        }
    }
    async handleProviderError(provider, error) {
        const message = error.message?.slice(0, 500) ?? 'Error desconocido';
        const invalid = error instanceof credential_types_1.ProviderApiError ? error.isInvalidToken : false;
        this.logger.warn(`${LABEL[provider]}: ${invalid ? 'token inválido' : 'error al renovar'}: ${message}`);
        await this.save(provider, {
            status: invalid ? client_1.CredentialStatus.NEEDS_REAUTH : client_1.CredentialStatus.ERROR,
            lastError: message,
            lastCheckedAt: new Date(),
        });
        await this.report(provider);
        if (invalid)
            await this.warnAdminsOnce(provider, message);
    }
    meta(row) {
        return new meta_api_1.MetaApi(this.http, this.cfg(row).graphVersion ?? credential_types_1.DEFAULT_GRAPH_VERSION);
    }
    metaApp(row) {
        const appId = this.cfg(row).appId;
        const appSecret = this.sec(row).appSecret;
        if (!appId || !appSecret) {
            throw new common_1.BadRequestException('Primero guarda el App ID y el App Secret de Meta.');
        }
        return { appId, appSecret };
    }
    async refreshMeta(row) {
        const c = this.cfg(row);
        const userToken = this.token(row.userToken);
        if (userToken && c.pageId) {
            const page = await this.meta(row).page(c.pageId, userToken);
            await this.saveMetaPage(page, { token: userToken, expiresAt: row.userExpiresAt });
            return;
        }
        await this.checkMeta(row);
    }
    async checkMeta(row) {
        const { appId, appSecret } = this.metaApp(row);
        const api = this.meta(row);
        const pageToken = this.token(row.accessToken);
        if (!pageToken)
            return;
        const info = await api.debugToken({ appId, appSecret, token: pageToken });
        if (!info.isValid)
            throw new credential_types_1.ProviderApiError('Meta indica que el token de la página ya no es válido.', 400, 190);
        const userToken = this.token(row.userToken);
        let userUpdate = {};
        if (userToken && row.userExpiresAt && row.userExpiresAt.getTime() - Date.now() < META_USER_TOKEN_EXTEND_BEFORE_MS) {
            const extended = await api.extendUserToken({ appId, appSecret, token: userToken });
            userUpdate = { userToken: extended.token, userExpiresAt: extended.expiresAt };
        }
        await this.save(client_1.CredentialProvider.META, {
            ...userUpdate,
            accessExpiresAt: info.expiresAt,
            status: client_1.CredentialStatus.CONNECTED,
            lastError: null,
            lastCheckedAt: new Date(),
        });
        await this.report(client_1.CredentialProvider.META);
    }
    async connectUrl(provider) {
        const row = await this.row(provider);
        const state = (0, crypto_1.randomBytes)(24).toString('base64url');
        if (provider === client_1.CredentialProvider.GOOGLE)
            return { url: this.googleAuth.getAuthorizationUrl() };
        if (provider === client_1.CredentialProvider.META) {
            const { appId } = this.metaApp(row);
            await this.redis.set(`bre:oauth-state:${state}`, provider, 'EX', OAUTH_STATE_TTL_S);
            const c = this.cfg(row);
            return {
                url: this.meta(row).dialogUrl({
                    appId,
                    redirectUri: c.redirectUri || this.defaultRedirectUri(provider),
                    state,
                    version: c.graphVersion,
                }),
            };
        }
        if (provider === client_1.CredentialProvider.TIKTOK) {
            const c = this.cfg(row);
            if (!c.clientKey || !this.sec(row).clientSecret) {
                throw new common_1.BadRequestException('Primero guarda el App ID y el App Secret de TikTok.');
            }
            await this.redis.set(`bre:oauth-state:${state}`, provider, 'EX', OAUTH_STATE_TTL_S);
            return {
                url: new tiktok_api_1.TikTokApi(this.http).authorizeUrl({
                    clientKey: c.clientKey,
                    scopes: c.scopes,
                    redirectUri: c.redirectUri || this.defaultRedirectUri(provider),
                    state,
                }),
            };
        }
        throw new common_1.BadRequestException('WhatsApp Cloud API se conecta pegando el token del usuario del sistema.');
    }
    async handleCallback(provider, code, state, userId) {
        const key = `bre:oauth-state:${state}`;
        const saved = await this.redis.get(key);
        await this.redis.del(key);
        if (saved !== provider)
            throw new common_1.BadRequestException('El enlace de conexión venció o no es válido. Vuelve a intentarlo.');
        const row = await this.row(provider);
        if (provider === client_1.CredentialProvider.META) {
            const { appId, appSecret } = this.metaApp(row);
            const c = this.cfg(row);
            const api = this.meta(row);
            const short = await api.exchangeCode({ appId, appSecret, code, redirectUri: c.redirectUri || this.defaultRedirectUri(provider) });
            return this.finishMeta(short, c.pageId, userId);
        }
        if (provider === client_1.CredentialProvider.TIKTOK) {
            const c = this.cfg(row);
            const tokens = await new tiktok_api_1.TikTokApi(this.http).exchangeCode({
                clientKey: c.clientKey ?? '',
                clientSecret: this.sec(row).clientSecret ?? '',
                code,
                redirectUri: c.redirectUri || this.defaultRedirectUri(provider),
            });
            await this.saveTikTok(tokens, userId);
            return { connected: true, view: await this.viewOne(provider) };
        }
        throw new common_1.BadRequestException('Este proveedor no usa este retorno.');
    }
    async metaManual(userToken, pageId, userId) {
        const row = await this.row(client_1.CredentialProvider.META);
        this.metaApp(row);
        return this.finishMeta(userToken.trim(), pageId?.trim() || this.cfg(row).pageId, userId);
    }
    async finishMeta(userToken, pageId, userId) {
        const row = await this.row(client_1.CredentialProvider.META);
        const { appId, appSecret } = this.metaApp(row);
        const api = this.meta(row);
        const long = await api.extendUserToken({ appId, appSecret, token: userToken });
        if (pageId) {
            const page = await api.page(pageId, long.token);
            await this.saveMetaPage(page, long, userId);
            return { connected: true, view: await this.viewOne(client_1.CredentialProvider.META) };
        }
        const pages = await api.pages(long.token);
        if (!pages.length) {
            throw new common_1.BadRequestException('Meta no devolvió ninguna página para tu usuario. Escribe el ID de la página (Business Suite → Configuración → Páginas) y vuelve a conectar.');
        }
        if (pages.length === 1) {
            await this.saveMetaPage(pages[0], long, userId);
            return { connected: true, view: await this.viewOne(client_1.CredentialProvider.META) };
        }
        await this.save(client_1.CredentialProvider.META, { userToken: long.token, userExpiresAt: long.expiresAt, updatedById: userId });
        return {
            connected: false,
            needsPageSelection: true,
            pages: pages.map((p) => ({ id: p.id, name: p.name, igUsername: p.igUsername })),
        };
    }
    async selectMetaPage(pageId, userId) {
        const row = await this.row(client_1.CredentialProvider.META);
        const userToken = this.token(row?.userToken);
        if (!userToken)
            throw new common_1.BadRequestException('Vuelve a conectar Meta antes de elegir la página.');
        const page = await this.meta(row).page(pageId, userToken);
        await this.saveMetaPage(page, { token: userToken, expiresAt: row?.userExpiresAt ?? null }, userId);
        return { connected: true, view: await this.viewOne(client_1.CredentialProvider.META) };
    }
    async saveMetaPage(page, user, userId) {
        const row = await this.row(client_1.CredentialProvider.META);
        let expiresAt = null;
        try {
            const { appId, appSecret } = this.metaApp(row);
            expiresAt = (await this.meta(row).debugToken({ appId, appSecret, token: page.accessToken })).expiresAt;
        }
        catch {
        }
        await this.save(client_1.CredentialProvider.META, {
            config: { pageId: page.id, pageName: page.name, igUserId: page.igUserId ?? undefined, igUsername: page.igUsername ?? undefined },
            accessToken: page.accessToken,
            accessExpiresAt: expiresAt,
            userToken: user.token,
            userExpiresAt: user.expiresAt,
            status: client_1.CredentialStatus.CONNECTED,
            lastError: null,
            lastRefreshAt: new Date(),
            lastCheckedAt: new Date(),
            ...(userId !== undefined ? { updatedById: userId } : {}),
        });
        await this.report(client_1.CredentialProvider.META);
    }
    async subscribeMetaWebhooks(callbackUrl, userId) {
        if (!/^https:\/\//.test(callbackUrl))
            throw new common_1.BadRequestException('La URL del webhook debe empezar con https://');
        let row = await this.row(client_1.CredentialProvider.META);
        const { appId, appSecret } = this.metaApp(row);
        const c = this.cfg(row);
        const pageToken = this.token(row?.accessToken);
        if (!pageToken || !c.pageId)
            throw new common_1.BadRequestException('Primero conecta la página de Facebook.');
        const verifyToken = this.sec(row).webhookVerifyToken ?? (0, crypto_1.randomBytes)(24).toString('base64url');
        row = await this.save(client_1.CredentialProvider.META, { secrets: { webhookVerifyToken: verifyToken }, config: { webhookUrl: callbackUrl } });
        const api = this.meta(row);
        await api.subscribeApp({ appId, appSecret, object: 'page', fields: exports.PAGE_WEBHOOK_FIELDS, callbackUrl, verifyToken });
        await api.subscribeApp({
            appId,
            appSecret,
            object: 'instagram',
            fields: exports.INSTAGRAM_WEBHOOK_FIELDS,
            callbackUrl,
            verifyToken,
        });
        await api.subscribePage(c.pageId, pageToken, exports.PAGE_WEBHOOK_FIELDS);
        await this.save(client_1.CredentialProvider.META, { config: { webhookSubscribedAt: new Date().toISOString() }, updatedById: userId });
        return { subscribed: true, instagram: !!c.igUserId, view: await this.viewOne(client_1.CredentialProvider.META) };
    }
    async verifyMetaWebhook(mode, verifyToken, challenge) {
        const expected = this.sec(await this.row(client_1.CredentialProvider.META)).webhookVerifyToken ?? '';
        const a = Buffer.from(String(verifyToken ?? ''));
        const b = Buffer.from(expected);
        const ok = mode === 'subscribe' && b.length > 0 && a.length === b.length && (0, crypto_1.timingSafeEqual)(a, b);
        return { ok, challenge: ok ? challenge : null };
    }
    async recordMetaWebhookTest(object, field) {
        const receivedAt = new Date().toISOString();
        await this.save(client_1.CredentialProvider.META, { config: { webhookLastTestAt: receivedAt, webhookLastTestField: `${object}/${field}` } });
        return { ok: true, receivedAt };
    }
    async verifyMetaWebhookSignature(rawBodyBase64, signature) {
        const appSecret = this.sec(await this.row(client_1.CredentialProvider.META)).appSecret;
        if (!appSecret)
            return { valid: false };
        return { valid: (0, meta_api_1.verifyMetaSignature)(Buffer.from(rawBodyBase64 ?? '', 'base64'), signature, appSecret) };
    }
    async refreshTikTok(row) {
        const c = this.cfg(row);
        const refreshToken = this.token(row.refreshToken);
        if (!refreshToken)
            throw new credential_types_1.ProviderApiError('No hay refresh token de TikTok.', 400, 40105);
        const tokens = await new tiktok_api_1.TikTokApi(this.http).refresh({
            clientKey: c.clientKey ?? '',
            clientSecret: this.sec(row).clientSecret ?? '',
            refreshToken,
        });
        await this.saveTikTok(tokens);
    }
    async saveTikTok(tokens, userId) {
        await this.save(client_1.CredentialProvider.TIKTOK, {
            config: tokens.businessId ? { businessId: tokens.businessId } : {},
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
            accessExpiresAt: tokens.accessExpiresAt,
            refreshExpiresAt: tokens.refreshExpiresAt,
            status: client_1.CredentialStatus.CONNECTED,
            lastError: null,
            lastRefreshAt: new Date(),
            lastCheckedAt: new Date(),
            ...(userId !== undefined ? { updatedById: userId } : {}),
        });
        await this.report(client_1.CredentialProvider.TIKTOK);
    }
    async setWhatsAppToken(token, phoneNumberId, userId) {
        const row = await this.row(client_1.CredentialProvider.WHATSAPP);
        const c = this.cfg(row);
        const numberId = phoneNumberId?.trim() || c.phoneNumberId;
        if (!numberId)
            throw new common_1.BadRequestException('Falta el Phone Number ID del número de WhatsApp.');
        const info = await (0, whatsapp_api_1.whatsappPhoneInfo)(this.http, { phoneNumberId: numberId, token: token.trim(), version: c.graphVersion });
        await this.save(client_1.CredentialProvider.WHATSAPP, {
            config: { phoneNumberId: numberId, displayPhoneNumber: info.displayPhoneNumber ?? undefined, verifiedName: info.verifiedName ?? undefined, qualityRating: info.qualityRating ?? undefined },
            accessToken: token.trim(),
            accessExpiresAt: null,
            status: client_1.CredentialStatus.CONNECTED,
            lastError: null,
            lastCheckedAt: new Date(),
            updatedById: userId,
        });
        await this.report(client_1.CredentialProvider.WHATSAPP);
        return { connected: true, view: await this.viewOne(client_1.CredentialProvider.WHATSAPP) };
    }
    async checkWhatsApp(row) {
        const c = this.cfg(row);
        const token = this.token(row.accessToken);
        if (!token || !c.phoneNumberId)
            return;
        const info = await (0, whatsapp_api_1.whatsappPhoneInfo)(this.http, { phoneNumberId: c.phoneNumberId, token, version: c.graphVersion });
        await this.save(client_1.CredentialProvider.WHATSAPP, {
            config: { displayPhoneNumber: info.displayPhoneNumber ?? undefined, verifiedName: info.verifiedName ?? undefined, qualityRating: info.qualityRating ?? undefined },
            status: client_1.CredentialStatus.CONNECTED,
            lastError: null,
            lastCheckedAt: new Date(),
        });
        await this.report(client_1.CredentialProvider.WHATSAPP);
    }
    async test(provider) {
        if (provider === client_1.CredentialProvider.GOOGLE) {
            await this.googleAuth.ensureFreshToken();
            return this.viewOne(provider);
        }
        const row = await this.row(provider);
        if (!row?.accessToken)
            throw new common_1.BadRequestException(`${LABEL[provider]} no está conectado.`);
        try {
            if (provider === client_1.CredentialProvider.META)
                await this.checkMeta(row);
            else if (provider === client_1.CredentialProvider.WHATSAPP)
                await this.checkWhatsApp(row);
            else if (provider === client_1.CredentialProvider.TIKTOK)
                await this.refreshTikTok(row);
        }
        catch (error) {
            await this.handleProviderError(provider, error);
        }
        return this.viewOne(provider);
    }
    async disconnect(provider, userId) {
        if (provider === client_1.CredentialProvider.GOOGLE) {
            await this.googleAuth.disconnect();
            return this.viewOne(provider);
        }
        await this.save(provider, {
            accessToken: null,
            refreshToken: null,
            userToken: null,
            accessExpiresAt: null,
            refreshExpiresAt: null,
            userExpiresAt: null,
            status: client_1.CredentialStatus.NOT_CONFIGURED,
            lastError: null,
            updatedById: userId,
        });
        await this.report(provider);
        return this.viewOne(provider);
    }
    async checkAll() {
        const lock = await this.redis.set('bre:cred-check-lock', '1', 'EX', 600, 'NX').catch(() => null);
        if (lock !== 'OK')
            return;
        try {
            const now = Date.now();
            const rows = await this.prisma.integrationCredential.findMany({ where: { accessToken: { not: null } } });
            for (const row of rows) {
                const stale = (every) => !row.lastCheckedAt || now - row.lastCheckedAt.getTime() > every;
                if (row.provider === client_1.CredentialProvider.TIKTOK) {
                    if (row.accessExpiresAt && row.accessExpiresAt.getTime() - now < TIKTOK_REFRESH_BEFORE_MS) {
                        await this.withLock(row.provider, () => this.renew(row.provider));
                    }
                    if (row.refreshExpiresAt && row.refreshExpiresAt.getTime() - now < TIKTOK_REFRESH_TOKEN_WARN_MS) {
                        await this.save(row.provider, { status: client_1.CredentialStatus.EXPIRING });
                        await this.warnAdminsOnce(row.provider, 'La autorización de TikTok vence en menos de 7 días: vuelve a conectarla.');
                    }
                }
                else if (row.provider === client_1.CredentialProvider.META && stale(META_CHECK_EVERY_MS)) {
                    await this.withLock(row.provider, async () => {
                        try {
                            await this.checkMeta(row);
                        }
                        catch (error) {
                            await this.handleProviderError(row.provider, error);
                        }
                    });
                }
                else if (row.provider === client_1.CredentialProvider.WHATSAPP && stale(WHATSAPP_CHECK_EVERY_MS)) {
                    await this.renew(row.provider);
                }
            }
        }
        catch (error) {
            this.logger.error(`Revisión de credenciales: ${error.message}`);
        }
        finally {
            await this.redis.del('bre:cred-check-lock').catch(() => undefined);
        }
    }
    async report(provider) {
        const row = await this.row(provider);
        if (!row)
            return;
        const write = (source, meta) => this.prisma.integrationStatus.upsert({
            where: { source },
            create: { source, credentialExpiresAt: row.accessExpiresAt, lastError: row.lastError, meta: meta, reportedAt: new Date() },
            update: { credentialExpiresAt: row.accessExpiresAt, lastError: row.lastError, meta: meta, reportedAt: new Date() },
        });
        const base = { credentialStatus: row.status };
        if (provider === client_1.CredentialProvider.META) {
            const c = this.cfg(row);
            await write(client_1.IntegrationSource.META, { ...base, page: c.pageName ?? null });
            if (c.igUserId)
                await write(client_1.IntegrationSource.INSTAGRAM, { ...base, instagram: c.igUsername ?? c.igUserId });
        }
        else if (provider === client_1.CredentialProvider.TIKTOK) {
            await write(client_1.IntegrationSource.TIKTOK, { ...base, refreshExpiresAt: row.refreshExpiresAt?.toISOString() ?? null });
        }
        else if (provider === client_1.CredentialProvider.WHATSAPP) {
            const c = this.cfg(row);
            await write(client_1.IntegrationSource.WHATSAPP, { ...base, number: c.displayPhoneNumber ?? null, whatsappQuality: c.qualityRating ?? null });
        }
    }
    async warnAdminsOnce(provider, detail) {
        const first = await this.redis.set(`bre:cred-warned:${provider}`, '1', 'EX', 12 * 3600, 'NX').catch(() => null);
        if (first !== 'OK')
            return;
        const admins = await this.prisma.user.findMany({ where: { type: client_1.UserType.ADMIN, isActive: true }, select: { id: true } });
        for (const a of admins) {
            await this.notifications
                .createForUser({
                userId: a.id,
                title: `Reconecta ${LABEL[provider]}`,
                message: `La conexión con ${LABEL[provider]} dejó de funcionar: ${detail.slice(0, 200)}`,
                path: '/admin/configuracion?tab=connections',
                actionType: client_1.NotificationActionType.NAVIGATE,
            })
                .catch(() => undefined);
        }
    }
};
exports.IntegrationCredentialsService = IntegrationCredentialsService;
__decorate([
    (0, schedule_1.Cron)('*/30 * * * *'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], IntegrationCredentialsService.prototype, "checkAll", null);
exports.IntegrationCredentialsService = IntegrationCredentialsService = IntegrationCredentialsService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(5, (0, common_1.Inject)(redis_module_1.REDIS_CLIENT)),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        credentials_crypto_service_1.CredentialsCryptoService,
        config_1.ConfigService,
        google_auth_service_1.GoogleAuthService,
        notifications_service_1.NotificationsService, Function])
], IntegrationCredentialsService);
//# sourceMappingURL=integration-credentials.service.js.map