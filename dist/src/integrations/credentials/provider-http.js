"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.query = void 0;
exports.callProvider = callProvider;
const credential_types_1 = require("./credential-types");
async function callProvider(fetchFn, url, init = {}, timeoutMs = 20_000) {
    let res;
    try {
        res = await fetchFn(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    }
    catch (error) {
        throw new credential_types_1.ProviderApiError(`Sin respuesta del proveedor: ${error.message}`, 0);
    }
    const text = await res.text();
    let body = {};
    try {
        body = text ? JSON.parse(text) : {};
    }
    catch {
        body = {};
    }
    const metaError = body.error;
    if (!res.ok || metaError) {
        throw new credential_types_1.ProviderApiError(metaError?.message ?? `HTTP ${res.status}`, res.status, metaError?.code, metaError?.error_subcode);
    }
    if (typeof body.code === 'number' && body.code !== 0 && 'data' in body) {
        throw new credential_types_1.ProviderApiError(String(body.message ?? 'Error de TikTok'), res.status, body.code);
    }
    return body;
}
const query = (params) => new URLSearchParams(Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => [k, String(v)])).toString();
exports.query = query;
//# sourceMappingURL=provider-http.js.map