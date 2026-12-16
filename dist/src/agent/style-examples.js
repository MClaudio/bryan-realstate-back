"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.STYLE_EXAMPLE_MAX_LENGTH = exports.STYLE_EXAMPLES_MAX = void 0;
exports.normalizeStyleExamples = normalizeStyleExamples;
exports.validateStyleExamples = validateStyleExamples;
exports.STYLE_EXAMPLES_MAX = 30;
exports.STYLE_EXAMPLE_MAX_LENGTH = 400;
const PHONE = /(\+?\d[\d\s().-]{7,}\d)/;
const EMAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i;
const LINK = /(https?:\/\/|www\.|wa\.me|\b[a-z0-9-]+\.(com|ec|net|org|app|ly|gl|me)\b)/i;
const INTERNAL_CODE = /\b(COD-\d+|(FB|IG|TK|WA)-[A-Z0-9]{4,})\b/i;
function normalizeStyleExamples(list) {
    const seen = new Set();
    const out = [];
    for (const raw of list ?? []) {
        const text = String(raw ?? '')
            .replace(/\r\n?/g, '\n')
            .split('\n')
            .map((l) => l.replace(/[ \t]+/g, ' ').trim())
            .filter(Boolean)
            .join(' ');
        const key = text.toLowerCase();
        if (!text || seen.has(key))
            continue;
        seen.add(key);
        out.push(text);
    }
    return out;
}
function validateStyleExamples(list) {
    if (list.length > exports.STYLE_EXAMPLES_MAX)
        return `Máximo ${exports.STYLE_EXAMPLES_MAX} mensajes de ejemplo.`;
    for (const text of list) {
        const quote = `"${text.slice(0, 50)}${text.length > 50 ? '…' : ''}"`;
        if (text.length > exports.STYLE_EXAMPLE_MAX_LENGTH)
            return `Cada mensaje puede tener hasta ${exports.STYLE_EXAMPLE_MAX_LENGTH} caracteres: ${quote}`;
        if (EMAIL.test(text))
            return `Quita el correo del mensaje de ejemplo: ${quote}`;
        if (LINK.test(text))
            return `Quita el enlace del mensaje de ejemplo: ${quote}`;
        if (PHONE.test(text))
            return `Quita el número de teléfono del mensaje de ejemplo: ${quote}`;
        if (INTERNAL_CODE.test(text))
            return `Quita el código interno del mensaje de ejemplo: ${quote}`;
    }
    return null;
}
//# sourceMappingURL=style-examples.js.map