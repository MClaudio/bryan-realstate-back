import { createHmac, timingSafeEqual } from 'crypto';
import { DEFAULT_GRAPH_VERSION } from '../credential-types';
import { callProvider, FetchFn, query } from '../provider-http';

/** Permisos que se piden al conectar Meta (Facebook + Instagram). */
export const META_SCOPES = [
  'pages_show_list',
  'pages_manage_metadata',
  'pages_read_engagement',
  'pages_read_user_content',
  'pages_manage_engagement',
  'pages_messaging',
  'instagram_basic',
  'instagram_manage_comments',
  'instagram_manage_messages',
  'business_management',
];

export interface MetaPage {
  id: string;
  name: string;
  accessToken: string;
  igUserId: string | null;
  igUsername: string | null;
}

export interface MetaTokenInfo {
  isValid: boolean;
  type: string | null;
  /** null = no caduca */
  expiresAt: Date | null;
  scopes: string[];
}

interface RawPage {
  id: string;
  name: string;
  access_token?: string;
  instagram_business_account?: { id: string; username?: string };
}

const PAGE_FIELDS = 'id,name,access_token,instagram_business_account{id,username}';

/** Cliente de la Graph API de Meta para conectar la página y mantener su token. */
export class MetaApi {
  private readonly base: string;

  constructor(
    private readonly fetchFn: FetchFn,
    version = DEFAULT_GRAPH_VERSION,
  ) {
    this.base = `https://graph.facebook.com/${version}`;
  }

  /** URL del diálogo "Conectar con Facebook". */
  dialogUrl(input: { appId: string; redirectUri: string; state: string; version?: string }): string {
    const v = input.version ?? DEFAULT_GRAPH_VERSION;
    return `https://www.facebook.com/${v}/dialog/oauth?${query({
      client_id: input.appId,
      redirect_uri: input.redirectUri,
      state: input.state,
      scope: META_SCOPES.join(','),
      response_type: 'code',
    })}`;
  }

  /** code → token de usuario corto. */
  async exchangeCode(input: { appId: string; appSecret: string; redirectUri: string; code: string }): Promise<string> {
    const r = await callProvider<{ access_token: string }>(
      this.fetchFn,
      `${this.base}/oauth/access_token?${query({
        client_id: input.appId,
        client_secret: input.appSecret,
        redirect_uri: input.redirectUri,
        code: input.code,
      })}`,
    );
    return r.access_token;
  }

  /** Token de usuario corto o largo → token de usuario largo (~60 días). */
  async extendUserToken(input: { appId: string; appSecret: string; token: string }): Promise<{ token: string; expiresAt: Date | null }> {
    const r = await callProvider<{ access_token: string; expires_in?: number }>(
      this.fetchFn,
      `${this.base}/oauth/access_token?${query({
        grant_type: 'fb_exchange_token',
        client_id: input.appId,
        client_secret: input.appSecret,
        fb_exchange_token: input.token,
      })}`,
    );
    return {
      token: r.access_token,
      expiresAt: r.expires_in ? new Date(Date.now() + r.expires_in * 1000) : null,
    };
  }

  /** Token de la página a partir de un token de usuario (si el usuario la administra). */
  async page(pageId: string, userToken: string): Promise<MetaPage> {
    const r = await callProvider<RawPage>(
      this.fetchFn,
      `${this.base}/${encodeURIComponent(pageId)}?${query({ fields: PAGE_FIELDS, access_token: userToken })}`,
    );
    if (!r.access_token) {
      throw new Error('Meta no entregó el token de la página: revisa que tu usuario la administre y que diste permiso a la app sobre ella.');
    }
    return toPage(r);
  }

  /** Páginas que el usuario administra (para elegir cuál conectar). */
  async pages(userToken: string): Promise<MetaPage[]> {
    const r = await callProvider<{ data?: RawPage[] }>(
      this.fetchFn,
      `${this.base}/me/accounts?${query({ fields: PAGE_FIELDS, access_token: userToken, limit: 100 })}`,
    );
    return (r.data ?? []).filter((p) => p.access_token).map(toPage);
  }

  /** Estado de un token (vigencia y permisos), con el token de la app `APP_ID|APP_SECRET`. */
  async debugToken(input: { appId: string; appSecret: string; token: string }): Promise<MetaTokenInfo> {
    const r = await callProvider<{ data?: { is_valid?: boolean; type?: string; expires_at?: number; scopes?: string[] } }>(
      this.fetchFn,
      `${this.base}/debug_token?${query({ input_token: input.token, access_token: `${input.appId}|${input.appSecret}` })}`,
    );
    const d = r.data ?? {};
    return {
      isValid: d.is_valid === true,
      type: d.type ?? null,
      expiresAt: d.expires_at ? new Date(d.expires_at * 1000) : null,
      scopes: d.scopes ?? [],
    };
  }

  /** Suscribe la app al webhook de un objeto (page/feed, instagram/comments). */
  async subscribeApp(input: {
    appId: string;
    appSecret: string;
    object: 'page' | 'instagram';
    fields: string;
    callbackUrl: string;
    verifyToken: string;
  }): Promise<void> {
    await callProvider(this.fetchFn, `${this.base}/${input.appId}/subscriptions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: query({
        object: input.object,
        callback_url: input.callbackUrl,
        fields: input.fields,
        verify_token: input.verifyToken,
        include_values: 'true',
        access_token: `${input.appId}|${input.appSecret}`,
      }),
    });
  }

  /** Activa los eventos de la página (feed) para la app. */
  async subscribePage(pageId: string, pageToken: string, fields = 'feed'): Promise<void> {
    await callProvider(this.fetchFn, `${this.base}/${encodeURIComponent(pageId)}/subscribed_apps`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: query({ subscribed_fields: fields, access_token: pageToken }),
    });
  }
}

const toPage = (p: RawPage): MetaPage => ({
  id: p.id,
  name: p.name,
  accessToken: p.access_token ?? '',
  igUserId: p.instagram_business_account?.id ?? null,
  igUsername: p.instagram_business_account?.username ?? null,
});

/**
 * Firma de los webhooks de Meta: `X-Hub-Signature-256: sha256=<hmac>` del cuerpo crudo con el App Secret.
 * Comparación en tiempo constante.
 */
export function verifyMetaSignature(rawBody: Buffer, header: string | null | undefined, appSecret: string): boolean {
  const match = /^sha256=([0-9a-f]{64})$/i.exec(String(header ?? '').trim());
  if (!match || !appSecret) return false;
  const expected = createHmac('sha256', appSecret).update(rawBody).digest();
  const received = Buffer.from(match[1], 'hex');
  return received.length === expected.length && timingSafeEqual(received, expected);
}
