import { PropertyType } from '@prisma/client';
import type { ContactPreferences } from '../agent/client-profile';
import { clientAllows } from '../property-alerts/alert-schedule';
import { ECUADOR_OFFSET_MINUTES } from '../lead-capture/utils/schedule';

/**
 * Reglas puras de la fase 8 (sin base de datos), para poder probarlas:
 * - cuándo toca cada recordatorio de visita (BRE-40),
 * - los textos de las plantillas (deben coincidir con las aprobadas en Meta).
 */

// ── Recordatorio de visita ───────────────────────────────────────────────────────────

const H = 3600_000;
/** Minutos mínimos antes de la visita: después de eso ya no tiene sentido recordar. */
export const REMINDER_CLOSE_MIN = 5;
export const REMINDER_MINUTES_DEFAULT = 60;
export const REMINDER_MINUTES_MIN = 15;
export const REMINDER_MINUTES_MAX = 1440;

export type ReminderSkipReason = 'agendada_con_poca_anticipacion' | 'fuera_de_ventana' | 'restriccion_cliente';
export type ReminderDecision = { action: 'send' } | { action: 'wait' } | { action: 'skip'; reason: ReminderSkipReason };

/**
 * Un solo recordatorio, `minutesBefore` minutos antes de la visita:
 * - la ventana se abre `minutesBefore` antes y se cierra REMINDER_CLOSE_MIN antes;
 * - no se envía si la cita se agendó ya dentro de esa ventana (el cliente la acaba de pedir);
 * - respeta las restricciones de contacto del cliente: espera mientras lo impidan y se omite si la ventana se cierra.
 */
export function reminderDecision(
  appt: { startsAt: Date; createdAt: Date },
  minutesBefore: number,
  now: Date,
  prefs?: ContactPreferences | null,
): ReminderDecision {
  const start = appt.startsAt.getTime();
  const lead = minutesBefore * 60_000;
  if (start - appt.createdAt.getTime() < lead) return { action: 'skip', reason: 'agendada_con_poca_anticipacion' };
  const opens = start - lead;
  const closes = start - REMINDER_CLOSE_MIN * 60_000;
  const t = now.getTime();
  if (t < opens) return { action: 'wait' };
  const allowed = clientAllows(now, prefs);
  if (t >= closes) return { action: 'skip', reason: allowed ? 'fuera_de_ventana' : 'restriccion_cliente' };
  return allowed ? { action: 'send' } : { action: 'wait' };
}

// ── Textos ───────────────────────────────────────────────────────────────────────────

const TO_ARTICLE: Record<PropertyType, string> = {
  Casa: 'a la casa',
  Terreno: 'al terreno',
  Casa_y_terreno: 'a la casa con terreno',
  Departamento: 'al departamento',
  Finca: 'a la finca',
  Lote: 'al lote',
};
const THE_ARTICLE: Record<PropertyType, string> = {
  Casa: 'la casa',
  Terreno: 'el terreno',
  Casa_y_terreno: 'la casa con terreno',
  Departamento: 'el departamento',
  Finca: 'la finca',
  Lote: 'el lote',
};

type PropertyLabelInput =
  | { propertyType: PropertyType; referenceSector?: string | null; city?: { name: string } | null }
  | null
  | undefined;

/** " en Vicente Peña Reyes, Gualaceo". El código de la propiedad es interno: nunca va en un mensaje al cliente. */
const where = (p: NonNullable<PropertyLabelInput>) => {
  const place = [p.referenceSector?.trim(), p.city?.name].filter(Boolean).join(', ');
  return place ? ` en ${place}` : '';
};

/** "al terreno en Vicente Peña Reyes, Gualaceo" (variable {{2}} del recordatorio). */
export const visitTarget = (p: PropertyLabelInput): string =>
  p ? `${TO_ARTICLE[p.propertyType]}${where(p)}` : 'con nuestro asesor';

/** "el terreno en Vicente Peña Reyes, Gualaceo" (variable {{2}} del seguimiento). */
export const interestLabel = (p: PropertyLabelInput): string =>
  p ? `${THE_ARTICLE[p.propertyType]}${where(p)}` : 'encontrar tu propiedad';

const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const local = (d: Date) => new Date(d.getTime() + ECUADOR_OFFSET_MINUTES * 60_000);
const ymd = (d: Date) => local(d).toISOString().slice(0, 10);

/** "hoy a las 10:00" · "mañana jueves 12 de noviembre a las 10:00" · "el jueves 12 de noviembre a las 10:00" (hora de Ecuador). */
export function whenLabel(startsAt: Date, now: Date): string {
  const l = local(startsAt);
  const hour = `${String(l.getUTCHours()).padStart(2, '0')}:${String(l.getUTCMinutes()).padStart(2, '0')}`;
  const date = `${DAYS[l.getUTCDay()]} ${l.getUTCDate()} de ${MONTHS[l.getUTCMonth()]}`;
  if (ymd(startsAt) === ymd(now)) return `hoy a las ${hour}`;
  if (ymd(startsAt) === ymd(new Date(now.getTime() + 24 * H))) return `mañana ${date} a las ${hour}`;
  return `el ${date} a las ${hour}`;
}

/** Botones de las plantillas (el texto llega como mensaje del cliente cuando los toca). */
export const REMINDER_BUTTONS = ['Confirmo asistencia', 'Necesito reprogramar'] as const;
export const FOLLOWUP_BUTTONS = ['Sí, cuéntame más', 'Ya no me interesa', 'No deseo recibir avisos'] as const;

/** Variable {{4}} de la plantilla cuando la propiedad no tiene link de Maps. */
export const NO_LOCATION_TEXT = 'se la compartimos por este chat';

/** Cuerpo de la plantilla `recordatorio_visita_ubicacion` (utilidad), igual al aprobado en Meta. */
export const renderReminder = (name: string, target: string, when: string, locationUrl?: string | null) =>
  `Hola ${name}, le recordamos su visita ${target} ${when}. Ubicación: ${locationUrl?.trim() || NO_LOCATION_TEXT}. Si necesita cambiar el horario, avísenos por aquí.`;

/** "Buenos días" / "Buenas tardes" / "Buenas noches" según la hora de Ecuador. */
export const greetingForHour = (now: Date): string => {
  const h = local(now).getUTCHours();
  return h >= 5 && h < 12 ? 'Buenos días' : h >= 12 && h < 19 ? 'Buenas tardes' : 'Buenas noches';
};

/** Texto libre por Evolution (la línea del asesor): en usted, sin emojis y sin códigos internos. */
export const renderReminderText = (
  now: Date,
  name: string | null,
  target: string,
  when: string,
  locationUrl?: string | null,
) =>
  `${greetingForHour(now)}${name ? ` ${name}` : ''}, le recordamos su visita ${target} ${when}.` +
  `${locationUrl?.trim() ? ` Esta es la ubicación: ${locationUrl.trim()}.` : ''} Cualquier novedad, me escribe por aquí.`;

/** Cuerpo de la plantilla `seguimiento_interes` (marketing), igual al aprobado en Meta. */
export const renderFollowup = (name: string, interest: string) =>
  `Hola ${name}, ¿te sigue interesando ${interest}? Si quieres, te cuento las novedades o coordinamos una visita.`;

/** Texto libre del seguimiento por Evolution (línea del asesor): en usted y sin emojis. */
export const renderFollowupText = (now: Date, name: string | null, interest: string) =>
  `${greetingForHour(now)}${name ? ` ${name}` : ''}, ¿le sigue interesando ${interest}? Si gusta, le cuento las novedades o coordinamos una visita.`;

/** Seguimiento que el cliente aceptó (p. ej. tras conversar con su familia), por la línea del asesor. */
export const renderAgreedFollowupText = (now: Date, name: string | null, interest: string | null) =>
  `${greetingForHour(now)}${name ? ` ${name}` : ''}, le escribo como quedamos, para saber si han podido tomar alguna decisión${interest ? ` sobre ${interest}` : ''}.`;

/** Primer nombre para el saludo; "cliente" si no hay (igual que en los avisos). */
export const greetingName = (...names: (string | null | undefined)[]) =>
  names.map((n) => (n ?? '').trim().split(/\s+/)[0]).find(Boolean)?.slice(0, 60) || 'cliente';
