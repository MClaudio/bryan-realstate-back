import { createHmac } from 'crypto';
import * as jwt from 'jsonwebtoken';

/**
 * Token de conversación: lo emite el backend en cada llamada a BRE-31 y lo exigen todas las
 * herramientas del agente (/api/internal/agent/*). Fija a QUÉ lead y conversación puede afectar
 * una herramienta: el LLM nunca elige lead_id ni conversation_id (anti inyección de prompt).
 */
export interface ConversationClaims {
  sub: 'conversation';
  lid: string; // lead id
  cid: string; // conversation id
  /** Mensajes del cliente que se atienden en este turno. Un traspaso sin respuesta los deja pendientes. */
  mids?: string[];
  iat: number;
  exp: number;
}

export const CONVERSATION_TOKEN_TTL_SECONDS = 10 * 60;

/** Secreto derivado (no reutiliza tal cual ninguno de los secretos de transporte). */
export const conversationSecret = (baseSecret: string): string =>
  createHmac('sha256', baseSecret).update('bre:conversation-token:v1').digest('hex');

export const signConversationToken = (
  baseSecret: string,
  leadId: string,
  conversationId: string,
  messageIds: string[] = [],
): string =>
  jwt.sign(
    {
      sub: 'conversation',
      lid: leadId,
      cid: conversationId,
      ...(messageIds.length ? { mids: messageIds } : {}),
    },
    conversationSecret(baseSecret),
    { algorithm: 'HS256', expiresIn: CONVERSATION_TOKEN_TTL_SECONDS },
  );

export const verifyConversationToken = (
  baseSecret: string,
  token: string,
): ConversationClaims => {
  const claims = jwt.verify(token, conversationSecret(baseSecret), {
    algorithms: ['HS256'],
  }) as ConversationClaims;
  if (claims.sub !== 'conversation' || !claims.lid || !claims.cid) {
    throw new Error('Token de conversación inválido');
  }
  return claims;
};
