import { ConflictException, BadRequestException } from '@nestjs/common';
import { CredentialProvider, CredentialStatus } from '@prisma/client';
import { createHmac } from 'crypto';
import { CredentialsCryptoService } from './credentials-crypto.service';
import { IntegrationCredentialsService, PAGE_WEBHOOK_FIELDS } from './integration-credentials.service';

const KEY = Buffer.alloc(32, 3).toString('base64');
const H = 3600_000;

type Row = Record<string, any>;

function fakePrisma() {
  const rows = new Map<string, Row>();
  const statuses = new Map<string, Row>();
  const base = (provider: string): Row => ({
    id: provider,
    provider,
    config: null,
    secrets: null,
    accessToken: null,
    refreshToken: null,
    userToken: null,
    accessExpiresAt: null,
    refreshExpiresAt: null,
    userExpiresAt: null,
    status: CredentialStatus.NOT_CONFIGURED,
    lastRefreshAt: null,
    lastCheckedAt: null,
    lastError: null,
    updatedById: null,
  });
  return {
    rows,
    statuses,
    integrationCredential: {
      findUnique: jest.fn(async ({ where }) => (rows.has(where.provider) ? { ...rows.get(where.provider) } : null)),
      findMany: jest.fn(async (args?: { where?: { accessToken?: unknown } }) =>
        [...rows.values()].filter((r) => (args?.where?.accessToken ? !!r.accessToken : true)).map((r) => ({ ...r })),
      ),
      upsert: jest.fn(async ({ where, create, update }) => {
        const current = rows.get(where.provider);
        const next = current ? { ...current, ...update } : { ...base(where.provider), ...create };
        rows.set(where.provider, next);
        return { ...next };
      }),
    },
    integrationStatus: {
      upsert: jest.fn(async ({ where, create }) => {
        statuses.set(where.source, create);
        return create;
      }),
    },
    user: { findMany: jest.fn(async () => [{ id: 'admin-1' }]) },
  };
}

function fakeRedis() {
  const store = new Map<string, string>();
  return {
    store,
    set: jest.fn(async (key: string, value: string, ..._args: unknown[]) => {
      const nx = _args.includes('NX');
      if (nx && store.has(key)) return null;
      store.set(key, value);
      return 'OK';
    }),
    get: jest.fn(async (key: string) => store.get(key) ?? null),
    del: jest.fn(async (key: string) => (store.delete(key) ? 1 : 0)),
    exists: jest.fn(async (key: string) => (store.has(key) ? 1 : 0)),
  };
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function setup() {
  const prisma = fakePrisma();
  const redis = fakeRedis();
  const crypto = new CredentialsCryptoService({ get: (k: string) => (k === 'CREDENTIALS_ENCRYPTION_KEY' ? KEY : undefined) } as any);
  const config = { get: (k: string) => (k === 'FRONT_URL' ? 'https://app.example.com/' : undefined) };
  const googleAuth = {
    getTokenStatus: jest.fn(async () => ({ state: 'disconnected', connected: false, accountEmail: null, missingScopes: [], expiresAt: null, lastRefreshAt: null, lastError: null })),
    reloadClientConfig: jest.fn(async () => undefined),
  };
  const notifications = { createForUser: jest.fn(async () => ({})) };
  const service = new IntegrationCredentialsService(prisma as any, crypto, config as any, googleAuth as any, notifications as any, redis as any);
  const http = jest.fn();
  service.http = http as any;
  return { service, prisma, redis, crypto, http, notifications, googleAuth };
}

async function seed(
  ctx: ReturnType<typeof setup>,
  provider: CredentialProvider,
  row: { config?: object; secrets?: object; accessToken?: string; refreshToken?: string; userToken?: string } & Row,
) {
  const { config, secrets, accessToken, refreshToken, userToken, ...rest } = row;
  ctx.prisma.rows.set(provider, {
    id: provider,
    provider,
    config: config ?? null,
    secrets: secrets ? ctx.crypto.encryptJson(secrets) : null,
    accessToken: accessToken ? ctx.crypto.encrypt(accessToken) : null,
    refreshToken: refreshToken ? ctx.crypto.encrypt(refreshToken) : null,
    userToken: userToken ? ctx.crypto.encrypt(userToken) : null,
    accessExpiresAt: null,
    refreshExpiresAt: null,
    userExpiresAt: null,
    status: CredentialStatus.CONNECTED,
    lastRefreshAt: null,
    lastCheckedAt: null,
    lastError: null,
    updatedById: null,
    ...rest,
  });
}

describe('IntegrationCredentialsService', () => {
  it('la vista nunca incluye secretos ni tokens', async () => {
    const ctx = setup();
    await seed(ctx, 'META', {
      config: { appId: '123', pageId: '99', pageName: 'Mi página' },
      secrets: { appSecret: 'super-secreto-abcd', webhookVerifyToken: 'verify-token-wxyz' },
      accessToken: 'PAGE-TOKEN-1234567890',
      userToken: 'USER-TOKEN-0987654321',
    });
    const view = JSON.stringify(await ctx.service.view());
    expect(view).not.toContain('super-secreto');
    expect(view).not.toContain('PAGE-TOKEN');
    expect(view).not.toContain('USER-TOKEN');
    expect(view).not.toContain('verify-token');
    expect(view).toContain('••••abcd');
    // Tampoco el valor cifrado
    expect(view).not.toContain('v1:');
  });

  it('guarda solo los campos editables y un secreto vacío no borra el guardado', async () => {
    const ctx = setup();
    await ctx.service.updateSettings('META', { config: { appId: ' 555 ', pageName: 'hack' }, secrets: { appSecret: 'abc123' } }, 'u1');
    await ctx.service.updateSettings('META', { config: { appId: '555' }, secrets: { appSecret: '' } }, 'u1');
    const row = ctx.prisma.rows.get('META')!;
    expect(row.config).toEqual(expect.objectContaining({ appId: '555' }));
    expect(row.config.pageName).toBeUndefined();
    expect(row.secrets.startsWith('v1:')).toBe(true);
    expect(ctx.crypto.decryptJson<any>(row.secrets, {}).appSecret).toBe('abc123');
  });

  it('rechaza una versión de Graph mal escrita', async () => {
    const ctx = setup();
    await expect(ctx.service.updateSettings('META', { config: { graphVersion: '21' } }, null)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('entrega el token de Meta con los IDs de la página e Instagram', async () => {
    const ctx = setup();
    await seed(ctx, 'META', { config: { appId: '1', pageId: 'P1', igUserId: 'IG1' }, accessToken: 'PAGE-TOKEN' });
    const grant = await ctx.service.getAccessToken('META');
    expect(grant.accessToken).toBe('PAGE-TOKEN');
    expect(grant.extra).toEqual({ pageId: 'P1', igUserId: 'IG1', graphVersion: 'v21.0' });
    expect(grant.cacheTtlSeconds).toBe(3600);
    expect(ctx.http).not.toHaveBeenCalled();
  });

  it('responde 409 si no está conectado o necesita reconectarse', async () => {
    const ctx = setup();
    await expect(ctx.service.getAccessToken('TIKTOK')).rejects.toBeInstanceOf(ConflictException);
    await seed(ctx, 'META', { accessToken: 'X', status: CredentialStatus.NEEDS_REAUTH, lastError: 'revocado' });
    await expect(ctx.service.getAccessToken('META')).rejects.toThrow(/reconectarse/);
  });

  it('TikTok: renueva cerca del vencimiento y guarda el refresh token nuevo (rotado)', async () => {
    const ctx = setup();
    await seed(ctx, 'TIKTOK', {
      config: { clientKey: 'ck' },
      secrets: { clientSecret: 'cs' },
      accessToken: 'OLD-ACCESS',
      refreshToken: 'OLD-REFRESH',
      accessExpiresAt: new Date(Date.now() + 2 * H),
    });
    ctx.http.mockResolvedValueOnce(
      json({ code: 0, message: 'OK', data: { access_token: 'NEW-ACCESS', refresh_token: 'NEW-REFRESH', expires_in: 86400, business_id: 'B1' } }),
    );
    const grant = await ctx.service.getAccessToken('TIKTOK');
    expect(grant.accessToken).toBe('NEW-ACCESS');
    expect(grant.extra.businessId).toBe('B1');
    const sent = JSON.parse(ctx.http.mock.calls[0][1].body);
    expect(sent).toEqual(expect.objectContaining({ refresh_token: 'OLD-REFRESH', client_id: 'ck', client_secret: 'cs' }));
    const row = ctx.prisma.rows.get('TIKTOK')!;
    expect(row.refreshToken.startsWith('v1:')).toBe(true);
    expect(ctx.crypto.decrypt(row.refreshToken)).toBe('NEW-REFRESH');
    expect(ctx.redis.store.has('bre:oauth-refresh-lock:TIKTOK')).toBe(false);
  });

  it('force: se atiende una vez por minuto', async () => {
    const ctx = setup();
    await seed(ctx, 'WHATSAPP', { config: { phoneNumberId: 'N1' }, accessToken: 'WA-TOKEN' });
    ctx.http.mockImplementation(async () => json({ display_phone_number: '+593 99', verified_name: 'Brian', quality_rating: 'GREEN' }));
    await ctx.service.getAccessToken('WHATSAPP', { force: true });
    await ctx.service.getAccessToken('WHATSAPP', { force: true });
    expect(ctx.http).toHaveBeenCalledTimes(1);
    expect(ctx.prisma.statuses.get('WHATSAPP')?.meta).toEqual(expect.objectContaining({ whatsappQuality: 'GREEN' }));
  });

  it('Meta: si el token ya no sirve, pasa a NEEDS_REAUTH y avisa a los administradores una sola vez', async () => {
    const ctx = setup();
    await seed(ctx, 'META', { config: { appId: '1', pageId: 'P1' }, secrets: { appSecret: 's' }, accessToken: 'PAGE', userToken: 'USER' });
    ctx.http.mockImplementation(async () => json({ error: { message: 'Session has expired', code: 190 } }, 400));
    await expect(ctx.service.getAccessToken('META', { force: true })).rejects.toBeInstanceOf(ConflictException);
    const row = ctx.prisma.rows.get('META')!;
    expect(row.status).toBe(CredentialStatus.NEEDS_REAUTH);
    expect(row.lastError).toContain('Session has expired');
    expect(ctx.notifications.createForUser).toHaveBeenCalledTimes(1);
    // El mensaje del error nunca lleva la URL (que contiene el token)
    expect(row.lastError).not.toContain('access_token');

    ctx.redis.store.delete('bre:cred-force:META');
    await expect(ctx.service.getAccessToken('META', { force: true })).rejects.toBeInstanceOf(ConflictException);
    expect(ctx.notifications.createForUser).toHaveBeenCalledTimes(1);
  });

  it('Meta manual: token de usuario → largo → token de la página', async () => {
    const ctx = setup();
    await seed(ctx, 'META', { config: { appId: '1' }, secrets: { appSecret: 's' }, status: CredentialStatus.NOT_CONFIGURED });
    ctx.http
      .mockResolvedValueOnce(json({ access_token: 'LONG-USER', expires_in: 5184000 }))
      .mockResolvedValueOnce(json({ id: 'P1', name: 'CM Tech', access_token: 'PAGE-TOKEN', instagram_business_account: { id: 'IG1', username: 'cm' } }))
      .mockResolvedValueOnce(json({ data: { is_valid: true, type: 'PAGE', expires_at: 0 } }));
    const result = await ctx.service.metaManual('SHORT', 'P1', 'u1');
    expect(result.connected).toBe(true);
    const row = ctx.prisma.rows.get('META')!;
    expect(row.status).toBe(CredentialStatus.CONNECTED);
    expect(row.config).toEqual(expect.objectContaining({ pageId: 'P1', pageName: 'CM Tech', igUserId: 'IG1', igUsername: 'cm' }));
    expect(ctx.crypto.decrypt(row.accessToken)).toBe('PAGE-TOKEN');
    expect(ctx.crypto.decrypt(row.userToken)).toBe('LONG-USER');
    expect(row.accessExpiresAt).toBeNull();
  });

  it('Registrar webhooks: página e Instagram con comentarios y mensajería (Chatwoot comparte la app), aunque la página no tenga Instagram', async () => {
    const ctx = setup();
    await seed(ctx, 'META', {
      config: { appId: '1', pageId: 'P1' },
      secrets: { appSecret: 's', webhookVerifyToken: 'vt' },
      accessToken: 'PAGE-TOKEN',
    });
    ctx.http.mockImplementation(async () => json({ success: true }));
    await ctx.service.subscribeMetaWebhooks('https://n8n.example.com/webhook/bre/meta-x', 'u1');
    const bodies = ctx.http.mock.calls
      .filter(([url]) => String(url).endsWith('/1/subscriptions'))
      .map(([, init]) => Object.fromEntries(new URLSearchParams(String((init as RequestInit).body))));
    expect(bodies).toEqual([
      expect.objectContaining({ object: 'page', fields: PAGE_WEBHOOK_FIELDS }),
      expect.objectContaining({ object: 'instagram', fields: 'comments,messages,messaging_postbacks,messaging_seen' }),
    ]);
    // La página conserva los campos de Messenger de Chatwoot (suscribir reemplaza la lista).
    const page = ctx.http.mock.calls.find(([url]) => String(url).endsWith('/P1/subscribed_apps'));
    const pageBody = new URLSearchParams(String((page?.[1] as RequestInit).body));
    expect(pageBody.get('subscribed_fields')).toBe(PAGE_WEBHOOK_FIELDS);
    expect(PAGE_WEBHOOK_FIELDS.split(',')).toEqual(expect.arrayContaining(['feed', 'messages', 'message_echoes']));
  });

  it('OAuth: rechaza un state desconocido o de otro proveedor', async () => {
    const ctx = setup();
    await ctx.redis.set('bre:oauth-state:abc', 'TIKTOK');
    await expect(ctx.service.handleCallback('META', 'code', 'abc', null)).rejects.toBeInstanceOf(BadRequestException);
    // y es de un solo uso
    expect(ctx.redis.store.has('bre:oauth-state:abc')).toBe(false);
  });

  it('verifica el webhook de Meta (challenge) y la firma del cuerpo', async () => {
    const ctx = setup();
    await seed(ctx, 'META', { secrets: { appSecret: 'app-secret', webhookVerifyToken: 'vt-123' } });
    expect(await ctx.service.verifyMetaWebhook('subscribe', 'vt-123', 'CH')).toEqual({ ok: true, challenge: 'CH' });
    expect(await ctx.service.verifyMetaWebhook('subscribe', 'otro', 'CH')).toEqual({ ok: false, challenge: null });

    const body = Buffer.from('{"object":"page","entry":[]}');
    const sig = `sha256=${createHmac('sha256', 'app-secret').update(body).digest('hex')}`;
    expect(await ctx.service.verifyMetaWebhookSignature(body.toString('base64'), sig)).toEqual({ valid: true });
    const tampered = Buffer.from('{"object":"page","entry":[1]}').toString('base64');
    expect(await ctx.service.verifyMetaWebhookSignature(tampered, sig)).toEqual({ valid: false });
    expect(await ctx.service.verifyMetaWebhookSignature(body.toString('base64'), '')).toEqual({ valid: false });
  });

  it('registra la prueba del panel de Meta en la conexión, sin tocar el estado ni los tokens', async () => {
    const ctx = setup();
    await seed(ctx, 'META', { config: { pageId: 'P1' }, accessToken: 'PAGE', status: CredentialStatus.CONNECTED });
    const res = await ctx.service.recordMetaWebhookTest('page', 'feed');
    expect(res.ok).toBe(true);
    const row = ctx.prisma.rows.get('META')!;
    expect(row.config).toMatchObject({ pageId: 'P1', webhookLastTestAt: res.receivedAt, webhookLastTestField: 'page/feed' });
    expect(row.status).toBe(CredentialStatus.CONNECTED);
    expect(row.accessToken).toBeTruthy();
  });

  it('el token de verificación escrito en Conexiones es el que acepta el webhook de Meta', async () => {
    const ctx = setup();
    await seed(ctx, 'META', { secrets: { appSecret: 'app-secret', webhookVerifyToken: 'generado' } });
    await ctx.service.updateSettings('META', { secrets: { webhookVerifyToken: ' mi-token-propio ' } }, 'u1');
    expect(await ctx.service.verifyMetaWebhook('subscribe', 'mi-token-propio', 'CH')).toEqual({ ok: true, challenge: 'CH' });
    expect(await ctx.service.verifyMetaWebhook('subscribe', 'generado', 'CH')).toEqual({ ok: false, challenge: null });
    // vacío no borra el guardado, y la vista solo muestra los últimos 4 caracteres
    const view = await ctx.service.updateSettings('META', { secrets: { webhookVerifyToken: '' } }, 'u1');
    expect(view?.secrets.webhookVerifyToken).toBe('••••opio');
  });

  it('desconectar borra los tokens y conserva la configuración de la app', async () => {
    const ctx = setup();
    await seed(ctx, 'TIKTOK', { config: { clientKey: 'ck' }, secrets: { clientSecret: 'cs' }, accessToken: 'A', refreshToken: 'R' });
    await ctx.service.disconnect('TIKTOK', 'u1');
    const row = ctx.prisma.rows.get('TIKTOK')!;
    expect(row.accessToken).toBeNull();
    expect(row.refreshToken).toBeNull();
    expect(row.status).toBe(CredentialStatus.NOT_CONFIGURED);
    expect(row.config.clientKey).toBe('ck');
  });
});
