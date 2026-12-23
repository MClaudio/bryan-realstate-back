import { Prisma } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service';

/** Fechas de un lead con las que se decide si alguien del equipo le debe una respuesta. */
export interface HumanQueueDates {
  /** El asistente está pausado en el lead o en alguna de sus conversaciones. */
  paused: boolean;
  /** Último mensaje del cliente en las conversaciones que lleva el equipo, sin las resueltas en Chatwoot. */
  lastClientAt: Date | null;
  /** Primer mensaje de la última tanda del cliente (después del último mensaje enviado). */
  burstStartAt: Date | null;
  lastAgentAt: Date | null;
  lastReactivatedAt: Date | null;
  /** Último mensaje del asistente antes de la última pausa: hasta ahí, el cliente estaba contestado. */
  lastBotBeforePauseAt: Date | null;
  lastHandoffAt: Date | null;
}

export interface HumanQueueState {
  pending: boolean;
  /** El asistente avisó a un asesor y nadie del equipo ha escrito desde entonces. */
  awaitingHandoff: boolean;
  waitingSince: Date | null;
}

const time = (d: Date | null) => (d ? d.getTime() : -Infinity);

/**
 * ¿El cliente espera respuesta de una persona?
 * - Traspaso abierto: sí, hasta que un asesor escriba o se reactive al asistente. El traspaso no pausa al
 *   asistente, así que lo que este conteste mientras tanto no cuenta como respuesta.
 * - Asistente pausado: sí, si el cliente escribió después de la última respuesta. Los mensajes automáticos
 *   posteriores a la pausa (recordatorios, avisos) no cuentan como respuesta.
 */
export function humanQueueState(d: HumanQueueDates): HumanQueueState {
  const none = { pending: false, awaitingHandoff: false, waitingSince: null };
  if (!d.lastClientAt) return none;
  const attended = Math.max(time(d.lastAgentAt), time(d.lastReactivatedAt));
  const burst = d.burstStartAt ?? d.lastClientAt;

  if (d.lastHandoffAt && time(d.lastHandoffAt) > attended) {
    return {
      pending: true,
      awaitingHandoff: true,
      waitingSince: burst < d.lastHandoffAt ? burst : d.lastHandoffAt,
    };
  }
  if (
    !d.paused ||
    time(d.lastClientAt) <= Math.max(attended, time(d.lastBotBeforePauseAt))
  )
    return none;
  return { pending: true, awaitingHandoff: false, waitingSince: burst };
}

export interface HumanQueueRow extends HumanQueueDates {
  leadId: string;
  clientMessage: string | null;
  channel: string | null;
  chatwootConversationId: number | null;
}

/** Leads que lleva el equipo: asistente pausado (en el lead o en una conversación) o traspaso sin contestar. */
export const humanQueueRows = (
  prisma: PrismaService,
): Promise<HumanQueueRow[]> =>
  prisma.$queryRaw<HumanQueueRow[]>(Prisma.sql`
    WITH ev AS (
      SELECT lead_id,
             max(created_at) FILTER (WHERE type = 'traspaso') AS handoff_at,
             max(created_at) FILTER (WHERE type = 'bot_reactivado') AS reactivated_at,
             max(created_at) FILTER (WHERE type = 'bot_pausado') AS paused_at
      FROM lead_events
      WHERE type IN ('traspaso', 'bot_reactivado', 'bot_pausado')
      GROUP BY lead_id
    ), candidates AS (
      SELECT l.id, l.bot_paused, ev.handoff_at, ev.reactivated_at, ev.paused_at,
             l.bot_paused OR EXISTS (
               SELECT 1 FROM conversations c WHERE c.lead_id = l.id AND c.bot_paused
             ) AS paused
      FROM leads l
      LEFT JOIN ev ON ev.lead_id = l.id
    ), team AS (
      SELECT q.*, s.last_agent_at, s.last_bot_at,
             coalesce(q.handoff_at > coalesce(greatest(s.last_agent_at, q.reactivated_at), '-infinity'), false) AS open_handoff
      FROM candidates q
      CROSS JOIN LATERAL (
        SELECT max(m.sent_at) FILTER (WHERE m.sender_type = 'AGENT') AS last_agent_at,
               max(m.sent_at) FILTER (WHERE m.sender_type = 'BOT' AND m.sent_at <= q.paused_at) AS last_bot_at
        FROM messages m JOIN conversations c ON c.id = m.conversation_id
        WHERE c.lead_id = q.id
      ) s
      WHERE q.paused OR q.handoff_at IS NOT NULL
    )
    SELECT t.id AS "leadId",
           t.paused,
           t.last_agent_at AS "lastAgentAt",
           t.last_bot_at AS "lastBotBeforePauseAt",
           t.reactivated_at AS "lastReactivatedAt",
           t.handoff_at AS "lastHandoffAt",
           last_in.sent_at AS "lastClientAt",
           last_in.content AS "clientMessage",
           last_in.channel::text AS "channel",
           last_in.chatwoot_conversation_id AS "chatwootConversationId",
           burst.start_at AS "burstStartAt"
    FROM team t
    LEFT JOIN LATERAL (
      SELECT m.sent_at, left(m.content, 280) AS content, c.channel, c.chatwoot_conversation_id
      FROM messages m JOIN conversations c ON c.id = m.conversation_id
      WHERE c.lead_id = t.id
        AND m.sender_type = 'CONTACT'
        AND c.status <> 'RESOLVED'
        AND (t.bot_paused OR t.open_handoff OR c.bot_paused)
      ORDER BY m.sent_at DESC
      LIMIT 1
    ) last_in ON true
    LEFT JOIN LATERAL (
      SELECT min(m.sent_at) AS start_at
      FROM messages m JOIN conversations c ON c.id = m.conversation_id
      WHERE c.lead_id = t.id
        AND m.sender_type = 'CONTACT'
        AND m.sent_at <= last_in.sent_at
        AND m.sent_at > coalesce((
          SELECT max(o.sent_at)
          FROM messages o JOIN conversations oc ON oc.id = o.conversation_id
          WHERE oc.lead_id = t.id AND o.direction = 'OUT' AND o.sent_at < last_in.sent_at
        ), '-infinity')
    ) burst ON true
    WHERE t.paused OR t.open_handoff
  `);
