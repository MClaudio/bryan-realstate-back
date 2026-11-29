import { chatwootBotPaused } from './chatwoot.processor';

describe('chatwootBotPaused (bandejas de Meta en Chatwoot)', () => {
  const base = { labels: [] as string[], status: 'open', current: false, humanReplied: false };

  it('conversación nueva abierta (bandeja sin bot o reabierta por el cliente): el bot responde', () => {
    expect(chatwootBotPaused({ ...base })).toBe(false);
  });

  it('pausada por la regla anterior ("open" pausaba) pero sin asesor que haya respondido: se reactiva sola', () => {
    expect(chatwootBotPaused({ ...base, current: true, humanReplied: false })).toBe(false);
  });

  it('un asesor respondió en la conversación: sigue pausado mientras esté abierta', () => {
    expect(chatwootBotPaused({ ...base, current: true, humanReplied: true })).toBe(true);
  });

  it('etiqueta "humano": pausado en cualquier estado', () => {
    for (const status of ['open', 'pending', 'resolved', 'snoozed']) {
      expect(chatwootBotPaused({ ...base, labels: ['humano'], status })).toBe(true);
    }
  });

  it('devuelta a "pending" o resuelta: el bot retoma aunque un asesor haya respondido', () => {
    expect(chatwootBotPaused({ ...base, status: 'pending', current: true, humanReplied: true })).toBe(false);
    expect(chatwootBotPaused({ ...base, status: 'resolved', current: true, humanReplied: true })).toBe(false);
  });
});
