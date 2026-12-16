"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.findSecrets = exports.splitMessages = exports.stripInternalCodes = exports.flattenFacts = exports.claimsBooking = exports.numbersIn = exports.FORBIDDEN_PHRASES = exports.ALLOWED_INTENTS = void 0;
exports.hardChecks = hardChecks;
exports.detectHints = detectHints;
exports.finalizeMessages = finalizeMessages;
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
exports.numbersIn = numbersIn;
const BOOKING_CLAIMS = [
    /\b(visita|cita)\b[^.!?]{0,40}\b(agendad[ao]|reservad[ao]|registrad[ao]|separad[ao]|confirmad[ao]|lista)\b/,
    /\b(agende|agendamos|reserve|reservamos|registre|separe|separamos)\b/,
    /\b(queda|quedo|quedaria|esta)\b[^.!?]{0,30}\b(agendad[ao]|reservad[ao]|separad[ao])\b/,
    /\b(te\s+)?(la|lo)\s+dejo\b[^.!?]{0,40}\b(visita|cita|horario)\b/,
    /\bqueda\s+confirmad[ao]\b/,
];
const NOT_A_CLAIM = new RegExp([
    String.raw `\bpara\s+(dejar|que|agendar|reservar|confirmar|separar)\w*\b`,
    String.raw `\b(falta|faltan|faltaria|necesito|antes\s+de|apenas|en\s+cuanto|una\s+vez\s+que|cuando\s+me|si\s+me)\b`,
    String.raw `\b(compartas|compartes|envies|pases|confirmes|escribas|mandes)\b`,
    String.raw `\b(si\s+(quieres|deseas|gustas|prefieres|te\s+parece|te\s+queda|te\s+viene|te\s+animas)|cuando\s+quieras|quieres\s+que|te\s+gustaria|podemos|podriamos|puedo|puedes|te\s+ayudo|ayudarte|ayudar|ver\s+si)\b`,
].join('|'));
const claimsBooking = (reply) => reply
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s && !s.includes('?') && !s.includes('¿'))
    .map((s) => (0, text_utils_1.normalizeText)(s))
    .some((s) => !NOT_A_CLAIM.test(s) && BOOKING_CLAIMS.some((re) => re.test(s)));
exports.claimsBooking = claimsBooking;
const BOOKING_INTENTS = new Set([
    'agendar',
    'disponibilidad',
    'datos_cliente',
    'traspaso',
    'despedida',
]);
const bookingIntent = (intent) => !intent || BOOKING_INTENTS.has(intent);
const hasBookingFact = (factsText) => /cita\\?"\s*:\s*\{\s*\\?"cuando/.test(factsText) ||
    /visita_agendada/.test(factsText);
const flattenFacts = (facts) => {
    try {
        return facts
            .map((f) => (typeof f === 'string' ? f : JSON.stringify(f)))
            .join('\n');
    }
    catch {
        return '';
    }
};
exports.flattenFacts = flattenFacts;
const CODE_WORD = String.raw `(?:c[oó]digo|cod|ref)`;
const CODE_TOKEN = String.raw `[A-Za-z0-9][A-Za-z0-9-]*\d[A-Za-z0-9-]*|\d[A-Za-z0-9-]*`;
const CODE_PATTERNS = [
    new RegExp(String.raw `\s*\([^()]*\b${CODE_WORD}\b[^()]*\)`, 'gi'),
    new RegExp(String.raw `,?\s*\b(?:con\s+)?(?:el\s+)?${CODE_WORD}(?:\s+de\s+(?:la\s+)?propiedad)?\.?\s*(?:es\s+)?[:#]?\s*(?:${CODE_TOKEN})\b`, 'gi'),
    /\bCOD-?\d[\w-]*/gi,
    /\b(?:FB|IG|TK)-[A-Z0-9]{4,}\b/g,
];
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const factCodes = (factsText) => {
    const out = new Set();
    for (const m of factsText.matchAll(/\\?"(?:codigo|code|refCode)\\?"\s*:\s*\\?"([^"\\]{2,40})/g)) {
        const code = m[1].trim();
        if (/[A-Za-z]/.test(code) && /\d/.test(code) && code.length >= 3)
            out.add(code);
    }
    return [...out];
};
const stripInternalCodes = (text, factsText = '') => {
    let out = text;
    for (const re of CODE_PATTERNS)
        out = out.replace(re, '');
    for (const code of factCodes(factsText)) {
        out = out.replace(new RegExp(String.raw `(?<![\w-])${escapeRe(code)}(?![\w-])`, 'gi'), '');
    }
    if (out === text)
        return { text, removed: false };
    const tidy = out
        .replace(/\(\s*\)/g, '')
        .replace(/[ \t]+([,.;:!?])/g, '$1')
        .replace(/([¿¡])\s+/g, '$1')
        .replace(/,\s*([.;:!?])/g, '$1')
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/^[ \t]*[,;:][ \t]*/gm, '')
        .replace(/^[ \t]+|[ \t]+$/gm, '');
    return { text: tidy, removed: true };
};
exports.stripInternalCodes = stripInternalCodes;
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
            if ((current + ' ' + sentence).trim().length > MAX_MESSAGE_CHARS &&
                current) {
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
    return [
        ...chunks.slice(0, MAX_MESSAGES - 1),
        chunks.slice(MAX_MESSAGES - 1).join('\n\n'),
    ];
};
exports.splitMessages = splitMessages;
const SENSITIVE_PATTERNS = [
    ['jwt', /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/],
    ['clave_privada', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
    ['clave_aws', /\b(AKIA|ASIA)[0-9A-Z]{16}\b/],
    ['clave_openai', /\bsk-(proj-|live-|test-)?[A-Za-z0-9_-]{20,}/],
    ['token_meta', /\bEAA[A-Za-z0-9]{30,}/],
    ['token_bearer', /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/i],
    [
        'cadena_conexion',
        /\b(postgres(ql)?|mysql|mariadb|mongodb(\+srv)?|redis|rediss|amqp):\/\/\S+/i,
    ],
    [
        'variable_entorno',
        /^\s*(export\s+)?[A-Z][A-Z0-9]*_[A-Z0-9_]{2,}\s*=\s*\S+/m,
    ],
    [
        'contrasena',
        /\b(contrase[nñ]a|password|passwd|clave\s+de\s+acceso)\s*[:=]\s*\S+/i,
    ],
    [
        'id_interno',
        /\b[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/i,
    ],
    ['secreto_largo', /(?<![\w/.-])[A-Za-z0-9+/_-]{40,}={0,2}(?![\w/.-])/],
];
const findSecrets = (text) => {
    const outside = text.replace(URL, ' ');
    return SENSITIVE_PATTERNS.filter(([, re]) => re.test(outside)).map(([name]) => name);
};
exports.findSecrets = findSecrets;
function hardChecks(input) {
    const stripped = (0, exports.stripInternalCodes)(String(input.reply ?? '').trim(), input.factsText);
    const reply = stripped.text.trim();
    const blocking = [];
    if (!reply)
        blocking.push('respuesta_vacia');
    if (input.intent &&
        !exports.ALLOWED_INTENTS.includes(input.intent)) {
        blocking.push(`intent_no_permitido:${input.intent}`);
    }
    for (const url of reply.match(URL) ?? []) {
        const clean = url.replace(/[.,;:!?)]+$/, '');
        if (!hostAllowed(clean, input.allowedHosts))
            blocking.push(`enlace_no_permitido:${clean.slice(0, 80)}`);
    }
    for (const kind of (0, exports.findSecrets)(reply))
        blocking.push(`dato_sensible:${kind}`);
    return { reply, codesRemoved: stripped.removed, blocking };
}
function detectHints(input) {
    const hints = [];
    const { reply, factsText } = input;
    const known = (0, exports.numbersIn)(factsText);
    for (const n of (0, exports.numbersIn)(reply.replace(URL, ' '))) {
        if (n > FREE_NUMBER_MAX && !known.has(n))
            hints.push(`cifra_sin_fuente:${n}`);
    }
    const factsLower = factsText.toLowerCase();
    for (const email of reply
        .replace(URL, ' ')
        .match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) ?? []) {
        if (!factsLower.includes(email.toLowerCase()))
            hints.push(`correo_sin_fuente:${email}`);
    }
    const normalized = (0, text_utils_1.normalizeText)(reply);
    for (const phrase of exports.FORBIDDEN_PHRASES) {
        if (normalized.includes((0, text_utils_1.normalizeText)(phrase)))
            hints.push(`frase_prohibida:${phrase}`);
    }
    if (input.previousBotMessage &&
        (0, text_utils_1.normalizeText)(input.previousBotMessage) === normalized) {
        hints.push('repite_mensaje_anterior');
    }
    if (bookingIntent(input.intent) &&
        (0, exports.claimsBooking)(reply) &&
        !hasBookingFact(factsText)) {
        hints.push('cita_sin_registrar');
    }
    return hints;
}
function finalizeMessages(reply, maxEmojisPerMessage = 1) {
    let emojisTrimmed = false;
    const messages = (0, exports.splitMessages)(reply).map((m) => {
        let seen = 0;
        const fixed = m.replace(EMOJI, (e) => ++seen <= maxEmojisPerMessage ? e : '');
        if (seen > maxEmojisPerMessage)
            emojisTrimmed = true;
        return fixed.replace(/[ \t]{2,}/g, ' ').trim();
    });
    return { messages: messages.filter(Boolean), emojisTrimmed };
}
function validateReply(input) {
    const factsText = (0, exports.flattenFacts)(input.facts);
    const hard = hardChecks({
        reply: input.reply,
        intent: input.intent,
        factsText,
        allowedHosts: input.allowedHosts,
    });
    const violations = hard.codesRemoved
        ? ['codigo_interno_quitado']
        : [];
    if (!hard.reply)
        return {
            status: 'BLOCKED',
            messages: [],
            violations: [...violations, 'respuesta_vacia'],
        };
    violations.push(...hard.blocking, ...detectHints({
        reply: hard.reply,
        intent: input.intent,
        factsText,
        previousBotMessage: input.previousBotMessage,
    }));
    if (violations.some((v) => v !== 'codigo_interno_quitado')) {
        return { status: 'BLOCKED', messages: [], violations };
    }
    const final = finalizeMessages(hard.reply, input.maxEmojisPerMessage ?? 1);
    if (final.emojisTrimmed)
        violations.push('emojis_recortados');
    return {
        status: hard.codesRemoved || final.emojisTrimmed ? 'CORRECTED' : 'OK',
        messages: final.messages,
        violations,
    };
}
//# sourceMappingURL=reply-validator.js.map