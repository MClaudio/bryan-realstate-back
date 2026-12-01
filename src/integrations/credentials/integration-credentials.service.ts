import { BadRequestException, ConflictException, Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import {
  CredentialProvider,
  CredentialStatus,
  IntegrationCredential,
  IntegrationSource,
  NotificationActionType,
  Prisma,
  UserType,
} from '@prisma/client';
import { randomBytes, timingSafeEqual } from 'crypto';
import type Redis from 'ioredis';
import { PrismaService } from '../../prisma/prisma.service';
import { REDIS_CLIENT } from '../../redis/redis.module';
import { NotificationsService } from '../../notifications/notifications.service';
import { GoogleAuthService } from '../../google-auth/google-auth.service';
import { CredentialsCryptoService } from './credentials-crypto.service';
import {
  cacheTtl,
  DEFAULT_GRAPH_VERSION,
  EDITABLE_FIELDS,
  GoogleConfig,
  GoogleSecrets,
  mask,
  MetaConfig,
  MetaSecrets,
  ProviderApiError,
  TikTokConfig,
  TikTokSecrets,
  TokenGrant,
  WhatsAppConfig,
} from './credential-types';
import { FetchFn } from './provider-http';
import { MetaApi, MetaPage, verifyMetaSignature } from './providers/meta-api';
import { TikTokApi } from './providers/tiktok-api';
import { whatsappPhoneInfo } from './providers/whatsapp-api';

const H = 3600_000;
const TIKTOK_REFRESH_BEFORE_MS = 12 * H;
const TIKTOK_REFRESH_TOKEN_WARN_MS = 7 * 24 * H;
const META_USER_TOKEN_EXTEND_BEFORE_MS = 10 * 24 * H;
const META_CHECK_EVERY_MS = 24 * H;
const WHATSAPP_CHECK_EVERY_MS = 6 * H;
const OAUTH_STATE_TTL_S = 600;
const FORCE_REFRESH_EVERY_S = 60;
/** Comentarios para la plataforma + mensajería que BRE-10 reenvía a Chatwoot (comparten la app de Meta). */
export const INSTAGRAM_WEBHOOK_FIELDS = 'comments,messages,messaging_postbacks,messaging_seen';
/**
 * Página de Facebook: "feed" (comentarios, plataforma) + los campos de Messenger que suscribe Chatwoot
 * (Channel::FacebookPage#subscribe). Suscribir la página reemplaza la lista de campos de la app: si aquí
 * solo fuera "feed", Chatwoot dejaría de recibir los mensajes de Messenger.
 */
export const PAGE_WEBHOOK_FIELDS =
  'feed,messages,messaging_postbacks,message_deliveries,message_echoes,message_reads,standby,messaging_handovers';

const PROVIDERS: CredentialProvider[] = [
  CredentialProvider.META,
  CredentialProvider.WHATSAPP,
  CredentialProvider.TIKTOK,
  CredentialProvider.GOOGLE,
];

const LABEL: Record<CredentialProvider, string> = { META: 'Meta (Facebook e Instagram)', TIKTOK: 'TikTok', WHATSAPP: 'WhatsApp Cloud API', GOOGLE: 'Google' };

type TokenFields = {
  accessToken?: string | null;
  refreshToken?: string | null;
  userToken?: string | null;
};

type SaveInput = TokenFields & {
  config?: Record<string, unknown>;
  secrets?: Record<string, unknown>;
  accessExpiresAt?: Date | null;
  refreshExpiresAt?: Date | null;
  userExpiresAt?: Date | null;
  status?: CredentialStatus;
  lastRefreshAt?: Date | null;
  lastCheckedAt?: Date | null;
  lastError?: string | null;
  updatedById?: string | null;
};

/**
 * Claves y tokens de terceros guardados CIFRADOS en el backend (Google, Meta, TikTok, WhatsApp Cloud).
 * - n8n pide el token vigente con `getAccessToken` (vía /api/internal/credentials/token) y lo cachea en Redis.
 * - Los tokens se renuevan solos (cron cada 30 min) y, si dejan de servir, la conexión pasa a NEEDS_REAUTH y se
 *   avisa a los administradores.
 * - Al frontend solo llega información enmascarada: nunca un secreto ni un token.
 */
@Injectable()
export class IntegrationCredentialsService {
  private readonly logger = new Logger(IntegrationCredentialsService.name);
  /** Reemplazable en pruebas. */
  http: FetchFn = (input, init) => fetch(input, init);

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CredentialsCryptoService,
    private readonly config: ConfigService,
    private readonly googleAuth: GoogleAuthService,
    private readonly notifications: NotificationsService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  // ── Lectura y guardado ───────────────────────────────────────────────────────────────

  private row(provider: CredentialProvider) {
    return this.prisma.integrationCredential.findUnique({ where: { provider } });
  }

  private cfg<T>(row: IntegrationCredential | null): T {
    return ((row?.config ?? {}) as unknown) as T;
  }

  private sec<T>(row: IntegrationCredential | null): T {
    return this.crypto.decryptJson<T>(row?.secrets, {} as T);
  }

  private token(value: string | null | undefined): string | null {
    return this.crypto.open(value);
  }

  /** Guarda: mezcla config/secretos con lo existente y cifra los tokens que vengan. */
  private async save(provider: CredentialProvider, input: SaveInput): Promise<IntegrationCredential> {
    const current = await this.row(provider);
    const data: Prisma.IntegrationCredentialUncheckedCreateInput = { provider };
    if (input.config) data.config = { ...this.cfg<object>(current), ...input.config } as Prisma.InputJsonValue;
    if (input.secrets) data.secrets = this.crypto.encryptJson({ ...this.sec<object>(current), ...input.secrets });
    for (const key of ['accessToken', 'refreshToken', 'userToken'] as const) {
      if (input[key] !== undefined) data[key] = this.crypto.encryptOrNull(input[key]);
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
    ] as const) {
      if (input[key] !== undefined) (data as Record<string, unknown>)[key] = input[key];
    }
    const { provider: _p, ...update } = data;
    return this.prisma.integrationCredential.upsert({ where: { provider }, create: data, update });
  }

  private frontUrl(): string {
    return String(this.config.get<string>('FRONT_URL') || this.config.get<string>('FRONTEND_URL') || '').replace(/\/+$/, '');
  }

  defaultRedirectUri(provider: CredentialProvider): string {
    return `${this.frontUrl()}/oauth/${provider.toLowerCase()}/callback`;
  }

  // ── Vista para Configuración → Conexiones (enmascarada) ──────────────────────────────

  async view() {
    const rows = await this.prisma.integrationCredential.findMany();
    const byProvider = new Map(rows.map((r) => [r.provider, r]));
    const google = await this.googleAuth.getTokenStatus().catch(() => null);

    return PROVIDERS.map((provider) => {
      const row = byProvider.get(provider) ?? null;
      const secrets = this.sec<Record<string, string>>(row);
      const maskedSecrets = Object.fromEntries(
        EDITABLE_FIELDS[provider].secrets.map((k) => [k, mask(secrets[k])]),
      );
      const base = {
        provider,
        label: LABEL[provider],
        status: row?.status ?? CredentialStatus.NOT_CONFIGURED,
        config: this.cfg<Record<string, unknown>>(row),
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
      if (provider !== CredentialProvider.GOOGLE || !google) return base;
      // Google: la sesión vive en google_auth_tokens (contactos y calendario).
      const status: CredentialStatus =
        google.state === 'connected' ? 'CONNECTED' : google.state === 'disconnected' ? 'NOT_CONFIGURED' : 'NEEDS_REAUTH';
      return {
        ...base,
        status,
        hasAccessToken: google.connected,
        accessExpiresAt: google.expiresAt,
        lastRefreshAt: google.lastRefreshAt,
        lastError: google.lastError,
        google: { state: google.state, accountEmail: google.accountEmail, missingScopes: google.missingScopes },
        usesEnvFallback: !this.cfg<GoogleConfig>(row).clientId,
      };
    });
  }

  /** Guarda los datos editables (App ID, App Secret, Client Key…). Los secretos vacíos no borran el guardado. */
  async updateSettings(
    provider: CredentialProvider,
    input: { config?: Record<string, unknown>; secrets?: Record<string, unknown> },
    userId: string | null,
  ) {
    const allowed = EDITABLE_FIELDS[provider];
    const config: Record<string, unknown> = {};
    for (const key of allowed.config) {
      if (input.config && key in input.config) {
        const value = String(input.config[key] ?? '').trim();
        config[key] = value || undefined;
      }
    }
    if (config.graphVersion && !/^v\d+\.\d+$/.test(String(config.graphVersion))) {
      throw new BadRequestException('La versión de Graph debe tener la forma v21.0.');
    }
    const secrets: Record<string, unknown> = {};
    for (const key of allowed.secrets) {
      const value = String(input.secrets?.[key] ?? '').trim();
      if (value) secrets[key] = value;
    }
    const current = await this.row(provider);
    await this.save(provider, {
      config,
      ...(Object.keys(secrets).length ? { secrets } : {}),
      updatedById: userId,
      ...(current ? {} : { status: CredentialStatus.NOT_CONFIGURED }),
    });
    if (provider === CredentialProvider.GOOGLE) await this.googleAuth.reloadClientConfig();
    return this.viewOne(provider);
  }

  private async viewOne(provider: CredentialProvider) {
    return (await this.view()).find((v) => v.provider === provider);
  }

  // ── Token para n8n ───────────────────────────────────────────────────────────────────

  async getAccessToken(provider: CredentialProvider, opts: { force?: boolean } = {}): Promise<TokenGrant> {
    if (provider === CredentialProvider.GOOGLE) return this.googleGrant();

    let row = await this.row(provider);
    if (!row?.accessToken) {
      throw new ConflictException(`${LABEL[provider]} no está conectado. Conéctalo en Configuración → Conexiones.`);
    }
    if (row.status === CredentialStatus.NEEDS_REAUTH && !opts.force) {
      throw new ConflictException(`${LABEL[provider]} necesita reconectarse en Configuración → Conexiones: ${row.lastError ?? ''}`.trim());
    }

    const nearExpiry =
      provider === CredentialProvider.TIKTOK &&
      !!row.accessExpiresAt &&
      row.accessExpiresAt.getTime() - Date.now() < TIKTOK_REFRESH_BEFORE_MS;
    // `force` (el proveedor dijo que el token no sirve) se atiende como mucho una vez por minuto.
    const forceAllowed = opts.force
      ? (await this.redis.set(`bre:cred-force:${provider}`, '1', 'EX', FORCE_REFRESH_EVERY_S, 'NX').catch(() => 'OK')) === 'OK'
      : false;

    if (nearExpiry || forceAllowed) {
      await this.withLock(provider, () => this.renew(provider));
      row = await this.row(provider);
      if (!row?.accessToken || row.status === CredentialStatus.NEEDS_REAUTH) {
        throw new ConflictException(`${LABEL[provider]} necesita reconectarse en Configuración → Conexiones: ${row?.lastError ?? ''}`.trim());
      }
    }
    return this.grant(row);
  }

  private grant(row: IntegrationCredential): TokenGrant {
    const extra: Record<string, string | null> = {};
    if (row.provider === CredentialProvider.META) {
      const c = this.cfg<MetaConfig>(row);
      Object.assign(extra, { pageId: c.pageId ?? null, igUserId: c.igUserId ?? null, graphVersion: c.graphVersion ?? DEFAULT_GRAPH_VERSION });
    } else if (row.provider === CredentialProvider.TIKTOK) {
      extra.businessId = this.cfg<TikTokConfig>(row).businessId ?? null;
    } else if (row.provider === CredentialProvider.WHATSAPP) {
      const c = this.cfg<WhatsAppConfig>(row);
      Object.assign(extra, { phoneNumberId: c.phoneNumberId ?? null, wabaId: c.wabaId ?? null, graphVersion: c.graphVersion ?? DEFAULT_GRAPH_VERSION });
    }
    return {
      provider: row.provider,
      accessToken: this.token(row.accessToken) ?? '',
      expiresAt: row.accessExpiresAt?.toISOString() ?? null,
      cacheTtlSeconds: cacheTtl(row.accessExpiresAt),
      extra,
    };
  }

  private async googleGrant(): Promise<TokenGrant> {
    try {
      const client = await this.googleAuth.getAuthorizedClient();
      const expiry = client.credentials.expiry_date ? new Date(client.credentials.expiry_date) : null;
      return {
        provider: CredentialProvider.GOOGLE,
        accessToken: client.credentials.access_token ?? '',
        expiresAt: expiry?.toISOString() ?? null,
        cacheTtlSeconds: cacheTtl(expiry),
        extra: {},
      };
    } catch (error) {
      throw new ConflictException((error as Error).message);
    }
  }

  /** Evita renovar dos veces a la vez el mismo proveedor (varias ejecuciones de n8n en paralelo). */
  private async withLock(provider: CredentialProvider, fn: () => Promise<void>): Promise<void> {
    const key = `bre:oauth-refresh-lock:${provider}`;
    const got = await this.redis.set(key, '1', 'EX', 30, 'NX').catch(() => 'OK');
    if (got !== 'OK') {
      // Otro proceso está renovando: se espera a que termine (máx. ~10 s) y se usa su resultado.
      for (let i = 0; i < 20; i += 1) {
        await new Promise((r) => setTimeout(r, 500));
        if (!(await this.redis.exists(key).catch(() => 0))) return;
      }
      return;
    }
    try {
      await fn();
    } finally {
      await this.redis.del(key).catch(() => undefined);
    }
  }

  /** Renueva o vuelve a validar según el proveedor. Si el token ya no sirve, marca NEEDS_REAUTH. */
  private async renew(provider: CredentialProvider): Promise<void> {
    const row = await this.row(provider);
    if (!row) return;
    try {
      if (provider === CredentialProvider.TIKTOK) await this.refreshTikTok(row);
      else if (provider === CredentialProvider.META) await this.refreshMeta(row);
      else if (provider === CredentialProvider.WHATSAPP) await this.checkWhatsApp(row);
    } catch (error) {
      await this.handleProviderError(provider, error);
    }
  }

  private async handleProviderError(provider: CredentialProvider, error: unknown): Promise<void> {
    const message = (error as Error).message?.slice(0, 500) ?? 'Error desconocido';
    const invalid = error instanceof ProviderApiError ? error.isInvalidToken : false;
    this.logger.warn(`${LABEL[provider]}: ${invalid ? 'token inválido' : 'error al renovar'}: ${message}`);
    await this.save(provider, {
      status: invalid ? CredentialStatus.NEEDS_REAUTH : CredentialStatus.ERROR,
      lastError: message,
      lastCheckedAt: new Date(),
    });
    await this.report(provider);
    if (invalid) await this.warnAdminsOnce(provider, message);
  }

  // ── Meta ─────────────────────────────────────────────────────────────────────────────

  private meta(row: IntegrationCredential | null): MetaApi {
    return new MetaApi(this.http, this.cfg<MetaConfig>(row).graphVersion ?? DEFAULT_GRAPH_VERSION);
  }

  private metaApp(row: IntegrationCredential | null): { appId: string; appSecret: string } {
    const appId = this.cfg<MetaConfig>(row).appId;
    const appSecret = this.sec<MetaSecrets>(row).appSecret;
    if (!appId || !appSecret) {
      throw new BadRequestException('Primero guarda el App ID y el App Secret de Meta.');
    }
    return { appId, appSecret };
  }

  /** Vuelve a pedir el token de la página con el token de usuario largo; si no hay, valida el actual. */
  private async refreshMeta(row: IntegrationCredential): Promise<void> {
    const c = this.cfg<MetaConfig>(row);
    const userToken = this.token(row.userToken);
    if (userToken && c.pageId) {
      const page = await this.meta(row).page(c.pageId, userToken);
      await this.saveMetaPage(page, { token: userToken, expiresAt: row.userExpiresAt });
      return;
    }
    await this.checkMeta(row);
  }

  /** Revisión diaria: el token de la página sigue siendo válido y el de usuario no está por vencer. */
  private async checkMeta(row: IntegrationCredential): Promise<void> {
    const { appId, appSecret } = this.metaApp(row);
    const api = this.meta(row);
    const pageToken = this.token(row.accessToken);
    if (!pageToken) return;
    const info = await api.debugToken({ appId, appSecret, token: pageToken });
    if (!info.isValid) throw new ProviderApiError('Meta indica que el token de la página ya no es válido.', 400, 190);

    const userToken = this.token(row.userToken);
    let userUpdate: SaveInput = {};
    if (userToken && row.userExpiresAt && row.userExpiresAt.getTime() - Date.now() < META_USER_TOKEN_EXTEND_BEFORE_MS) {
      const extended = await api.extendUserToken({ appId, appSecret, token: userToken });
      userUpdate = { userToken: extended.token, userExpiresAt: extended.expiresAt };
    }
    await this.save(CredentialProvider.META, {
      ...userUpdate,
      accessExpiresAt: info.expiresAt,
      status: CredentialStatus.CONNECTED,
      lastError: null,
      lastCheckedAt: new Date(),
    });
    await this.report(CredentialProvider.META);
  }

  async connectUrl(provider: CredentialProvider): Promise<{ url: string }> {
    const row = await this.row(provider);
    const state = randomBytes(24).toString('base64url');
    if (provider === CredentialProvider.GOOGLE) return { url: this.googleAuth.getAuthorizationUrl() };
    if (provider === CredentialProvider.META) {
      const { appId } = this.metaApp(row);
      await this.redis.set(`bre:oauth-state:${state}`, provider, 'EX', OAUTH_STATE_TTL_S);
      const c = this.cfg<MetaConfig>(row);
      return {
        url: this.meta(row).dialogUrl({
          appId,
          redirectUri: c.redirectUri || this.defaultRedirectUri(provider),
          state,
          version: c.graphVersion,
        }),
      };
    }
    if (provider === CredentialProvider.TIKTOK) {
      const c = this.cfg<TikTokConfig>(row);
      if (!c.clientKey || !this.sec<TikTokSecrets>(row).clientSecret) {
        throw new BadRequestException('Primero guarda el Client Key y el Client Secret de TikTok.');
      }
      await this.redis.set(`bre:oauth-state:${state}`, provider, 'EX', OAUTH_STATE_TTL_S);
      return {
        url: new TikTokApi(this.http).authorizeUrl({
          clientKey: c.clientKey,
          scopes: c.scopes,
          redirectUri: c.redirectUri || this.defaultRedirectUri(provider),
          state,
        }),
      };
    }
    throw new BadRequestException('WhatsApp Cloud API se conecta pegando el token del usuario del sistema.');
  }

  /** Retorno del OAuth: el state es de un solo uso y debe corresponder al proveedor. */
  async handleCallback(provider: CredentialProvider, code: string, state: string, userId: string | null) {
    const key = `bre:oauth-state:${state}`;
    const saved = await this.redis.get(key);
    await this.redis.del(key);
    if (saved !== provider) throw new BadRequestException('El enlace de conexión venció o no es válido. Vuelve a intentarlo.');

    const row = await this.row(provider);
    if (provider === CredentialProvider.META) {
      const { appId, appSecret } = this.metaApp(row);
      const c = this.cfg<MetaConfig>(row);
      const api = this.meta(row);
      const short = await api.exchangeCode({ appId, appSecret, code, redirectUri: c.redirectUri || this.defaultRedirectUri(provider) });
      return this.finishMeta(short, c.pageId, userId);
    }
    if (provider === CredentialProvider.TIKTOK) {
      const c = this.cfg<TikTokConfig>(row);
      const tokens = await new TikTokApi(this.http).exchangeCode({
        clientKey: c.clientKey ?? '',
        clientSecret: this.sec<TikTokSecrets>(row).clientSecret ?? '',
        code,
        redirectUri: c.redirectUri || this.defaultRedirectUri(provider),
      });
      await this.saveTikTok(tokens, userId);
      return { connected: true, view: await this.viewOne(provider) };
    }
    throw new BadRequestException('Este proveedor no usa este retorno.');
  }

  /** Modo manual: se pega un token de usuario (corto o largo) y, opcionalmente, el ID de la página. */
  async metaManual(userToken: string, pageId: string | undefined, userId: string | null) {
    const row = await this.row(CredentialProvider.META);
    this.metaApp(row);
    return this.finishMeta(userToken.trim(), pageId?.trim() || this.cfg<MetaConfig>(row).pageId, userId);
  }

  /** Token de usuario → largo → token de la página (que así no caduca). Si hay varias páginas, se pide elegir. */
  private async finishMeta(userToken: string, pageId: string | undefined, userId: string | null) {
    const row = await this.row(CredentialProvider.META);
    const { appId, appSecret } = this.metaApp(row);
    const api = this.meta(row);
    const long = await api.extendUserToken({ appId, appSecret, token: userToken });
    if (pageId) {
      const page = await api.page(pageId, long.token);
      await this.saveMetaPage(page, long, userId);
      return { connected: true, view: await this.viewOne(CredentialProvider.META) };
    }
    const pages = await api.pages(long.token);
    if (!pages.length) {
      throw new BadRequestException(
        'Meta no devolvió ninguna página para tu usuario. Escribe el ID de la página (Business Suite → Configuración → Páginas) y vuelve a conectar.',
      );
    }
    if (pages.length === 1) {
      await this.saveMetaPage(pages[0], long, userId);
      return { connected: true, view: await this.viewOne(CredentialProvider.META) };
    }
    await this.save(CredentialProvider.META, { userToken: long.token, userExpiresAt: long.expiresAt, updatedById: userId });
    return {
      connected: false,
      needsPageSelection: true,
      pages: pages.map((p) => ({ id: p.id, name: p.name, igUsername: p.igUsername })),
    };
  }

  /** Elegir la página cuando el usuario administra varias. */
  async selectMetaPage(pageId: string, userId: string | null) {
    const row = await this.row(CredentialProvider.META);
    const userToken = this.token(row?.userToken);
    if (!userToken) throw new BadRequestException('Vuelve a conectar Meta antes de elegir la página.');
    const page = await this.meta(row).page(pageId, userToken);
    await this.saveMetaPage(page, { token: userToken, expiresAt: row?.userExpiresAt ?? null }, userId);
    return { connected: true, view: await this.viewOne(CredentialProvider.META) };
  }

  private async saveMetaPage(page: MetaPage, user: { token: string; expiresAt: Date | null }, userId?: string | null) {
    const row = await this.row(CredentialProvider.META);
    let expiresAt: Date | null = null;
    try {
      const { appId, appSecret } = this.metaApp(row);
      expiresAt = (await this.meta(row).debugToken({ appId, appSecret, token: page.accessToken })).expiresAt;
    } catch {
      // la verificación es informativa: si falla, igual se guarda la página
    }
    await this.save(CredentialProvider.META, {
      config: { pageId: page.id, pageName: page.name, igUserId: page.igUserId ?? undefined, igUsername: page.igUsername ?? undefined },
      accessToken: page.accessToken,
      accessExpiresAt: expiresAt,
      userToken: user.token,
      userExpiresAt: user.expiresAt,
      status: CredentialStatus.CONNECTED,
      lastError: null,
      lastRefreshAt: new Date(),
      lastCheckedAt: new Date(),
      ...(userId !== undefined ? { updatedById: userId } : {}),
    });
    await this.report(CredentialProvider.META);
  }

  /**
   * Suscribe la app a los webhooks (page/feed e instagram/comments) apuntando a BRE-10, y activa la página.
   * El verify token se guarda ANTES: Meta llama de inmediato a la URL para verificarla.
   */
  async subscribeMetaWebhooks(callbackUrl: string, userId: string | null) {
    if (!/^https:\/\//.test(callbackUrl)) throw new BadRequestException('La URL del webhook debe empezar con https://');
    let row = await this.row(CredentialProvider.META);
    const { appId, appSecret } = this.metaApp(row);
    const c = this.cfg<MetaConfig>(row);
    const pageToken = this.token(row?.accessToken);
    if (!pageToken || !c.pageId) throw new BadRequestException('Primero conecta la página de Facebook.');

    const verifyToken = this.sec<MetaSecrets>(row).webhookVerifyToken ?? randomBytes(24).toString('base64url');
    row = await this.save(CredentialProvider.META, { secrets: { webhookVerifyToken: verifyToken }, config: { webhookUrl: callbackUrl } });

    const api = this.meta(row);
    // La app la comparte Chatwoot: sus mensajes directos (Messenger e Instagram) llegan por esta misma URL y
    // BRE-10 se los reenvía. Meta admite una sola URL por objeto en cada app.
    await api.subscribeApp({ appId, appSecret, object: 'page', fields: PAGE_WEBHOOK_FIELDS, callbackUrl, verifyToken });
    // Siempre, aunque la página no tenga Instagram.
    await api.subscribeApp({
      appId,
      appSecret,
      object: 'instagram',
      fields: INSTAGRAM_WEBHOOK_FIELDS,
      callbackUrl,
      verifyToken,
    });
    await api.subscribePage(c.pageId, pageToken, PAGE_WEBHOOK_FIELDS);
    await this.save(CredentialProvider.META, { config: { webhookSubscribedAt: new Date().toISOString() }, updatedById: userId });
    return { subscribed: true, instagram: !!c.igUserId, view: await this.viewOne(CredentialProvider.META) };
  }

  /** Verificación del webhook (GET de Meta con hub.challenge), reenviada por n8n. */
  async verifyMetaWebhook(mode: string, verifyToken: string, challenge: string): Promise<{ ok: boolean; challenge: string | null }> {
    const expected = this.sec<MetaSecrets>(await this.row(CredentialProvider.META)).webhookVerifyToken ?? '';
    const a = Buffer.from(String(verifyToken ?? ''));
    const b = Buffer.from(expected);
    const ok = mode === 'subscribe' && b.length > 0 && a.length === b.length && timingSafeEqual(a, b);
    return { ok, challenge: ok ? challenge : null };
  }

  /**
   * Ejemplo del botón "Probar" del panel de Webhooks de Meta, ya con la firma validada por BRE-10.
   * Solo deja constancia de que el camino Meta → n8n → backend funciona: no crea comentarios ni leads.
   */
  async recordMetaWebhookTest(object: string, field: string): Promise<{ ok: true; receivedAt: string }> {
    const receivedAt = new Date().toISOString();
    await this.save(CredentialProvider.META, { config: { webhookLastTestAt: receivedAt, webhookLastTestField: `${object}/${field}` } });
    return { ok: true, receivedAt };
  }

  /** Firma de un evento de Meta reenviado por n8n con el cuerpo crudo en base64. */
  async verifyMetaWebhookSignature(rawBodyBase64: string, signature: string): Promise<{ valid: boolean }> {
    const appSecret = this.sec<MetaSecrets>(await this.row(CredentialProvider.META)).appSecret;
    if (!appSecret) return { valid: false };
    return { valid: verifyMetaSignature(Buffer.from(rawBodyBase64 ?? '', 'base64'), signature, appSecret) };
  }

  // ── TikTok ───────────────────────────────────────────────────────────────────────────

  private async refreshTikTok(row: IntegrationCredential): Promise<void> {
    const c = this.cfg<TikTokConfig>(row);
    const refreshToken = this.token(row.refreshToken);
    if (!refreshToken) throw new ProviderApiError('No hay refresh token de TikTok.', 400, 40105);
    const tokens = await new TikTokApi(this.http).refresh({
      clientKey: c.clientKey ?? '',
      clientSecret: this.sec<TikTokSecrets>(row).clientSecret ?? '',
      refreshToken,
    });
    await this.saveTikTok(tokens);
  }

  private async saveTikTok(tokens: Awaited<ReturnType<TikTokApi['refresh']>>, userId?: string | null) {
    await this.save(CredentialProvider.TIKTOK, {
      config: tokens.businessId ? { businessId: tokens.businessId } : {},
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      accessExpiresAt: tokens.accessExpiresAt,
      refreshExpiresAt: tokens.refreshExpiresAt,
      status: CredentialStatus.CONNECTED,
      lastError: null,
      lastRefreshAt: new Date(),
      lastCheckedAt: new Date(),
      ...(userId !== undefined ? { updatedById: userId } : {}),
    });
    await this.report(CredentialProvider.TIKTOK);
  }

  // ── WhatsApp Cloud API ───────────────────────────────────────────────────────────────

  /** Token del usuario del sistema (permanente). Se valida leyendo el número antes de guardarlo. */
  async setWhatsAppToken(token: string, phoneNumberId: string | undefined, userId: string | null) {
    const row = await this.row(CredentialProvider.WHATSAPP);
    const c = this.cfg<WhatsAppConfig>(row);
    const numberId = phoneNumberId?.trim() || c.phoneNumberId;
    if (!numberId) throw new BadRequestException('Falta el Phone Number ID del número de WhatsApp.');
    const info = await whatsappPhoneInfo(this.http, { phoneNumberId: numberId, token: token.trim(), version: c.graphVersion });
    await this.save(CredentialProvider.WHATSAPP, {
      config: { phoneNumberId: numberId, displayPhoneNumber: info.displayPhoneNumber ?? undefined, verifiedName: info.verifiedName ?? undefined, qualityRating: info.qualityRating ?? undefined },
      accessToken: token.trim(),
      accessExpiresAt: null,
      status: CredentialStatus.CONNECTED,
      lastError: null,
      lastCheckedAt: new Date(),
      updatedById: userId,
    });
    await this.report(CredentialProvider.WHATSAPP);
    return { connected: true, view: await this.viewOne(CredentialProvider.WHATSAPP) };
  }

  private async checkWhatsApp(row: IntegrationCredential): Promise<void> {
    const c = this.cfg<WhatsAppConfig>(row);
    const token = this.token(row.accessToken);
    if (!token || !c.phoneNumberId) return;
    const info = await whatsappPhoneInfo(this.http, { phoneNumberId: c.phoneNumberId, token, version: c.graphVersion });
    await this.save(CredentialProvider.WHATSAPP, {
      config: { displayPhoneNumber: info.displayPhoneNumber ?? undefined, verifiedName: info.verifiedName ?? undefined, qualityRating: info.qualityRating ?? undefined },
      status: CredentialStatus.CONNECTED,
      lastError: null,
      lastCheckedAt: new Date(),
    });
    await this.report(CredentialProvider.WHATSAPP);
  }

  // ── Probar, desconectar y revisión periódica ─────────────────────────────────────────

  async test(provider: CredentialProvider) {
    if (provider === CredentialProvider.GOOGLE) {
      await this.googleAuth.ensureFreshToken();
      return this.viewOne(provider);
    }
    const row = await this.row(provider);
    if (!row?.accessToken) throw new BadRequestException(`${LABEL[provider]} no está conectado.`);
    try {
      if (provider === CredentialProvider.META) await this.checkMeta(row);
      else if (provider === CredentialProvider.WHATSAPP) await this.checkWhatsApp(row);
      else if (provider === CredentialProvider.TIKTOK) await this.refreshTikTok(row);
    } catch (error) {
      await this.handleProviderError(provider, error);
    }
    return this.viewOne(provider);
  }

  /** Borra los tokens (la configuración de la app se conserva). */
  async disconnect(provider: CredentialProvider, userId: string | null) {
    if (provider === CredentialProvider.GOOGLE) {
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
      status: CredentialStatus.NOT_CONFIGURED,
      lastError: null,
      updatedById: userId,
    });
    await this.report(provider);
    return this.viewOne(provider);
  }

  @Cron('*/30 * * * *')
  async checkAll(): Promise<void> {
    const lock = await this.redis.set('bre:cred-check-lock', '1', 'EX', 600, 'NX').catch(() => null);
    if (lock !== 'OK') return;
    try {
      const now = Date.now();
      const rows = await this.prisma.integrationCredential.findMany({ where: { accessToken: { not: null } } });
      for (const row of rows) {
        const stale = (every: number) => !row.lastCheckedAt || now - row.lastCheckedAt.getTime() > every;
        if (row.provider === CredentialProvider.TIKTOK) {
          if (row.accessExpiresAt && row.accessExpiresAt.getTime() - now < TIKTOK_REFRESH_BEFORE_MS) {
            await this.withLock(row.provider, () => this.renew(row.provider));
          }
          if (row.refreshExpiresAt && row.refreshExpiresAt.getTime() - now < TIKTOK_REFRESH_TOKEN_WARN_MS) {
            await this.save(row.provider, { status: CredentialStatus.EXPIRING });
            await this.warnAdminsOnce(row.provider, 'La autorización de TikTok vence en menos de 7 días: vuelve a conectarla.');
          }
        } else if (row.provider === CredentialProvider.META && stale(META_CHECK_EVERY_MS)) {
          await this.withLock(row.provider, async () => {
            try {
              await this.checkMeta(row);
            } catch (error) {
              await this.handleProviderError(row.provider, error);
            }
          });
        } else if (row.provider === CredentialProvider.WHATSAPP && stale(WHATSAPP_CHECK_EVERY_MS)) {
          await this.renew(row.provider);
        }
      }
    } catch (error) {
      this.logger.error(`Revisión de credenciales: ${(error as Error).message}`);
    } finally {
      await this.redis.del('bre:cred-check-lock').catch(() => undefined);
    }
  }

  /** Refleja el estado en integration_status (lo que muestra Configuración → Integraciones). */
  private async report(provider: CredentialProvider): Promise<void> {
    const row = await this.row(provider);
    if (!row) return;
    const write = (source: IntegrationSource, meta: Record<string, unknown>) =>
      this.prisma.integrationStatus.upsert({
        where: { source },
        create: { source, credentialExpiresAt: row.accessExpiresAt, lastError: row.lastError, meta: meta as Prisma.InputJsonValue, reportedAt: new Date() },
        update: { credentialExpiresAt: row.accessExpiresAt, lastError: row.lastError, meta: meta as Prisma.InputJsonValue, reportedAt: new Date() },
      });
    const base = { credentialStatus: row.status };
    if (provider === CredentialProvider.META) {
      const c = this.cfg<MetaConfig>(row);
      await write(IntegrationSource.META, { ...base, page: c.pageName ?? null });
      if (c.igUserId) await write(IntegrationSource.INSTAGRAM, { ...base, instagram: c.igUsername ?? c.igUserId });
    } else if (provider === CredentialProvider.TIKTOK) {
      await write(IntegrationSource.TIKTOK, { ...base, refreshExpiresAt: row.refreshExpiresAt?.toISOString() ?? null });
    } else if (provider === CredentialProvider.WHATSAPP) {
      const c = this.cfg<WhatsAppConfig>(row);
      await write(IntegrationSource.WHATSAPP, { ...base, number: c.displayPhoneNumber ?? null, whatsappQuality: c.qualityRating ?? null });
    }
  }

  /** Aviso a los administradores, como mucho una vez cada 12 h por proveedor. */
  private async warnAdminsOnce(provider: CredentialProvider, detail: string): Promise<void> {
    const first = await this.redis.set(`bre:cred-warned:${provider}`, '1', 'EX', 12 * 3600, 'NX').catch(() => null);
    if (first !== 'OK') return;
    const admins = await this.prisma.user.findMany({ where: { type: UserType.ADMIN, isActive: true }, select: { id: true } });
    for (const a of admins) {
      await this.notifications
        .createForUser({
          userId: a.id,
          title: `Reconecta ${LABEL[provider]}`,
          message: `La conexión con ${LABEL[provider]} dejó de funcionar: ${detail.slice(0, 200)}`,
          path: '/admin/configuracion?tab=connections',
          actionType: NotificationActionType.NAVIGATE,
        })
        .catch(() => undefined);
    }
  }
}
