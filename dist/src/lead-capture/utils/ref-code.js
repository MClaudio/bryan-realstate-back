"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.findRefCode = exports.generateRefCode = exports.refPrefixFor = exports.REF_CODE_REGEX = void 0;
const crypto_1 = require("crypto");
const client_1 = require("@prisma/client");
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
exports.REF_CODE_REGEX = /\b(FB|IG|TK|WA)-([A-HJ-NP-Z2-9]{5})\b/i;
const refPrefixFor = (channel) => {
    switch (channel) {
        case client_1.LeadChannel.FACEBOOK_COMMENT:
        case client_1.LeadChannel.MESSENGER:
            return 'FB';
        case client_1.LeadChannel.INSTAGRAM_COMMENT:
        case client_1.LeadChannel.INSTAGRAM:
            return 'IG';
        case client_1.LeadChannel.TIKTOK_COMMENT:
        case client_1.LeadChannel.TIKTOK_DM:
            return 'TK';
        default:
            return 'WA';
    }
};
exports.refPrefixFor = refPrefixFor;
const generateRefCode = (channel) => {
    let body = '';
    for (let i = 0; i < 5; i += 1)
        body += ALPHABET[(0, crypto_1.randomInt)(ALPHABET.length)];
    return `${(0, exports.refPrefixFor)(channel)}-${body}`;
};
exports.generateRefCode = generateRefCode;
const findRefCode = (text) => {
    const m = exports.REF_CODE_REGEX.exec(String(text ?? ''));
    return m ? `${m[1].toUpperCase()}-${m[2].toUpperCase()}` : null;
};
exports.findRefCode = findRefCode;
//# sourceMappingURL=ref-code.js.map