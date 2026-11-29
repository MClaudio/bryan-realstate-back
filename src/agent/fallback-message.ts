/** Mensaje seguro que se envía cuando el validador bloquea la respuesta del agente. */
export const DEFAULT_FALLBACK =
  'Déjame confirmarlo con un asesor para no darte un dato incorrecto 🙌 En un momento te escribe.';

/** El texto de respaldo vigente: el configurado en "Mensajes guía" (no_data) o el de siempre. */
export const fallbackText = (guideMessages: unknown): string => {
  const guide = (guideMessages ?? {}) as Record<string, unknown>;
  return typeof guide.no_data === 'string' && guide.no_data.trim()
    ? guide.no_data
    : DEFAULT_FALLBACK;
};

/**
 * Nota para el agente en el historial. Sin ella, al ver "te paso con un asesor" el modelo cree que la conversación
 * ya se traspasó y la sigue traspasando (29/11/2026: el cliente eligió la hora y el agente pasó a un asesor sin
 * agendar). Si de verdad se hubiera traspasado, el bot estaría pausado y este turno no existiría.
 */
export const FALLBACK_HISTORY_NOTE =
  '[respaldo automático: tu respuesta anterior no se pudo enviar y salió este mensaje. NO hubo traspaso: sigue atendiendo tú con normalidad]';

const normalize = (s: string) => s.replace(/\s+/g, ' ').trim();

/** ¿Este mensaje del bot es el de respaldo (el actual o el de siempre)? */
export const isFallbackMessage = (
  text: string | null | undefined,
  guideMessages: unknown,
): boolean => {
  const t = normalize(String(text ?? ''));
  return (
    !!t &&
    (t === normalize(fallbackText(guideMessages)) ||
      t === normalize(DEFAULT_FALLBACK))
  );
};
