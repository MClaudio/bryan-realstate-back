import { HandoffNoteAiService } from './handoff-note-ai.service';
import type { AiConfig } from './ai.config';

const make = (
  answer: unknown,
  over: Partial<AiConfig['handoffNote']> = {},
) => {
  const service = new HandoffNoteAiService({
    apiKey: 'k',
    handoffNote: {
      enabled: true,
      model: 'gpt-6-luna',
      visionModel: 'gpt-6-luna',
      timeoutMs: 8000,
      ...over,
    },
  } as never);
  const create = jest.fn(async (..._args: unknown[]) => {
    if (answer instanceof Error) throw answer;
    return { choices: [{ message: { content: JSON.stringify(answer) } }] };
  });
  service.setClient({ chat: { completions: { create } } } as never);
  return { service, create };
};

describe('HandoffNoteAiService', () => {
  it('describe la imagen: la envía como data URL junto al texto del cliente', async () => {
    const { service, create } = make({
      tipo: 'captura',
      descripcion: 'Captura de una publicación de un terreno.',
    });
    const res = await service.describeImage(
      { bytes: Buffer.from('abc'), mime: 'image/png' },
      'sigue disponible?',
    );
    expect(res).toEqual({
      kind: 'captura',
      description: 'Captura de una publicación de un terreno.',
    });
    const body = JSON.stringify(create.mock.calls[0]);
    expect(body).toContain('data:image/png;base64,YWJj');
    expect(body).toContain('sigue disponible?');
  });

  it('sin descripción, con error o desactivado: null (el traspaso sigue sin ella)', async () => {
    const image = { bytes: Buffer.from('a'), mime: 'image/png' };
    expect(
      await make({ tipo: 'foto', descripcion: ' ' }).service.describeImage(image),
    ).toBeNull();
    expect(
      await make(new Error('timeout')).service.describeImage(image),
    ).toBeNull();
    const off = make({ tipo: 'foto', descripcion: 'x' }, { enabled: false });
    expect(await off.service.describeImage(image)).toBeNull();
    expect(off.create).not.toHaveBeenCalled();
  });

  it('un sticker no necesita descripción', async () => {
    const { service } = make({ tipo: 'sticker', descripcion: '' });
    expect(
      await service.describeImage({ bytes: Buffer.from('a'), mime: 'image/webp' }),
    ).toEqual({ kind: 'sticker', description: '' });
  });

  it('resume la conversación; si falla, null', async () => {
    const chat = [{ de: 'cliente' as const, texto: 'cuánto cuesta?' }];
    expect(
      await make({ resumen: 'Quiere el precio.' }).service.summarize(chat, 'x'),
    ).toBe('Quiere el precio.');
    expect(await make(new Error('x')).service.summarize(chat, 'x')).toBeNull();
    const empty = make({ resumen: 'x' });
    expect(await empty.service.summarize([], 'x')).toBeNull();
    expect(empty.create).not.toHaveBeenCalled();
  });
});
