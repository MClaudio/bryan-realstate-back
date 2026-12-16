"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isFallbackMessage = exports.FALLBACK_HISTORY_NOTE = exports.fallbackText = exports.DEFAULT_FALLBACK = void 0;
exports.DEFAULT_FALLBACK = 'Déjame confirmarlo con un asesor para no darte un dato incorrecto 🙌 En un momento te escribe.';
const fallbackText = (guideMessages) => {
    const guide = (guideMessages ?? {});
    return typeof guide.no_data === 'string' && guide.no_data.trim()
        ? guide.no_data
        : exports.DEFAULT_FALLBACK;
};
exports.fallbackText = fallbackText;
exports.FALLBACK_HISTORY_NOTE = '[respaldo automático: tu respuesta anterior no se pudo enviar y salió este mensaje. NO hubo traspaso: sigue atendiendo tú con normalidad]';
const normalize = (s) => s.replace(/\s+/g, ' ').trim();
const isFallbackMessage = (text, guideMessages) => {
    const t = normalize(String(text ?? ''));
    return (!!t &&
        (t === normalize((0, exports.fallbackText)(guideMessages)) ||
            t === normalize(exports.DEFAULT_FALLBACK)));
};
exports.isFallbackMessage = isFallbackMessage;
//# sourceMappingURL=fallback-message.js.map