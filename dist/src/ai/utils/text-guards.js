"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isKnownNumber = exports.numericVariants = exports.stripTrailingCallToAction = exports.toSingleParagraph = exports.stripEmojis = exports.asMultilineText = exports.asText = exports.toNumbers = exports.toWords = exports.stripAccents = void 0;
const stripAccents = (value) => value.normalize('NFD').replace(/[̀-ͯ]/g, '');
exports.stripAccents = stripAccents;
const toWords = (value) => (0, exports.stripAccents)(value.toLowerCase())
    .split(/[^a-z0-9ñ]+/i)
    .filter(Boolean);
exports.toWords = toWords;
const toNumbers = (value) => {
    const numbers = [];
    for (const match of value.matchAll(/(\d[\d.,]*)\s*(mil\b|k\b)?/gi)) {
        const digits = match[1].replace(/\D/g, '');
        if (!digits)
            continue;
        numbers.push(digits);
        if (match[2])
            numbers.push(`${digits}000`);
    }
    return numbers;
};
exports.toNumbers = toNumbers;
const asText = (value) => {
    if (typeof value !== 'string')
        return null;
    const trimmed = value.replace(/\s+/g, ' ').trim();
    return trimmed.length > 0 ? trimmed : null;
};
exports.asText = asText;
const asMultilineText = (value) => {
    if (typeof value !== 'string')
        return null;
    const trimmed = value
        .split(/\r?\n/)
        .map((line) => line.replace(/[ \t]+/g, ' ').trim())
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    return trimmed.length > 0 ? trimmed : null;
};
exports.asMultilineText = asMultilineText;
const stripEmojis = (value) => value
    .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}\u{20E3}]/gu, '')
    .replace(/[ \t]{2,}/g, ' ');
exports.stripEmojis = stripEmojis;
const toSingleParagraph = (value) => value
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•·]|\d+[.)])\s+/, '').trim())
    .filter(Boolean)
    .map((line) => (/[.!?:;]$/.test(line) ? line : `${line}.`))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
exports.toSingleParagraph = toSingleParagraph;
const CALL_TO_ACTION = /\s*(?:¡\s*)?(?:agend[ae]|reserv[ae]|coordin[ae]|solicit[ae]|ped[ií]|pid[ae]|contact[aeá]|escr[ií]b|ll[aá]m|comun[ií]c|no te lo pierdas|no pierdas|aprovech|consult[ae]|visit[ae]nos|te esperamos|m[aá]s informaci[oó]n)[^.!?]*[.!?]*\s*$/i;
const stripTrailingCallToAction = (value) => {
    let text = value.trim();
    for (let i = 0; i < 3; i += 1) {
        const sentences = text.match(/[^.!?]+[.!?]*/g) ?? [];
        const last = sentences[sentences.length - 1] ?? '';
        if (sentences.length < 2 || !CALL_TO_ACTION.test(last))
            break;
        text = sentences.slice(0, -1).join('').trim();
    }
    return text;
};
exports.stripTrailingCallToAction = stripTrailingCallToAction;
const numericVariants = (value) => {
    if (!Number.isFinite(value))
        return [];
    return [
        String(value).replace(/\D/g, ''),
        value.toFixed(2).replace(/\D/g, ''),
        String(Math.trunc(value)),
        String(Math.round(value)),
    ];
};
exports.numericVariants = numericVariants;
const isKnownNumber = (candidate, known) => known.has(candidate) || known.has(candidate.replace(/0+$/, '')) || known.has(candidate.replace(/00$/, ''));
exports.isKnownNumber = isKnownNumber;
//# sourceMappingURL=text-guards.js.map