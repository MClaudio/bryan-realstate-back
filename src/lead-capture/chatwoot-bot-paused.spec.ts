import { chatwootBotPaused } from './chatwoot.processor';

describe('chatwootBotPaused (bandejas de Meta en Chatwoot)', () => {
  const base = { labelPresent: false, labelSeen: false, status: 'open', current: false, humanReplied: false };

  it('conversación nueva abierta (bandeja sin bot o reabierta por el cliente): el bot responde', () => {
    expect(chatwootBotPaused({ ...base })).toBe(false);
  });

  it('pausada por la regla anterior ("open" pausaba) pero sin asesor ni etiqueta: se reactiva sola', () => {
    expect(chatwootBotPaused({ ...base, current: true })).toBe(false);
  });

  it('un asesor respondió en la conversación: sigue pausado mientras esté abierta', () => {
    expect(chatwootBotPaused({ ...base, current: true, humanReplied: true })).toBe(true);
  });

  it('la etiqueta "humano" aparece: pausa en cualquier estado', () => {
    for (const status of ['open', 'pending', 'resolved', 'snoozed']) {
      expect(chatwootBotPaused({ ...base, labelPresent: true, labelSeen: false, status })).toBe(true);
    }
  });

  it('pausado por la etiqueta y el cliente vuelve a escribir: sigue pausado', () => {
    expect(chatwootBotPaused({ ...base, labelPresent: true, labelSeen: true, current: true })).toBe(true);
  });

  it('reactivado desde la plataforma con la etiqueta todavía puesta: NO se vuelve a pausar', () => {
    expect(chatwootBotPaused({ ...base, labelPresent: true, labelSeen: true, current: false })).toBe(false);
  });

  it('la etiqueta se quita y se vuelve a poner: pausa otra vez', () => {
    // al quitarla, labelSeen pasa a false; al ponerla de nuevo, "aparece"
    expect(chatwootBotPaused({ ...base, labelPresent: true, labelSeen: false, current: false })).toBe(true);
  });

  it('devuelta a "pending" o resuelta: el bot retoma aunque un asesor haya respondido', () => {
    expect(chatwootBotPaused({ ...base, status: 'pending', current: true, humanReplied: true })).toBe(false);
    expect(chatwootBotPaused({ ...base, status: 'resolved', current: true, humanReplied: true })).toBe(false);
    expect(chatwootBotPaused({ ...base, status: 'pending', labelPresent: true, labelSeen: true, current: true })).toBe(false);
  });
});
