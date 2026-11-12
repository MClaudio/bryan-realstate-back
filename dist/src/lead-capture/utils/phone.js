"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isGroupOrBroadcastJid = exports.phoneTail = exports.phoneFromJid = exports.toE164 = void 0;
const phoneFormatter_1 = require("../../utils/phoneFormatter");
const toE164 = (raw) => {
    if (!raw)
        return null;
    const { formatted, isValid } = (0, phoneFormatter_1.formatPhoneNumber)(String(raw));
    return isValid ? formatted : null;
};
exports.toE164 = toE164;
const phoneFromJid = (jid) => {
    if (!jid)
        return null;
    const [user, server] = String(jid).split('@');
    if (!user || (server && server !== 's.whatsapp.net' && server !== 'c.us'))
        return null;
    const digits = user.split(':')[0].replace(/\D/g, '');
    return digits ? (0, exports.toE164)(`+${digits}`) : null;
};
exports.phoneFromJid = phoneFromJid;
const phoneTail = (raw) => String(raw ?? '')
    .replace(/\D/g, '')
    .slice(-9);
exports.phoneTail = phoneTail;
const isGroupOrBroadcastJid = (jid) => /@(g\.us|broadcast|newsletter)$/.test(String(jid ?? ''));
exports.isGroupOrBroadcastJid = isGroupOrBroadcastJid;
//# sourceMappingURL=phone.js.map