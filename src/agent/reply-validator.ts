import { normalizeText, parseNumberToken } from '../recommendations/text-utils';

/**
 * Validador determinista de las respuestas del agente IA (capa 3 de "no inventar").
 * Se ejecuta ANTES de enviar cada respuesta al cliente.
 */
export const ALLOWED_INTENTS = [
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
] as const;
export type AgentIntent = (typeof ALLOWED_INTENTS)[number];

export const FORBIDDEN_PHRASES = [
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

/** Números "pequeños" de uso conversacional (una visita, 2 opciones…) que no requieren fuente. */
const FREE_NUMBER_MAX = 10;
const MAX_MESSAGE_CHARS = 400;
const MAX_MESSAGES = 3;

const EMOJI = /\p{Extended_Pictographic}(‍\p{Extended_Pictographic})*️?/gu;
const URL = /\bhttps?:\/\/[^\s<>()]+/gi;
const NUMBER_TOKEN = /\d[\d.,]*/g;

export interface ValidateReplyInput {
  reply: string;
  intent?: string;
  /** Resultados de las herramientas de esta ejecución + datos del lead que el agente recibió. */
  facts: unknown[];
  maxEmojisPerMessage?: number;
  /** Dominios permitidos en enlaces (wa.me, Maps, dominio propio, redes de la empresa…). */
  allowedHosts: string[];
  previousBotMessage?: string | null;
}

export interface ValidateReplyResult {
  status: 'OK' | 'CORRECTED' | 'BLOCKED';
  messages: string[];
  violations: string[];
}

const numbersIn = (text: string): Set<number> => {
  const out = new Set<number>();
  for (const raw of text.match(NUMBER_TOKEN) ?? []) {
    const n = parseNumberToken(raw);
    if (n !== null) out.add(n);
    // "28.000" también como 28000 y "10:30" como 10 y 30 (ya separados por la regex)
  }
  return out;
};

/**
 * Frases que dan una visita por agendada. Se revisan por oración, sin contar preguntas ni oraciones que
 * piden lo que falta ("para dejar la visita agendada me falta tu número").
 */
const BOOKING_CLAIMS = [
  /\b(visita|cita)\b[^.!?]{0,40}\b(agendad[ao]|reservad[ao]|registrad[ao]|separad[ao]|confirmad[ao]|lista)\b/,
  /\b(agende|agendamos|reserve|reservamos|registre|separe|separamos)\b/,
  /\b(queda|quedo|quedaria|esta)\b[^.!?]{0,30}\b(agendad[ao]|reservad[ao]|separad[ao])\b/,
  /\b(te\s+)?(la|lo)\s+dejo\b[^.!?]{0,40}\b(visita|cita|horario)\b/,
  /\bqueda\s+confirmad[ao]\b/,
];
// También con pronombre pegado ("para dejarte", "para agendartela") y las frases condicionales: la cita depende de
// un dato que todavía falta ("apenas me compartas…", "en cuanto me pases…", "una vez que me confirmes…").
const NOT_A_CLAIM =
  /\bpara\s+(dejar|que|agendar|reservar|confirmar|separar)\w*\b|\b(falta|faltan|faltaria|necesito|antes\s+de|apenas|en\s+cuanto|una\s+vez\s+que|cuando\s+me|si\s+me)\b|\b(compartas|compartes|envies|pases|confirmes|escribas|mandes)\b/;

/** ¿La respuesta da por agendada una visita? */
export const claimsBooking = (reply: string): boolean =>
  reply
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s && !s.includes('?') && !s.includes('¿'))
    .map((s) => normalizeText(s))
    .some((s) => !NOT_A_CLAIM.test(s) && BOOKING_CLAIMS.some((re) => re.test(s)));

/** ¿Hay una cita real en esta respuesta: agendar_visita respondió ok, o ya había una agendada? */
const hasBookingFact = (factsText: string): boolean =>
  /cita\\?"\s*:\s*\{\s*\\?"cuando/.test(factsText) || /visita_agendada/.test(factsText);

const flattenFacts = (facts: unknown[]): string => {
  try {
    return facts.map((f) => (typeof f === 'string' ? f : JSON.stringify(f))).join('\n');
  } catch {
    return '';
  }
};

/**
 * Códigos internos: el código de la propiedad y los de referencia del lead (FB-/IG-/TK-) nunca se le dicen al
 * cliente. Se quitan del texto: "(código 01)", "con el código 01", "COD-123", "TK-AB12C" y los códigos con letras
 * que devolvieron las herramientas ("GUA-12"). Un código solo numérico ("01") se quita solo si va rotulado
 * ("código 01"), para no tocar cifras ni fechas.
 */
// "referencia" queda fuera a propósito: el agente la usa en frases normales ("como referencia, 2 locales").
const CODE_WORD = String.raw`(?:c[oó]digo|cod|ref)`;
const CODE_TOKEN = String.raw`[A-Za-z0-9][A-Za-z0-9-]*\d[A-Za-z0-9-]*|\d[A-Za-z0-9-]*`;
const CODE_PATTERNS = [
  new RegExp(String.raw`\s*\([^()]*\b${CODE_WORD}\b[^()]*\)`, 'gi'),
  new RegExp(
    String.raw`,?\s*\b(?:con\s+)?(?:el\s+)?${CODE_WORD}(?:\s+de\s+(?:la\s+)?propiedad)?\.?\s*(?:es\s+)?[:#]?\s*(?:${CODE_TOKEN})\b`,
    'gi',
  ),
  /\bCOD-?\d[\w-]*/gi,
  /\b(?:FB|IG|TK)-[A-Z0-9]{4,}\b/g,
];
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const factCodes = (factsText: string): string[] => {
  const out = new Set<string>();
  for (const m of factsText.matchAll(/\\?"(?:codigo|code|refCode)\\?"\s*:\s*\\?"([^"\\]{2,40})/g)) {
    const code = m[1].trim();
    if (/[A-Za-z]/.test(code) && /\d/.test(code) && code.length >= 3) out.add(code);
  }
  return [...out];
};

export const stripInternalCodes = (text: string, factsText = ''): { text: string; removed: boolean } => {
  let out = text;
  for (const re of CODE_PATTERNS) out = out.replace(re, '');
  for (const code of factCodes(factsText)) {
    out = out.replace(new RegExp(String.raw`(?<![\w-])${escapeRe(code)}(?![\w-])`, 'gi'), '');
  }
  if (out === text) return { text, removed: false };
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

const hostAllowed = (url: string, allowedHosts: string[]): boolean => {
  try {
    const host = new globalThis.URL(url).hostname.toLowerCase();
    return allowedHosts.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
};

/** Divide en hasta 3 mensajes cortos, respetando párrafos y oraciones. */
export const splitMessages = (text: string): string[] => {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const chunks: string[] = [];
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
      } else current = `${current} ${sentence}`;
    }
    if (current.trim()) chunks.push(current.trim());
  }
  if (chunks.length <= MAX_MESSAGES) return chunks;
  return [...chunks.slice(0, MAX_MESSAGES - 1), chunks.slice(MAX_MESSAGES - 1).join('\n\n')];
};

export function validateReply(input: ValidateReplyInput): ValidateReplyResult {
  const violations: string[] = [];
  let status: ValidateReplyResult['status'] = 'OK';
  const factsText = flattenFacts(input.facts);
  // 0) Códigos internos fuera antes de revisar nada más (lo que se valida es lo que se va a enviar).
  const stripped = stripInternalCodes(String(input.reply ?? '').trim(), factsText);
  const reply = stripped.text.trim();
  if (stripped.removed) violations.push('codigo_interno_quitado');

  if (!reply) return { status: 'BLOCKED', messages: [], violations: [...violations, 'respuesta_vacia'] };

  if (input.intent && !(ALLOWED_INTENTS as readonly string[]).includes(input.intent)) {
    violations.push(`intent_no_permitido:${input.intent}`);
    status = 'BLOCKED';
  }

  // 1) Cifras: toda cifra mayor a 10 debe estar en lo que devolvieron las herramientas.
  const known = numbersIn(factsText);
  const replyWithoutUrls = reply.replace(URL, ' ');
  for (const n of numbersIn(replyWithoutUrls)) {
    if (n > FREE_NUMBER_MAX && !known.has(n)) {
      violations.push(`cifra_sin_fuente:${n}`);
      status = 'BLOCKED';
    }
  }

  // 2) Enlaces: solo dominios permitidos y que aparezcan en las herramientas (o wa.me de la empresa).
  for (const url of reply.match(URL) ?? []) {
    const clean = url.replace(/[.,;:!?)]+$/, '');
    if (!hostAllowed(clean, input.allowedHosts)) {
      violations.push(`enlace_no_permitido:${clean.slice(0, 80)}`);
      status = 'BLOCKED';
    }
  }

  // 3) Frases de plantilla / suposiciones.
  const normalized = normalizeText(reply);
  for (const phrase of FORBIDDEN_PHRASES) {
    if (normalized.includes(normalizeText(phrase))) {
      violations.push(`frase_prohibida:${phrase}`);
      status = 'BLOCKED';
    }
  }

  // 4) Mismo mensaje que el turno anterior (suena a robot).
  if (
    input.previousBotMessage &&
    normalizeText(input.previousBotMessage) === normalized
  ) {
    violations.push('repite_mensaje_anterior');
    status = 'BLOCKED';
  }

  // 5) Cita: no se puede dar una visita por agendada si agendar_visita no la registró (o no existía ya).
  if (claimsBooking(reply) && !hasBookingFact(factsText)) {
    violations.push('cita_sin_registrar');
    status = 'BLOCKED';
  }

  if (status === 'BLOCKED') return { status, messages: [], violations };
  if (stripped.removed) status = 'CORRECTED';

  // 6) Correcciones automáticas: emojis de más y mensajes largos.
  const maxEmojis = input.maxEmojisPerMessage ?? 1;
  let messages = splitMessages(reply);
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
