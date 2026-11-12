"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.splitMessages = exports.FORBIDDEN_PHRASES = exports.ALLOWED_INTENTS = void 0;
exports.validateReply = validateReply;
const text_utils_1 = require("../recommendations/text-utils");
exports.ALLOWED_INTENTS = [
    'saludo',
    'propiedades',
    'detalle_propiedad',
    'empresa',
    'disponibilidad',
    'agendar',
    'datos_cliente',
    'avisos',
    'traspaso',
    'fuera_de_alcance',
    'sin_dato',
    'despedida',
];
exports.FORBIDDEN_PHRASES = [
    'como asistente virtual',
    'como modelo de lenguaje',
    'como ia',
    'estimado cliente',
    'en que mas puedo ayudarte',
    'en que mas te puedo ayudar',
    'no dudes en contactarnos',
    'aproximadamente',
    'aprox.',
    'seguramente',
    'creo que',
    'probablemente',
];
const FREE_NUMBER_MAX = 10;
const MAX_MESSAGE_CHARS = 400;
const MAX_MESSAGES = 3;
const EMOJI = /\p{Extended_Pictographic}(‍\p{Extended_Pictographic})*️?/gu;
const URL = /\bhttps?:\/\/[^\s<>()]+/gi;
const NUMBER_TOKEN = /\d[\d.,]*/g;
const numbersIn = (text) => {
    const out = new Set();
    for (const raw of text.match(NUMBER_TOKEN) ?? []) {
        const n = (0, text_utils_1.parseNumberToken)(raw);
        if (n !== null)
            out.add(n);
    }
    return out;
};
const flattenFacts = (facts) => {
    try {
        return facts.map((f) => (typeof f === 'string' ? f : JSON.stringify(f))).join('\n');
    }
    catch {
        return '';
    }
};
const hostAllowed = (url, allowedHosts) => {
    try {
        const host = new globalThis.URL(url).hostname.toLowerCase();
        return allowedHosts.some((h) => host === h || host.endsWith(`.${h}`));
    }
    catch {
        return false;
    }
};
const splitMessages = (text) => {
    const paragraphs = text
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean);
    const chunks = [];
    for (const p of paragraphs) {
        if (p.length <= MAX_MESSAGE_CHARS) {
            chunks.push(p);
            continue;
        }
        let current = '';
        for (const sentence of p.split(/(?<=[.!?])\s+/)) {
            if ((current + ' ' + sentence).trim().length > MAX_MESSAGE_CHARS && current) {
                chunks.push(current.trim());
                current = sentence;
            }
            else
                current = `${current} ${sentence}`;
        }
        if (current.trim())
            chunks.push(current.trim());
    }
    if (chunks.length <= MAX_MESSAGES)
        return chunks;
    return [...chunks.slice(0, MAX_MESSAGES - 1), chunks.slice(MAX_MESSAGES - 1).join('\n\n')];
};
exports.splitMessages = splitMessages;
function validateReply(input) {
    const violations = [];
    let status = 'OK';
    const reply = String(input.reply ?? '').trim();
    if (!reply)
        return { status: 'BLOCKED', messages: [], violations: ['respuesta_vacia'] };
    if (input.intent && !exports.ALLOWED_INTENTS.includes(input.intent)) {
        violations.push(`intent_no_permitido:${input.intent}`);
        status = 'BLOCKED';
    }
    const factsText = flattenFacts(input.facts);
    const known = numbersIn(factsText);
    const replyWithoutUrls = reply.replace(URL, ' ');
    for (const n of numbersIn(replyWithoutUrls)) {
        if (n > FREE_NUMBER_MAX && !known.has(n)) {
            violations.push(`cifra_sin_fuente:${n}`);
            status = 'BLOCKED';
        }
    }
    for (const url of reply.match(URL) ?? []) {
        const clean = url.replace(/[.,;:!?)]+$/, '');
        if (!hostAllowed(clean, input.allowedHosts)) {
            violations.push(`enlace_no_permitido:${clean.slice(0, 80)}`);
            status = 'BLOCKED';
        }
    }
    const normalized = (0, text_utils_1.normalizeText)(reply);
    for (const phrase of exports.FORBIDDEN_PHRASES) {
        if (normalized.includes((0, text_utils_1.normalizeText)(phrase))) {
            violations.push(`frase_prohibida:${phrase}`);
            status = 'BLOCKED';
        }
    }
    if (input.previousBotMessage &&
        (0, text_utils_1.normalizeText)(input.previousBotMessage) === normalized) {
        violations.push('repite_mensaje_anterior');
        status = 'BLOCKED';
    }
    if (status === 'BLOCKED')
        return { status, messages: [], violations };
    const maxEmojis = input.maxEmojisPerMessage ?? 1;
    let messages = (0, exports.splitMessages)(reply);
    messages = messages.map((m) => {
        let seen = 0;
        const fixed = m.replace(EMOJI, (e) => (++seen <= maxEmojis ? e : ''));
        if (seen > maxEmojis) {
            violations.push('emojis_recortados');
            status = 'CORRECTED';
        }
        return fixed.replace(/[ \t]{2,}/g, ' ').trim();
    });
    return { status, messages: messages.filter(Boolean), violations };
}
//# sourceMappingURL=reply-validator.js.map