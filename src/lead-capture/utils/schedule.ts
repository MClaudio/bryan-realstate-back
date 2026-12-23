/**
 * Horarios semanales en hora de Ecuador: { "1": [["09:00","17:00"]], …, "7": [] } (1 = lunes).
 * Ecuador continental no tiene horario de verano: UTC-5 fijo.
 */
export type WeeklySchedule = Record<string, [string, string][]>;

export const ECUADOR_OFFSET_MINUTES = -5 * 60;

/** Fecha "de pared" en Ecuador: día ISO (1-7) y minutos desde medianoche. */
export const ecuadorWallClock = (date: Date): { isoDay: number; minutes: number; ymd: string } => {
  const local = new Date(date.getTime() + ECUADOR_OFFSET_MINUTES * 60_000);
  const dow = local.getUTCDay(); // 0 = domingo
  return {
    isoDay: dow === 0 ? 7 : dow,
    minutes: local.getUTCHours() * 60 + local.getUTCMinutes(),
    ymd: local.toISOString().slice(0, 10),
  };
};

const toMinutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
};

export const isWithinSchedule = (
  schedule: WeeklySchedule | null | undefined,
  date: Date,
): boolean => {
  if (!schedule) return false;
  const { isoDay, minutes } = ecuadorWallClock(date);
  const ranges = schedule[String(isoDay)] ?? [];
  return ranges.some(([from, to]) => minutes >= toMinutes(from) && minutes < toMinutes(to));
};

/** Horario de visitas cuando la agenda todavía no está configurada. */
export const DEFAULT_VISIT_HOURS: WeeklySchedule = {
  '1': [['09:00', '17:00']],
  '2': [['09:00', '17:00']],
  '3': [['09:00', '17:00']],
  '4': [['09:00', '17:00']],
  '5': [['09:00', '17:00']],
  '6': [['09:00', '13:00']],
};

const DAY_NAMES = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

/** "lunes a sábado de 07:00 a 20:00": agrupa los días seguidos que tienen el mismo horario. */
export const describeWeeklyHours = (schedule: WeeklySchedule): string => {
  const groups: { from: number; to: number; hours: string }[] = [];
  for (let day = 1; day <= 7; day++) {
    const hours = (schedule[String(day)] ?? []).map(([a, b]) => `de ${a} a ${b}`).join(' y ');
    const last = groups[groups.length - 1];
    if (last && last.to === day - 1 && last.hours === hours) last.to = day;
    else if (hours) groups.push({ from: day, to: day, hours });
  }
  return groups
    .map((g) => `${g.from === g.to ? DAY_NAMES[g.from] : `${DAY_NAMES[g.from]} a ${DAY_NAMES[g.to]}`} ${g.hours}`)
    .join('; ');
};
