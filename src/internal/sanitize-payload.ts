const SENSITIVE_KEY =
  /(token|secret|apikey|api_key|password|passwd|authorization|cookie|signature|access_key)/i;

const MAX_DEPTH = 8;
const MAX_STRING = 5000;

/**
 * Copia del payload apta para guardar en integration_events: quita claves sensibles
 * (por si n8n reenviara algo de más) y recorta textos muy largos.
 */
export function sanitizePayload(value: unknown, depth = 0): unknown {
  if (depth > MAX_DEPTH) return '[…]';
  if (value === null || value === undefined) return value ?? null;
  if (typeof value === 'string') {
    return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value;
  }
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 200).map((item) => sanitizePayload(item, depth + 1));
  }
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    out[key] = SENSITIVE_KEY.test(key)
      ? '[redactado]'
      : sanitizePayload(item, depth + 1);
  }
  return out;
}
