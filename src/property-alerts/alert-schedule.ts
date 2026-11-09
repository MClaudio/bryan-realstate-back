import { ContactPreferences } from '../agent/client-profile';
import { ecuadorWallClock, isWithinSchedule, WeeklySchedule } from '../lead-capture/utils/schedule';

/** Horario de envío por defecto: lunes a viernes 9–19 h, sábado 9–14 h (hora de Ecuador). */
export const DEFAULT_SEND_HOURS: WeeklySchedule = {
  '1': [['09:00', '19:00']],
  '2': [['09:00', '19:00']],
  '3': [['09:00', '19:00']],
  '4': [['09:00', '19:00']],
  '5': [['09:00', '19:00']],
  '6': [['09:00', '14:00']],
};

const STEP_MS = 15 * 60_000;
const MAX_LOOKAHEAD_MS = 21 * 86400_000;

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
};

/** ¿El cliente acepta ser contactado en este momento? (contactPreferences, sección 3.1.1) */
export const clientAllows = (date: Date, prefs: ContactPreferences | null | undefined): boolean => {
  if (!prefs) return true;
  const { isoDay, minutes, ymd } = ecuadorWallClock(date);
  if (prefs.no_contact_until && ymd < prefs.no_contact_until) return false;
  if (prefs.allowed_days?.length && !prefs.allowed_days.includes(isoDay)) return false;
  return !(prefs.no_contact_windows ?? []).some(
    (w) => w.days.includes(isoDay) && minutes >= toMin(w.from) && minutes < toMin(w.to),
  );
};

/**
 * Primer momento >= `from` que cae dentro del horario de envío, no es feriado y respeta las
 * restricciones del cliente. Si el momento ya es válido se devuelve tal cual (envío inmediato).
 */
export function nextAllowedSlot(
  from: Date,
  opts: { sendHours?: WeeklySchedule | null; nonWorkingDays?: string[]; prefs?: ContactPreferences | null },
): Date {
  const hours = opts.sendHours && Object.keys(opts.sendHours).length ? opts.sendHours : DEFAULT_SEND_HOURS;
  const holidays = new Set(opts.nonWorkingDays ?? []);
  const ok = (d: Date) =>
    isWithinSchedule(hours, d) && !holidays.has(ecuadorWallClock(d).ymd) && clientAllows(d, opts.prefs);
  if (ok(from)) return from;
  // Se avanza en pasos de 15 min alineados al cuarto de hora (9:00, 9:15…).
  let t = Math.ceil(from.getTime() / STEP_MS) * STEP_MS;
  const limit = from.getTime() + MAX_LOOKAHEAD_MS;
  while (t <= limit) {
    const d = new Date(t);
    if (ok(d)) return d;
    t += STEP_MS;
  }
  return new Date(limit); // sin ventana posible en 3 semanas: se deja al final (no debería pasar)
}
