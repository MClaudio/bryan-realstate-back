export declare const DEFAULT_FALLBACK = "D\u00E9jame confirmarlo con un asesor para no darte un dato incorrecto \uD83D\uDE4C En un momento te escribe.";
export declare const fallbackText: (guideMessages: unknown) => string;
export declare const FALLBACK_HISTORY_NOTE = "[respaldo autom\u00E1tico: tu respuesta anterior no se pudo enviar y sali\u00F3 este mensaje. NO hubo traspaso: sigue atendiendo t\u00FA con normalidad]";
export declare const isFallbackMessage: (text: string | null | undefined, guideMessages: unknown) => boolean;
