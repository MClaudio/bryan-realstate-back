import { ECUADOR_OFFSET_MINUTES } from '../lead-capture/utils/schedule';

const DAY_MS = 86_400_000;
const DAYS = [
  'domingo',
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado',
];
const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

const local = (d: Date) =>
  new Date(d.getTime() + ECUADOR_OFFSET_MINUTES * 60_000);
/** Número de día del calendario de Ecuador (para restar días sin que influya la hora). */
const dayNumber = (l: Date) => Math.floor(l.getTime() / DAY_MS);
/** Lunes = 0 … domingo = 6. */
const weekday = (l: Date) => (l.getUTCDay() + 6) % 7;

/** Solo el día, con las mismas reglas que spokenWhen: "hoy", "mañana", "este sábado"… */
export function spokenDay(date: Date, now: Date): string {
  const l = local(date);
  const n = local(now);
  const name = DAYS[l.getUTCDay()];
  const diff = dayNumber(l) - dayNumber(n);
  const daysLeftThisWeek = 6 - weekday(n);
  if (diff === 0) return 'hoy';
  if (diff === 1) return 'mañana';
  if (diff > 1 && diff <= daysLeftThisWeek) return `este ${name}`;
  if (diff > 1 && diff <= daysLeftThisWeek + 7)
    return `la próxima semana el día ${name}`;
  return `el ${name} ${l.getUTCDate()} de ${MONTHS[l.getUTCMonth()]}`;
}

/**
 * Día y hora de una visita como los diría una persona (hora de Ecuador):
 * "hoy a las 04:00 p. m." · "mañana a las 09:00 a. m." · "este sábado a las 09:00 a. m." ·
 * "la próxima semana el día lunes a las 09:00 a. m.". Más lejos sí lleva la fecha, porque el día solo no alcanza:
 * "el lunes 11 de enero a las 09:00 a. m.". Las semanas van de lunes a domingo.
 */
export function spokenWhen(startsAt: Date, now: Date): string {
  return `${spokenDay(startsAt, now)} ${spokenHour(startsAt)}`;
}

/**
 * Los horarios para ofrecer, un día por línea y con sus horas juntas (vienen en orden):
 * "hoy a las 04:00 p. m." · "mañana a las 09:00 a. m. o a las 11:30 a. m.".
 */
export function spokenSchedule(starts: Date[], now: Date): string[] {
  const days = new Map<string, string[]>();
  for (const s of starts) {
    const day = spokenDay(s, now);
    days.set(day, [...(days.get(day) ?? []), spokenHour(s)]);
  }
  return [...days].map(([day, hours]) => {
    const last = hours[hours.length - 1];
    const before = hours.slice(0, -1).join(', ');
    return `${day} ${before ? `${before} o ` : ''}${last}`;
  });
}

/** "a las 09:00 a. m.", "a la 01:00 p. m." (hora de Ecuador). */
function spokenHour(date: Date): string {
  const l = local(date);
  const h = l.getUTCHours();
  const h12 = h % 12 || 12;
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${h12 === 1 ? 'a la' : 'a las'} ${pad(h12)}:${pad(l.getUTCMinutes())} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}
