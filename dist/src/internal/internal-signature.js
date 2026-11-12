"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.signInternalToken = exports.sha256Hex = exports.MAX_TOKEN_LIFETIME_SECONDS = exports.INTERNAL_ISSUER = exports.INTERNAL_AUDIENCE = void 0;
const crypto_1 = require("crypto");
const jwt = __importStar(require("jsonwebtoken"));
exports.INTERNAL_AUDIENCE = 'bryan-internal';
exports.INTERNAL_ISSUER = 'n8n';
exports.MAX_TOKEN_LIFETIME_SECONDS = 300;
const sha256Hex = (data) => (0, crypto_1.createHash)('sha256').update(data).digest('hex');
exports.sha256Hex = sha256Hex;
const signInternalToken = (secret, method, path, rawBody, opts = {}) => {
    const iat = opts.iat ?? Math.floor(Date.now() / 1000);
    const payload = {
        iss: exports.INTERNAL_ISSUER,
        aud: exports.INTERNAL_AUDIENCE,
        iat,
        exp: iat + (opts.lifetime ?? 60),
        jti: opts.jti ?? `jti-${Math.random().toString(36).slice(2)}${Date.now()}`,
        m: method.toUpperCase(),
        p: path,
        bh: (0, exports.sha256Hex)(rawBody),
    };
    return jwt.sign(payload, secret, { algorithm: 'HS256' });
};
exports.signInternalToken = signInternalToken;
//# sourceMappingURL=internal-signature.js.map