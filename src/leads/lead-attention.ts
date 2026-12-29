import { LeadStage, Prisma } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
import { humanQueueRows, humanQueueState } from './human-queue';

/** Tiempo quieto a partir del cual un lead se marca y se avisa al asesor. */
export const ATTENTION_MS = 2 * 3600_000;

/**
 * - RESPONDER: el cliente espera respuesta (del asistente o de un asesor).
 * - RETOMAR: ya se le respondió, aunque fuera el asistente, y no volvió a escribir.
 */
export type AttentionKind = 'RESPONDER' | 'RETOMAR';
export interface LeadAttention {
  kind: AttentionKind;
  since: Date;
}

export interface AttentionFacts {
  leadId: string;
  stage: LeadStage;
  firstContactAt: Date;
  firstResponseAt: Date | null;
  /** El cliente pidió no recibir más seguimientos. */
  followupsStopped: boolean;
  lastDirection: 'IN' | 'OUT' | null;
  lastMessageAt: Date | null;
  /** El último mensaje está en un chat que el equipo dio por resuelto en Chatwoot. */
  lastResolved: boolean;
  /** El cliente escribió en algún chat. Quien solo comentó una publicación no se puede retomar por mensaje. */
  clientWrote: boolean;
  /** Última cita Agendada o Confirmada. */
  appointmentAt: Date | null;
}

/** Con cita, visita o negociación el ritmo es de días: de esos leads avisa "Te toca a ti". */
const REENGAGE_STAGES: LeadStage[] = [
  LeadStage.NUEVO,
  LeadStage.CONTACTADO,
  LeadStage.INTERESADO,
];

/** Qué le falta a un lead abierto y desde cuándo, o null si no lleva tanto tiempo quieto. */
export function attentionOf(
  f: AttentionFacts,
  /** Estado en la cola "Con asesor", si está en ella. */
  queue: {
    paused: boolean;
    pending: boolean;
    waitingSince: Date | null;
  } | null,
  now: Date,
): LeadAttention | null {
  const found = ((): LeadAttention | null => {
    if (queue?.pending && queue.waitingSince)
      return { kind: 'RESPONDER', since: queue.waitingSince };
    if (!f.lastMessageAt)
      return f.firstResponseAt
        ? null
        : { kind: 'RESPONDER', since: f.firstContactAt };
    if (f.lastDirection === 'IN')
      return queue?.paused || f.lastResolved
        ? null
        : { kind: 'RESPONDER', since: f.lastMessageAt };
    if (
      !f.clientWrote ||
      f.followupsStopped ||
      !REENGAGE_STAGES.includes(f.stage) ||
      (f.appointmentAt && f.appointmentAt > now)
    )
      return null;
    return { kind: 'RETOMAR', since: f.lastMessageAt };
  })();
  return found && now.getTime() - found.since.getTime() >= ATTENTION_MS
    ? found
    : null;
}

/** Leads abiertos que llevan más de ATTENTION_MS quietos. */
export async function leadsNeedingAttention(
  prisma: PrismaService,
  now = new Date(),
): Promise<Map<string, LeadAttention>> {
  const [facts, queueRows] = await Promise.all([
    prisma.$queryRaw<AttentionFacts[]>(Prisma.sql`
      SELECT l.id AS "leadId",
             l.stage::text AS "stage",
             l.first_contact_at AS "firstContactAt",
             l.first_response_at AS "firstResponseAt",
             l.followups_stopped AS "followupsStopped",
             last.direction::text AS "lastDirection",
             last.sent_at AS "lastMessageAt",
             coalesce(last.status = 'RESOLVED', false) AS "lastResolved",
             EXISTS (
               SELECT 1 FROM messages m JOIN conversations c ON c.id = m.conversation_id
               WHERE c.lead_id = l.id AND m.direction = 'IN'
             ) AS "clientWrote",
             (
               SELECT max(a.starts_at) FROM appointments a
               WHERE a.lead_id = l.id AND a.status IN ('AGENDADA', 'CONFIRMADA')
             ) AS "appointmentAt"
      FROM leads l
      LEFT JOIN LATERAL (
        SELECT m.direction, m.sent_at, c.status
        FROM messages m JOIN conversations c ON c.id = m.conversation_id
        WHERE c.lead_id = l.id
        ORDER BY m.sent_at DESC
        LIMIT 1
      ) last ON true
      WHERE l.stage NOT IN ('GANADO', 'PERDIDO')
    `),
    humanQueueRows(prisma),
  ]);
  const queue = new Map(
    queueRows.map((r) => [
      r.leadId,
      { paused: r.paused, ...humanQueueState(r) },
    ]),
  );
  const result = new Map<string, LeadAttention>();
  for (const f of facts) {
    const attention = attentionOf(f, queue.get(f.leadId) ?? null, now);
    if (attention) result.set(f.leadId, attention);
  }
  return result;
}
