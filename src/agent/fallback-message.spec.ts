import {
  DEFAULT_FALLBACK,
  fallbackText,
  isFallbackMessage,
} from './fallback-message';

describe('mensaje de respaldo', () => {
  it('usa el de "Mensajes guía" si está configurado; si no, el de siempre', () => {
    expect(fallbackText(null)).toBe(DEFAULT_FALLBACK);
    expect(fallbackText({ no_data: '  ' })).toBe(DEFAULT_FALLBACK);
    expect(fallbackText({ no_data: 'Lo confirmo con el equipo.' })).toBe(
      'Lo confirmo con el equipo.',
    );
  });

  it('reconoce el respaldo en el historial (el configurado y el de siempre), aunque cambien los espacios', () => {
    const guide = { no_data: 'Lo confirmo con el equipo.' };
    expect(isFallbackMessage(DEFAULT_FALLBACK, null)).toBe(true);
    expect(
      isFallbackMessage(` ${DEFAULT_FALLBACK.replace(' ', '  ')} `, null),
    ).toBe(true);
    expect(isFallbackMessage('Lo confirmo con el equipo.', guide)).toBe(true);
    expect(isFallbackMessage(DEFAULT_FALLBACK, guide)).toBe(true); // mensajes viejos, enviados antes del cambio
  });

  it('un traspaso escrito por el agente no es el respaldo', () => {
    expect(
      isFallbackMessage('Te paso con un asesor, en breve te escribe.', null),
    ).toBe(false);
    expect(isFallbackMessage('', null)).toBe(false);
    expect(isFallbackMessage(null, null)).toBe(false);
  });
});
