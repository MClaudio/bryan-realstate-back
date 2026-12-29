import { LeadStage, PaymentMethod, SaleStage } from '@prisma/client';
import {
  STAGES_BY_METHOD,
  STAGE_LABELS,
  computeProgress,
} from '../sale-processes/sale-process.rules';

const DAY_MS = 24 * 3600_000;
/** Ecuador: UTC-5 todo el año. */
const EC_OFFSET_MS = 5 * 3600_000;

/** Días sin avance (ni respuesta del asesor) para volver a preguntar por una negociación o una decisión. */
export const FOLLOWUP_DAYS = 3;
/** Días sin mensajes para recordar que un interesado no tiene cita. */
export const NO_APPOINTMENT_DAYS = 2;

/**
 * El asesor respondió "lo está pensando" o "sigue en trámite". No es "seguimiento": ese tipo es el de los
 * seguimientos automáticos por WhatsApp, que se cuentan aparte.
 */
export const ADVISOR_CHECK_EVENT = 'seguimiento_asesor_manual';

/** Días que se recuerda una llamada prometida que nadie marcó como hecha. */
export const CALL_REMINDER_DAYS = 14;

/** Avisos de "Te toca a ti", en el orden en que se muestran. */
export const TASK_KINDS = [
  'LLAMAR',
  'RESPONDER',
  'CITA',
  'DECISION',
  'NEGOCIACION',
  'SIN_CITA',
] as const;
export type TaskKind = (typeof TASK_KINDS)[number];

export interface LeadFacts {
  stage: LeadStage;
  /** Tiene una cita Agendada o Confirmada (próxima, o pasada y sin marcar). */
  hasActiveAppointment: boolean;
  /** Último mensaje del lead o, si no hay, su primer contacto. */
  lastContactAt: Date;
  /** Cuándo entró en la etapa actual (null si no quedó en el historial). */
  stageSince: Date | null;
  /** Última vez que el asesor respondió "lo está pensando" o "sigue en trámite". */
  lastCheckAt: Date | null;
  /** Último cambio en una etapa del proceso de venta. */
  processMovedAt: Date | null;
}

const latest = (...dates: (Date | null)[]): Date | null =>
  dates.reduce<Date | null>(
    (max, d) => (d && (!max || d > max) ? d : max),
    null,
  );

const olderThan = (d: Date | null, days: number, now: Date) =>
  !d || now.getTime() - d.getTime() >= days * DAY_MS;

/** Aviso que genera la etapa de un lead, y desde cuándo espera. Los de chat y cita van aparte. */
export function leadTask(
  f: LeadFacts,
  now: Date,
): { kind: TaskKind; since: Date } | null {
  switch (f.stage) {
    case LeadStage.VISITA_REALIZADA:
      if (f.hasActiveAppointment) return null;
      if (f.lastCheckAt && !olderThan(f.lastCheckAt, FOLLOWUP_DAYS, now))
        return null;
      return {
        kind: 'DECISION',
        since: latest(f.stageSince, f.lastCheckAt) ?? f.lastContactAt,
      };
    case LeadStage.NEGOCIACION: {
      const moved = latest(f.stageSince, f.lastCheckAt, f.processMovedAt);
      return olderThan(moved, FOLLOWUP_DAYS, now)
        ? { kind: 'NEGOCIACION', since: moved ?? f.lastContactAt }
        : null;
    }
    case LeadStage.INTERESADO:
      return !f.hasActiveAppointment &&
        olderThan(f.lastContactAt, NO_APPOINTMENT_DAYS, now)
        ? { kind: 'SIN_CITA', since: f.lastContactAt }
        : null;
    case LeadStage.CITA_AGENDADA:
      // Canceló o no vino: la etapa dice "cita", pero ya no hay ninguna.
      return f.hasActiveAppointment
        ? null
        : { kind: 'SIN_CITA', since: f.lastContactAt };
    default:
      return null;
  }
}

/** Orden de la tabla de avisos y, dentro de cada uno, el que más espera primero. */
export const sortTasks = <T extends { kind: TaskKind; since: Date }>(
  tasks: T[],
): T[] =>
  [...tasks].sort(
    (a, b) =>
      TASK_KINDS.indexOf(a.kind) - TASK_KINDS.indexOf(b.kind) ||
      a.since.getTime() - b.since.getTime(),
  );

/** Primer instante de mañana en Ecuador. */
export const endOfEcuadorDay = (now: Date): Date => {
  const local = now.getTime() - EC_OFFSET_MS;
  return new Date((Math.floor(local / DAY_MS) + 1) * DAY_MS + EC_OFFSET_MS);
};

export interface ProcessRow {
  paymentMethod: PaymentMethod;
  stages: {
    stage: SaleStage;
    completed: boolean;
    createdAt: Date;
    updatedAt: Date;
  }[];
}

/** Avance del proceso de venta de la propiedad y la primera etapa que falta. */
export function processSummary(process: ProcessRow | null) {
  const method = process?.paymentMethod ?? PaymentMethod.Credito;
  const stages = process?.stages ?? [];
  const done = new Set(stages.filter((s) => s.completed).map((s) => s.stage));
  const missing = STAGES_BY_METHOD[method].find((s) => !done.has(s));
  return {
    progress: computeProgress(method, stages),
    missing: missing ? STAGE_LABELS[missing] : null,
  };
}

/** Último cambio hecho en el proceso. Crear las etapas (al abrirlo por primera vez) no cuenta como avance. */
export const processMovedAt = (process: ProcessRow | null): Date | null =>
  latest(
    ...(process?.stages ?? [])
      .filter((s) => s.updatedAt.getTime() - s.createdAt.getTime() > 1000)
      .map((s) => s.updatedAt),
  );
