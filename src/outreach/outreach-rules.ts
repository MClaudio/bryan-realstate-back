import { PropertyType } from '@prisma/client';
import type { ContactPreferences } from '../agent/client-profile';
import { clientAllows, nextAllowedSlot } from '../property-alerts/alert-schedule';
import { ECUADOR_OFFSET_MINUTES, isWithinSchedule, WeeklySchedule } from '../lead-capture/utils/schedule';

/**
 * Reglas puras de la fase 8 (sin base de datos), para poder probarlas:
 * - cuándo toca cada recordatorio de visita (BRE-40),
 * - los textos de las plantillas (deben coincidir con las aprobadas en Meta).
 */

// ── Recordatorios de visitas ─────────────────────────────────────────────────────────

/** Los recordatorios son de una visita que el cliente pidió: se envían todos los días de 07:00 a 21:00. */
export const REMINDER_HOURS: WeeklySchedule = Object.fromEntries(
  ['1', '2', '3', '4', '5', '6', '7'].map((d) => [d, [['07:00', '21:00']] as [string, string][]]),
);

export type ReminderKind = '24h' | '2h';

const H = 3600_000;
/**
 * Ventana de cada recordatorio respecto del inicio de la visita:
 * - se abre `opens` antes y se cierra `closes` antes (después ya no tiene sentido);
 * - no se envía si la cita se agendó con menos de `minNotice` de anticipación (el cliente la acaba de pedir).
 */
export const REMINDER_WINDOWS: Record<ReminderKind, { opens: number; closes: number; minNotice: number }> = {
  '24h': { opens: 24 * H, closes: 6 * H, minNotice: 20 * H },
  '2h': { opens: 3 * H, closes: 1 * H, minNotice: 3 * H },
};

export type ReminderSkipReason = 'agendada_con_poca_anticipacion' | 'fuera_de_ventana' | 'restriccion_cliente';
export type ReminderDecision = { action: 'send' } | { action: 'wait' } | { action: 'skip'; reason: ReminderSkipReason };

export function reminderDecision(
  appt: { startsAt: Date; createdAt: Date },
  kind: ReminderKind,
  now: Date,
  prefs?: ContactPreferences | null,
): ReminderDecision {
  const w = REMINDER_WINDOWS[kind];
  const start = appt.startsAt.getTime();
  if (start - appt.createdAt.getTime() < w.minNotice) return { action: 'skip', reason: 'agendada_con_poca_anticipacion' };
  const opens = start - w.opens;
  const closes = start - w.closes;
  if (now.getTime() < opens) return { action: 'wait' };
  if (now.getTime() >= closes) return { action: 'skip', reason: 'fuera_de_ventana' };
  if (isWithinSchedule(REMINDER_HOURS, now) && clientAllows(now, prefs)) return { action: 'send' };
  // Fuera de horario: se espera, salvo que la próxima hora permitida ya caiga fuera de la ventana.
  const next = nextAllowedSlot(now, { sendHours: REMINDER_HOURS, prefs });
  if (next.getTime() >= closes) {
    // ¿Lo impide el horario general o las restricciones del cliente?
    const general = nextAllowedSlot(now, { sendHours: REMINDER_HOURS });
    return { action: 'skip', reason: general.getTime() < closes ? 'restriccion_cliente' : 'fuera_de_ventana' };
  }
  return { action: 'wait' };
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

/** Cuerpo de la plantilla `recordatorio_visita` (utilidad), igual al aprobado en Meta. */
export const renderReminder = (name: string, target: string, when: string) =>
  `Hola ${name}, te recordamos tu visita ${target} ${when}. Si necesitas cambiar el horario, avísanos por aquí.`;

/** Cuerpo de la plantilla `seguimiento_interes` (marketing), igual al aprobado en Meta. */
export const renderFollowup = (name: string, interest: string) =>
  `Hola ${name}, ¿te sigue interesando ${interest}? Si quieres, te cuento las novedades o coordinamos una visita.`;

/** Primer nombre para el saludo; "cliente" si no hay (igual que en los avisos). */
export const greetingName = (...names: (string | null | undefined)[]) =>
  names.map((n) => (n ?? '').trim().split(/\s+/)[0]).find(Boolean)?.slice(0, 60) || 'cliente';
