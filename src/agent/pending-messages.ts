import { MessageDirection, MessageSender } from '@prisma/client';
import { isBotPhoto } from '../lead-capture/message-images';

/**
 * Reemplaza en el historial el texto de una pregunta que quedó a cargo de un asesor. El texto no se le envía al
 * modelo: aunque se le pida ignorarla, al leerla volvía a avisar por ella y callaba ante el mensaje nuevo.
 */
export const PENDING_ADVISOR_NOTE =
  '[Pendiente: hizo una pregunta que responde un asesor. No la menciones]';

interface Msg {
  id: string;
  direction: MessageDirection;
  senderType: MessageSender;
  sentAt: Date;
  createdAt?: Date;
  content?: string | null;
}

/** Último turno del asistente: hasta qué mensaje leyó y cuándo terminó de enviar su respuesta. */
export interface AgentTurn {
  readUpTo: Date;
  endedAt: Date;
}

/** Ids de los mensajes que un traspaso sin respuesta dejó a cargo de un asesor (eventos "traspaso"). */
export const silencedMessageIds = (
  events: { detail: unknown }[],
): Set<string> => {
  const ids = new Set<string>();
  for (const { detail } of events) {
    const d = detail as { sinRespuesta?: boolean; mensajes?: unknown } | null;
    if (!d?.sinRespuesta || !Array.isArray(d.mensajes)) continue;
    for (const id of d.mensajes) if (typeof id === 'string') ids.add(id);
  }
  return ids;
};

/**
 * Qué mensajes del cliente debe responder el asistente y cuáles esperan a un asesor.
 * - Por responder: los posteriores al último mensaje enviado, sin los que ya se dejaron pendientes. El asistente
 *   sigue activo después de avisar; si se le volvieran a presentar, callaría también ante las preguntas nuevas.
 *   Las fotos no cuentan como respuesta: tardan en salir y el cliente puede escribir mientras tanto.
 * - También los que entraron en el último turno, después de que el asistente leyera la conversación: su respuesta
 *   salió más tarde que ellos, pero no los contesta (salvo que después haya escrito un asesor).
 * - Esperan a un asesor: los pendientes, hasta que un asesor escriba después.
 * - Lo que escribió antes de `since` (cuando se cerró su lead anterior) ya no se responde: era de otra atención.
 * `history` va del más antiguo al más reciente.
 */
export const splitPending = <T extends Msg>(
  history: T[],
  silenced: Set<string>,
  since?: Date | null,
  turn?: AgentTurn | null,
): { pending: T[]; waitingAdvisor: Set<string> } => {
  const last = (test: (m: T) => boolean) => [...history].reverse().find(test);
  const lastOut = last(
    (m) => m.direction === MessageDirection.OUT && !isBotPhoto(m),
  );
  const lastAdvisor = last((m) => m.senderType === MessageSender.AGENT);
  const unread = (m: T) =>
    !!turn &&
    !!m.createdAt &&
    m.createdAt > turn.readUpTo &&
    m.createdAt <= turn.endedAt &&
    (!lastAdvisor || m.sentAt > lastAdvisor.sentAt);
  return {
    pending: history.filter(
      (m) =>
        m.direction === MessageDirection.IN &&
        !silenced.has(m.id) &&
        (!since || m.sentAt > since) &&
        (!lastOut || m.sentAt > lastOut.sentAt || unread(m)),
    ),
    waitingAdvisor: new Set(
      history
        .filter(
          (m) =>
            silenced.has(m.id) &&
            (!lastAdvisor || m.sentAt > lastAdvisor.sentAt),
        )
        .map((m) => m.id),
    ),
  };
};
