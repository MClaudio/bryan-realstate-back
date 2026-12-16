"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TikTokApi = exports.TIKTOK_DEFAULT_SCOPES = void 0;
const provider_http_1 = require("../provider-http");
exports.TIKTOK_DEFAULT_SCOPES = 'user.info.basic,video.list,comment.list,comment.list.manage';
const AUTHORIZE_URL = 'https://www.tiktok.com/v2/auth/authorize/';
const API = 'https://business-api.tiktok.com/open_api/v1.3';
class TikTokApi {
    fetchFn;
    constructor(fetchFn) {
        this.fetchFn = fetchFn;
    }
    authorizeUrl(input) {
        return `${AUTHORIZE_URL}?${(0, provider_http_1.query)({
            client_key: input.clientKey,
            scope: input.scopes || exports.TIKTOK_DEFAULT_SCOPES,
            response_type: 'code',
            redirect_uri: input.redirectUri,
            state: input.state,
        })}`;
    }
    async exchangeCode(input) {
        const r = await (0, provider_http_1.callProvider)(this.fetchFn, `${API}/tt_user/oauth2/token/`, {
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
    async refresh(input) {
        const r = await (0, provider_http_1.callProvider)(this.fetchFn, `${API}/tt_user/oauth2/refresh_token/`, {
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
exports.TikTokApi = TikTokApi;
function toTokens(r) {
    const d = r.data ?? {};
    if (!d.access_token || !d.refresh_token)
        throw new Error('TikTok no devolvió los tokens esperados.');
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
//# sourceMappingURL=tiktok-api.js.map