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
exports.verifyConversationToken = exports.signConversationToken = exports.conversationSecret = exports.CONVERSATION_TOKEN_TTL_SECONDS = void 0;
const crypto_1 = require("crypto");
const jwt = __importStar(require("jsonwebtoken"));
exports.CONVERSATION_TOKEN_TTL_SECONDS = 10 * 60;
const conversationSecret = (baseSecret) => (0, crypto_1.createHmac)('sha256', baseSecret).update('bre:conversation-token:v1').digest('hex');
exports.conversationSecret = conversationSecret;
const signConversationToken = (baseSecret, leadId, conversationId) => jwt.sign({ sub: 'conversation', lid: leadId, cid: conversationId }, (0, exports.conversationSecret)(baseSecret), {
    algorithm: 'HS256',
    expiresIn: exports.CONVERSATION_TOKEN_TTL_SECONDS,
});
exports.signConversationToken = signConversationToken;
const verifyConversationToken = (baseSecret, token) => {
    const claims = jwt.verify(token, (0, exports.conversationSecret)(baseSecret), {
        algorithms: ['HS256'],
    });
    if (claims.sub !== 'conversation' || !claims.lid || !claims.cid) {
        throw new Error('Token de conversación inválido');
    }
    return claims;
};
exports.verifyConversationToken = verifyConversationToken;
//# sourceMappingURL=conversation-token.js.map