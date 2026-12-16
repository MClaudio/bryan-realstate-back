"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.whatsappPhoneInfo = whatsappPhoneInfo;
const credential_types_1 = require("../credential-types");
const provider_http_1 = require("../provider-http");
async function whatsappPhoneInfo(fetchFn, input) {
    const r = await (0, provider_http_1.callProvider)(fetchFn, `https://graph.facebook.com/${input.version ?? credential_types_1.DEFAULT_GRAPH_VERSION}/${encodeURIComponent(input.phoneNumberId)}?${(0, provider_http_1.query)({
        fields: 'display_phone_number,verified_name,quality_rating',
        access_token: input.token,
    })}`);
    return {
        displayPhoneNumber: r.display_phone_number ?? null,
        verifiedName: r.verified_name ?? null,
        qualityRating: r.quality_rating ?? null,
    };
}
//# sourceMappingURL=whatsapp-api.js.map