"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MetaApi = exports.META_SCOPES = void 0;
exports.verifyMetaSignature = verifyMetaSignature;
const crypto_1 = require("crypto");
const credential_types_1 = require("../credential-types");
const provider_http_1 = require("../provider-http");
exports.META_SCOPES = [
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
const PAGE_FIELDS = 'id,name,access_token,instagram_business_account{id,username}';
class MetaApi {
    fetchFn;
    base;
    constructor(fetchFn, version = credential_types_1.DEFAULT_GRAPH_VERSION) {
        this.fetchFn = fetchFn;
        this.base = `https://graph.facebook.com/${version}`;
    }
    dialogUrl(input) {
        const v = input.version ?? credential_types_1.DEFAULT_GRAPH_VERSION;
        return `https://www.facebook.com/${v}/dialog/oauth?${(0, provider_http_1.query)({
            client_id: input.appId,
            redirect_uri: input.redirectUri,
            state: input.state,
            scope: exports.META_SCOPES.join(','),
            response_type: 'code',
        })}`;
    }
    async exchangeCode(input) {
        const r = await (0, provider_http_1.callProvider)(this.fetchFn, `${this.base}/oauth/access_token?${(0, provider_http_1.query)({
            client_id: input.appId,
            client_secret: input.appSecret,
            redirect_uri: input.redirectUri,
            code: input.code,
        })}`);
        return r.access_token;
    }
    async extendUserToken(input) {
        const r = await (0, provider_http_1.callProvider)(this.fetchFn, `${this.base}/oauth/access_token?${(0, provider_http_1.query)({
            grant_type: 'fb_exchange_token',
            client_id: input.appId,
            client_secret: input.appSecret,
            fb_exchange_token: input.token,
        })}`);
        return {
            token: r.access_token,
            expiresAt: r.expires_in ? new Date(Date.now() + r.expires_in * 1000) : null,
        };
    }
    async page(pageId, userToken) {
        const r = await (0, provider_http_1.callProvider)(this.fetchFn, `${this.base}/${encodeURIComponent(pageId)}?${(0, provider_http_1.query)({ fields: PAGE_FIELDS, access_token: userToken })}`);
        if (!r.access_token) {
            throw new Error('Meta no entregó el token de la página: revisa que tu usuario la administre y que diste permiso a la app sobre ella.');
        }
        return toPage(r);
    }
    async pages(userToken) {
        const r = await (0, provider_http_1.callProvider)(this.fetchFn, `${this.base}/me/accounts?${(0, provider_http_1.query)({ fields: PAGE_FIELDS, access_token: userToken, limit: 100 })}`);
        return (r.data ?? []).filter((p) => p.access_token).map(toPage);
    }
    async debugToken(input) {
        const r = await (0, provider_http_1.callProvider)(this.fetchFn, `${this.base}/debug_token?${(0, provider_http_1.query)({ input_token: input.token, access_token: `${input.appId}|${input.appSecret}` })}`);
        const d = r.data ?? {};
        return {
            isValid: d.is_valid === true,
            type: d.type ?? null,
            expiresAt: d.expires_at ? new Date(d.expires_at * 1000) : null,
            scopes: d.scopes ?? [],
        };
    }
    async subscribeApp(input) {
        await (0, provider_http_1.callProvider)(this.fetchFn, `${this.base}/${input.appId}/subscriptions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: (0, provider_http_1.query)({
                object: input.object,
                callback_url: input.callbackUrl,
                fields: input.fields,
                verify_token: input.verifyToken,
                include_values: 'true',
                access_token: `${input.appId}|${input.appSecret}`,
            }),
        });
    }
    async subscribePage(pageId, pageToken, fields = 'feed') {
        await (0, provider_http_1.callProvider)(this.fetchFn, `${this.base}/${encodeURIComponent(pageId)}/subscribed_apps`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: (0, provider_http_1.query)({ subscribed_fields: fields, access_token: pageToken }),
        });
    }
}
exports.MetaApi = MetaApi;
const toPage = (p) => ({
    id: p.id,
    name: p.name,
    accessToken: p.access_token ?? '',
    igUserId: p.instagram_business_account?.id ?? null,
    igUsername: p.instagram_business_account?.username ?? null,
});
function verifyMetaSignature(rawBody, header, appSecret) {
    const match = /^sha256=([0-9a-f]{64})$/i.exec(String(header ?? '').trim());
    if (!match || !appSecret)
        return false;
    const expected = (0, crypto_1.createHmac)('sha256', appSecret).update(rawBody).digest();
    const received = Buffer.from(match[1], 'hex');
    return received.length === expected.length && (0, crypto_1.timingSafeEqual)(received, expected);
}
//# sourceMappingURL=meta-api.js.map