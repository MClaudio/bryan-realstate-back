import { callProvider, FetchFn, query } from '../provider-http';

/** Permisos por defecto de la API de cuentas Business de TikTok (videos y comentarios). */
export const TIKTOK_DEFAULT_SCOPES = 'user.info.basic,video.list,comment.list,comment.list.manage';

const AUTHORIZE_URL = 'https://www.tiktok.com/v2/auth/authorize/';
const API = 'https://business-api.tiktok.com/open_api/v1.3';

export interface TikTokTokens {
  accessToken: string;
  refreshToken: string;
  businessId: string | null;
  accessExpiresAt: Date;
  refreshExpiresAt: Date;
  scope: string | null;
}

interface RawTokens {
  data?: {
    open_id?: string;
    business_id?: string;
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    refresh_token_expires_in?: number;
    scope?: string;
  };
}

/**
 * Cliente OAuth de la API de cuentas Business de TikTok (mismas URLs que usaba BRE-14).
 * Verificar contra la documentación vigente cuando TikTok apruebe la app.
 */
export class TikTokApi {
  constructor(private readonly fetchFn: FetchFn) {}

  authorizeUrl(input: { clientKey: string; scopes?: string; redirectUri: string; state: string }): string {
    return `${AUTHORIZE_URL}?${query({
      client_key: input.clientKey,
      scope: input.scopes || TIKTOK_DEFAULT_SCOPES,
      response_type: 'code',
      redirect_uri: input.redirectUri,
      state: input.state,
    })}`;
  }

  async exchangeCode(input: { clientKey: string; clientSecret: string; code: string; redirectUri: string }): Promise<TikTokTokens> {
    const r = await callProvider<RawTokens>(this.fetchFn, `${API}/tt_user/oauth2/token/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: input.clientKey,
        client_secret: input.clientSecret,
        grant_type: 'authorization_code',
        auth_code: input.code,
        redirect_uri: input.redirectUri,
      }),
    });
    return toTokens(r);
  }

  /** TikTok rota el refresh token: hay que guardar el nuevo. */
  async refresh(input: { clientKey: string; clientSecret: string; refreshToken: string }): Promise<TikTokTokens> {
    const r = await callProvider<RawTokens>(this.fetchFn, `${API}/tt_user/oauth2/refresh_token/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: input.clientKey,
        client_secret: input.clientSecret,
        grant_type: 'refresh_token',
        refresh_token: input.refreshToken,
      }),
    });
    return toTokens(r);
  }
}

function toTokens(r: RawTokens): TikTokTokens {
  const d = r.data ?? {};
  if (!d.access_token || !d.refresh_token) throw new Error('TikTok no devolvió los tokens esperados.');
  const now = Date.now();
  return {
    accessToken: d.access_token,
    refreshToken: d.refresh_token,
    businessId: d.business_id ?? d.open_id ?? null,
    accessExpiresAt: new Date(now + (d.expires_in ?? 86_400) * 1000),
    refreshExpiresAt: new Date(now + (d.refresh_token_expires_in ?? 31_536_000) * 1000),
    scope: d.scope ?? null,
  };
}
