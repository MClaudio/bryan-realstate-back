import { createHash } from 'crypto';

/**
 * Intereses y restricciones que el agente capta en la conversación (sección 3.1.1 del plan).
 * - Intereses → bloque delimitado dentro de Client.interestDescription (no toca el texto del asesor).
 * - Restricciones de contacto → entrada fechada en Client.notes + Client.contactPreferences.
 */
export const PROFILE_FIELDS = [
  'tipo',
  'zonas',
  'presupuesto_min',
  'presupuesto_max',
  'uso',
  'area_min_m2',
  'servicios',
  'caracteristicas',
  'plazo',
  'pago',
  'familia',
  'descartes',
  'otros',
] as const;
export type ProfileField = (typeof PROFILE_FIELDS)[number];

const LIST_FIELDS: ProfileField[] = ['zonas', 'servicios', 'caracteristicas', 'descartes', 'otros'];

export type ClientProfile = Partial<Record<ProfileField, string | number | string[]>>;

export interface InterestFact {
  field: ProfileField;
  value: string | number | string[];
}

export const BLOCK_START = '— Captado por el asistente';
export const BLOCK_END = '— Fin de lo captado por el asistente —';

const asList = (v: unknown): string[] =>
  (Array.isArray(v) ? v : [v])
    .map((x) => String(x ?? '').trim())
    .filter(Boolean);

/** Escalares: el dato nuevo reemplaza al anterior. Listas: se suman sin repetir. */
export function mergeProfile(current: ClientProfile | null | undefined, facts: InterestFact[]): {
  profile: ClientProfile;
  changed: string[];
} {
  const profile: ClientProfile = { ...(current ?? {}) };
  const changed: string[] = [];
  for (const fact of facts) {
    if (!(PROFILE_FIELDS as readonly string[]).includes(fact.field)) continue;
    if (LIST_FIELDS.includes(fact.field)) {
      const before = asList(profile[fact.field]);
      const merged = [...new Set([...before, ...asList(fact.value)])];
      if (merged.length !== before.length) {
        profile[fact.field] = merged;
        changed.push(fact.field);
      }
    } else {
      const value =
        typeof fact.value === 'number' ? fact.value : asList(fact.value).join(', ');
      if (value !== '' && profile[fact.field] !== value) {
        profile[fact.field] = value;
        changed.push(fact.field);
      }
    }
  }
  return { profile, changed };
}

export const profileHash = (profile: ClientProfile): string =>
  createHash('sha256')
    .update(JSON.stringify(Object.keys(profile).sort().map((k) => [k, profile[k as ProfileField]])))
    .digest('hex');

const usd = (n: unknown) =>
  typeof n === 'number' ? `USD ${n.toLocaleString('es-EC')}` : String(n);

/** Texto legible del perfil (lo lee el asesor y el parser de criterios del recomendador). */
export function renderProfile(p: ClientProfile): string {
  const parts: string[] = [];
  const zonas = asList(p.zonas);
  const head = [
    p.tipo ? `Busca ${String(p.tipo).toLowerCase()}` : 'Busca propiedad',
    p.uso ? `para ${p.uso}` : '',
    zonas.length ? `en ${zonas.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join(' ');
  parts.push(head);
  if (p.presupuesto_min && p.presupuesto_max) {
    parts.push(`presupuesto entre ${usd(p.presupuesto_min)} y ${usd(p.presupuesto_max)}`);
  } else if (p.presupuesto_max) parts.push(`hasta ${usd(p.presupuesto_max)}`);
  else if (p.presupuesto_min) parts.push(`desde ${usd(p.presupuesto_min)}`);
  if (p.area_min_m2) parts.push(`mínimo ${p.area_min_m2} m2`);
  const servicios = asList(p.servicios);
  if (servicios.length) parts.push(`con ${servicios.join(', ')}`);
  const caracteristicas = asList(p.caracteristicas);
  if (caracteristicas.length) parts.push(caracteristicas.join(', '));
  let text = parts.join(', ') + '.';
  if (p.plazo) text += ` Plazo de compra: ${p.plazo}.`;
  if (p.pago) text += ` Forma de pago: ${p.pago}.`;
  if (p.familia) text += ` ${p.familia}.`;
  const descartes = asList(p.descartes);
  if (descartes.length) text += ` Descartó: ${descartes.join('; ')}.`;
  const otros = asList(p.otros);
  if (otros.length) text += ` ${otros.join('. ')}.`;
  return text.replace(/\s+/g, ' ').trim();
}

const ecDate = (d: Date) =>
  new Date(d.getTime() - 5 * 3600_000).toISOString().slice(0, 10).split('-').reverse().join('/');

/** Reemplaza (o agrega) solo el bloque del asistente; el texto manual del asesor queda intacto. */
export function upsertAssistantBlock(existing: string | null | undefined, profile: ClientProfile, now = new Date()): string {
  const block = `${BLOCK_START} (actualizado ${ecDate(now)}) —\n${renderProfile(profile)}\n${BLOCK_END}`;
  const text = existing ?? '';
  const start = text.indexOf(BLOCK_START);
  const end = text.indexOf(BLOCK_END);
  if (start >= 0 && end > start) {
    return (text.slice(0, start) + block + text.slice(end + BLOCK_END.length)).trim();
  }
  return [text.trim(), block].filter(Boolean).join('\n\n');
}

/** Agrega una entrada fechada a las notas, sin borrar nada; no repite la misma restricción. */
export function appendAssistantNote(
  notes: string | null | undefined,
  text: string,
  quote: string | null,
  now = new Date(),
): string {
  const current = notes ?? '';
  const body = `Restricción de contacto: ${text.trim().replace(/\.$/, '')}.`;
  if (current.includes(body)) return current;
  const q = quote ? ` (Mensaje del cliente: "${quote.trim().slice(0, 160)}")` : '';
  return [current.trim(), `[Asistente ${ecDate(now)}] ${body}${q}`].filter(Boolean).join('\n');
}

export interface ContactPreferences {
  /** [{ days: [1..7], from: "HH:MM", to: "HH:MM" }] ventanas en que NO se debe contactar */
  no_contact_windows?: { days: number[]; from: string; to: string }[];
  /** Días permitidos (1 = lunes … 7 = domingo); si existe, fuera de ellos no se contacta. */
  allowed_days?: number[];
  preferred_channel?: 'whatsapp' | 'llamada' | 'correo';
  no_calls?: boolean;
  /** YYYY-MM-DD: no contactar antes de esta fecha (viaje, etc.) */
  no_contact_until?: string;
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export function sanitizePreferences(input: unknown): ContactPreferences {
  const p = (input ?? {}) as Record<string, unknown>;
  const out: ContactPreferences = {};
  if (Array.isArray(p.no_contact_windows)) {
    out.no_contact_windows = p.no_contact_windows
      .map((w) => w as { days?: unknown; from?: unknown; to?: unknown })
      .filter((w) => Array.isArray(w.days) && HHMM.test(String(w.from)) && HHMM.test(String(w.to)))
      .map((w) => ({
        days: (w.days as unknown[]).map(Number).filter((d) => d >= 1 && d <= 7),
        from: String(w.from),
        to: String(w.to),
      }))
      .filter((w) => w.days.length);
  }
  if (Array.isArray(p.allowed_days)) {
    const days = p.allowed_days.map(Number).filter((d) => d >= 1 && d <= 7);
    if (days.length) out.allowed_days = [...new Set(days)].sort();
  }
  if (['whatsapp', 'llamada', 'correo'].includes(String(p.preferred_channel))) {
    out.preferred_channel = p.preferred_channel as ContactPreferences['preferred_channel'];
  }
  if (typeof p.no_calls === 'boolean') out.no_calls = p.no_calls;
  if (typeof p.no_contact_until === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.no_contact_until)) {
    out.no_contact_until = p.no_contact_until;
  }
  return out;
}

export function mergePreferences(a: unknown, b: ContactPreferences): ContactPreferences {
  const base = sanitizePreferences(a);
  return {
    ...base,
    ...b,
    no_contact_windows: [...(base.no_contact_windows ?? []), ...(b.no_contact_windows ?? [])],
  };
}

/** Texto corto para la primera línea del traspaso: "⚠️ Solo fines de semana". */
export function preferencesSummary(p: ContactPreferences | null | undefined): string | null {
  if (!p) return null;
  const days = ['', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
  const parts: string[] = [];
  if (p.allowed_days?.length) parts.push(`solo ${p.allowed_days.map((d) => days[d]).join(', ')}`);
  for (const w of p.no_contact_windows ?? []) {
    parts.push(`no contactar ${w.days.map((d) => days[d]).join(', ')} ${w.from}–${w.to}`);
  }
  if (p.no_calls) parts.push('no llamar, solo mensajes');
  if (p.preferred_channel) parts.push(`prefiere ${p.preferred_channel}`);
  if (p.no_contact_until) parts.push(`no contactar antes del ${p.no_contact_until}`);
  return parts.length ? `⚠️ ${parts.join('; ')}` : null;
}
