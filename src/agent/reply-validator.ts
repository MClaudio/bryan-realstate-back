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

/**
 * El código de una propiedad se arma con el sector completo ("Gual-Sector…,Comunidad…-77"), así que puede ser
 * largo. Es solo un tope contra textos desmedidos.
 */
export const PROPERTY_CODE_MAX = 300;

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

export const numbersIn = (text: string): Set<number> => {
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
// No son citas hechas:
// - con pronombre pegado ("para dejarte", "para agendartela");
// - condicionales: la cita depende de un dato que falta ("apenas me compartas…", "una vez que me confirmes…");
// - ofertas: "si quieres… lo agendamos", "si te parece", "podemos", "te puedo ayudar", "te ayudo a ver si…".
const NOT_A_CLAIM = new RegExp(
  [
    String.raw`\bpara\s+(dejar|que|agendar|reservar|confirmar|separar)\w*\b`,
    String.raw`\b(falta|faltan|faltaria|necesito|antes\s+de|apenas|en\s+cuanto|una\s+vez\s+que|cuando\s+me|si\s+me)\b`,
    String.raw`\b(compartas|compartes|envies|pases|confirmes|escribas|mandes)\b`,
    String.raw`\b(si\s+(quieres|deseas|gustas|prefieres|te\s+parece|te\s+queda|te\s+viene|te\s+animas)|cuando\s+quieras|quieres\s+que|te\s+gustaria|podemos|podriamos|puedo|puedes|te\s+ayudo|ayudarte|ayudar|ver\s+si)\b`,
  ].join('|'),
);

/** ¿La respuesta da por agendada una visita? */
export const claimsBooking = (reply: string): boolean =>
  reply
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s && !s.includes('?') && !s.includes('¿'))
    .map((s) => normalizeText(s))
    .some(
      (s) => !NOT_A_CLAIM.test(s) && BOOKING_CLAIMS.some((re) => re.test(s)),
    );

/** Intenciones en las que una cita dada por hecha importa (sin intención declarada, se revisa siempre). */
const BOOKING_INTENTS = new Set([
  'agendar',
  'disponibilidad',
  'datos_cliente',
  'traspaso',
  'despedida',
]);
const bookingIntent = (intent?: string) =>
  !intent || BOOKING_INTENTS.has(intent);

/** ¿Hay una cita real en esta respuesta: agendar_visita respondió ok, o ya había una agendada? */
const hasBookingFact = (factsText: string): boolean =>
  /cita\\?"\s*:\s*\{\s*\\?"cuando/.test(factsText) ||
  /visita_agendada/.test(factsText);

export const flattenFacts = (facts: unknown[]): string => {
  try {
    return facts
      .map((f) => (typeof f === 'string' ? f : JSON.stringify(f)))
      .join('\n');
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
const CODE_IN_PARENS = new RegExp(
  String.raw`\s*\([^()]*\b${CODE_WORD}\b[^()]*\)`,
  'gi',
);
const CODE_PATTERNS = [
  new RegExp(
    String.raw`,?\s*\b(?:con\s+)?(?:el\s+)?${CODE_WORD}(?:\s+de\s+(?:la\s+)?propiedad)?\.?\s*(?:es\s+)?[:#]?\s*(?:${CODE_TOKEN})\b`,
    'gi',
  ),
  /\bCOD-?\d[\w-]*/gi,
  /\b(?:FB|IG|TK)-[A-Z0-9]{4,}\b/g,
];
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const CODE_FACT = new RegExp(
  String.raw`\\?"(?:codigo|code|refCode)\\?"\s*:\s*\\?"([^"\\]{2,${PROPERTY_CODE_MAX}})`,
  'g',
);

const factCodes = (factsText: string): string[] => {
  const out = new Set<string>();
  for (const m of factsText.matchAll(CODE_FACT)) {
    const code = m[1].trim();
    if (/[A-Za-z]/.test(code) && /\d/.test(code) && code.length >= 3)
      out.add(code);
  }
  return [...out];
};

export const stripInternalCodes = (
  text: string,
  factsText = '',
): { text: string; removed: boolean } => {
  let out = text.replace(CODE_IN_PARENS, '');
  // Antes que los patrones generales, los exactos, con su rótulo: aquellos no reconocen uno con comas ("código Gual-Sector…,…-77").
  for (const code of factCodes(factsText)) {
    out = out.replace(
      new RegExp(
        String.raw`(?:,?\s*\b(?:con\s+)?(?:el\s+)?${CODE_WORD}\.?\s*(?:es\s+)?[:#]?\s*)?(?<![\w-])${escapeRe(code)}(?![\w-])`,
        'gi',
      ),
      '',
    );
  }
  for (const re of CODE_PATTERNS) out = out.replace(re, '');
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
    // Se corta entre líneas u oraciones; una lista conserva un elemento por línea.
    for (const line of p.split('\n')) {
      line.split(/(?<=[.!?])\s+/).forEach((sentence, i) => {
        const joined = `${current}${i ? ' ' : '\n'}${sentence}`.trim();
        if (joined.length > MAX_MESSAGE_CHARS && current) {
          chunks.push(current.trim());
          current = sentence;
        } else current = joined;
      });
    }
    if (current.trim()) chunks.push(current.trim());
  }
  if (chunks.length <= MAX_MESSAGES) return chunks;
  return [
    ...chunks.slice(0, MAX_MESSAGES - 1),
    chunks.slice(MAX_MESSAGES - 1).join('\n\n'),
  ];
};

/**
 * Secretos y datos técnicos internos que JAMÁS se envían a un cliente. Son patrones objetivos (formato de un JWT,
 * de una clave de API, de una línea de .env…): si aparecen, se bloquea sin preguntar a nadie. Los datos sensibles
 * que dependen del contexto (clientes ajenos, comisiones, roles internos…) los revisa el auditor IA (regla R8).
 * Se buscan fuera de los enlaces permitidos (un enlace de Maps o una foto firmada no es un secreto).
 */
const SENSITIVE_PATTERNS: [string, RegExp][] = [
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

/** Tipos de secreto que contiene el texto (sin contar lo que va dentro de enlaces). */
export const findSecrets = (text: string): string[] => {
  const outside = text.replace(URL, ' ');
  return SENSITIVE_PATTERNS.filter(([, re]) => re.test(outside)).map(
    ([name]) => name,
  );
};

/**
 * Comprobaciones OBJETIVAS (no dependen de interpretar el sentido): quita códigos internos y bloquea secretos,
 * enlaces de dominios no permitidos, intenciones fuera de la lista y respuestas vacías. Las usa el auditor IA antes
 * de auditar y validateReply como primer paso.
 */
export function hardChecks(input: {
  reply: string;
  intent?: string;
  factsText: string;
  allowedHosts: string[];
}): { reply: string; codesRemoved: boolean; blocking: string[] } {
  const stripped = stripInternalCodes(
    String(input.reply ?? '').trim(),
    input.factsText,
  );
  const reply = stripped.text.trim();
  const blocking: string[] = [];
  if (!reply) blocking.push('respuesta_vacia');
  if (
    input.intent &&
    !(ALLOWED_INTENTS as readonly string[]).includes(input.intent)
  ) {
    blocking.push(`intent_no_permitido:${input.intent}`);
  }
  for (const url of reply.match(URL) ?? []) {
    const clean = url.replace(/[.,;:!?)]+$/, '');
    if (!hostAllowed(clean, input.allowedHosts))
      blocking.push(`enlace_no_permitido:${clean.slice(0, 80)}`);
  }
  for (const kind of findSecrets(reply)) blocking.push(`dato_sensible:${kind}`);
  return { reply, codesRemoved: stripped.removed, blocking };
}

/**
 * Detectores por palabras y cifras (cifras sin fuente, frases prohibidas, repetición, cita dada por hecha). Son
 * aproximados: con el auditor IA son solo PISTAS; sin él (respaldo), validateReply los usa para bloquear.
 */
export function detectHints(input: {
  reply: string;
  intent?: string;
  factsText: string;
  previousBotMessage?: string | null;
}): string[] {
  const hints: string[] = [];
  const { reply, factsText } = input;

  // Cifras: toda cifra mayor a 10 debe estar en las fuentes.
  const known = numbersIn(factsText);
  for (const n of numbersIn(reply.replace(URL, ' '))) {
    if (n > FREE_NUMBER_MAX && !known.has(n))
      hints.push(`cifra_sin_fuente:${n}`);
  }
  // Correos que no salen de las fuentes (el del propio cliente o el de la empresa sí): posible dato de otra persona.
  const factsLower = factsText.toLowerCase();
  for (const email of reply
    .replace(URL, ' ')
    .match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) ?? []) {
    if (!factsLower.includes(email.toLowerCase()))
      hints.push(`correo_sin_fuente:${email}`);
  }
  // Frases de plantilla / suposiciones.
  const normalized = normalizeText(reply);
  for (const phrase of FORBIDDEN_PHRASES) {
    if (normalized.includes(normalizeText(phrase)))
      hints.push(`frase_prohibida:${phrase}`);
  }
  // Mismo mensaje que el turno anterior (suena a robot).
  if (
    input.previousBotMessage &&
    normalizeText(input.previousBotMessage) === normalized
  ) {
    hints.push('repite_mensaje_anterior');
  }
  // Cita dada por hecha sin que agendar_visita la registrara. Solo en respuestas sobre la agenda: en una ficha o
  // un saludo, "lo agendamos" es una oferta.
  if (
    bookingIntent(input.intent) &&
    claimsBooking(reply) &&
    !hasBookingFact(factsText)
  ) {
    hints.push('cita_sin_registrar');
  }
  return hints;
}

/** Correcciones mecánicas: recorta emojis de más y parte en hasta 3 mensajes cortos. */
export function finalizeMessages(
  reply: string,
  maxEmojisPerMessage = 1,
): { messages: string[]; emojisTrimmed: boolean } {
  let emojisTrimmed = false;
  const messages = splitMessages(reply).map((m) => {
    let seen = 0;
    const fixed = m.replace(EMOJI, (e) =>
      ++seen <= maxEmojisPerMessage ? e : '',
    );
    if (seen > maxEmojisPerMessage) emojisTrimmed = true;
    return fixed.replace(/[ \t]{2,}/g, ' ').trim();
  });
  return { messages: messages.filter(Boolean), emojisTrimmed };
}

/**
 * Validación SOLO con reglas fijas. Es el respaldo del auditor IA (si OpenAI no responde) y la que usan los avisos
 * de nuevas propiedades. Cualquier pista de detectHints bloquea.
 */
export function validateReply(input: ValidateReplyInput): ValidateReplyResult {
  const factsText = flattenFacts(input.facts);
  const hard = hardChecks({
    reply: input.reply,
    intent: input.intent,
    factsText,
    allowedHosts: input.allowedHosts,
  });
  const violations: string[] = hard.codesRemoved
    ? ['codigo_interno_quitado']
    : [];
  if (!hard.reply)
    return {
      status: 'BLOCKED',
      messages: [],
      violations: [...violations, 'respuesta_vacia'],
    };

  violations.push(
    ...hard.blocking,
    ...detectHints({
      reply: hard.reply,
      intent: input.intent,
      factsText,
      previousBotMessage: input.previousBotMessage,
    }),
  );
  if (violations.some((v) => v !== 'codigo_interno_quitado')) {
    return { status: 'BLOCKED', messages: [], violations };
  }

  const final = finalizeMessages(hard.reply, input.maxEmojisPerMessage ?? 1);
  if (final.emojisTrimmed) violations.push('emojis_recortados');
  return {
    status: hard.codesRemoved || final.emojisTrimmed ? 'CORRECTED' : 'OK',
    messages: final.messages,
    violations,
  };
}
