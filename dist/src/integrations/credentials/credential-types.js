"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CACHE_MARGIN_SECONDS = exports.MAX_CACHE_SECONDS = exports.mask = exports.ProviderApiError = exports.EDITABLE_FIELDS = exports.DEFAULT_GRAPH_VERSION = void 0;
exports.cacheTtl = cacheTtl;
exports.DEFAULT_GRAPH_VERSION = 'v21.0';
exports.EDITABLE_FIELDS = {
    META: { config: ['appId', 'graphVersion', 'redirectUri', 'pageId'], secrets: ['appSecret', 'webhookVerifyToken'] },
    TIKTOK: { config: ['clientKey', 'scopes', 'redirectUri'], secrets: ['clientSecret'] },
    WHATSAPP: { config: ['phoneNumberId', 'wabaId', 'graphVersion'], secrets: [] },
    GOOGLE: { config: ['clientId', 'redirectUri'], secrets: ['clientSecret'] },
};
class ProviderApiError extends Error {
    status;
    code;
    subcode;
    constructor(message, status, code, subcode) {
        super(message);
        this.status = status;
        this.code = code;
        this.subcode = subcode;
    }
    get isInvalidToken() {
        return this.code === 190 || this.code === 40104 || this.code === 40105 || this.status === 401;
    }
}
exports.ProviderApiError = ProviderApiError;
const mask = (value) => value ? `••••${value.slice(-4)}` : null;
exports.mask = mask;
exports.MAX_CACHE_SECONDS = 3600;
exports.CACHE_MARGIN_SECONDS = 600;
function cacheTtl(expiresAt, now = Date.now()) {
    if (!expiresAt)
        return exports.MAX_CACHE_SECONDS;
    const left = Math.floor((expiresAt.getTime() - now) / 1000) - exports.CACHE_MARGIN_SECONDS;
    return Math.max(0, Math.min(exports.MAX_CACHE_SECONDS, left));
}
//# sourceMappingURL=credential-types.js.map