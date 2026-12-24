import { IncomingImagesService, MAX_IMAGE_BYTES } from './incoming-images.service';

const BASE = 'https://chat.example.com';

const make = (over: { base?: string | null; ai?: unknown; evo?: unknown } = {}) => {
  const prisma = {
    leadCaptureSettings: {
      findFirst: jest.fn(async () => ({
        chatwootBaseUrl: over.base === undefined ? BASE : over.base,
      })),
    },
    message: { update: jest.fn(async (_: unknown) => ({})) },
  };
  const ai = {
    isEnabled: () => true,
    describeImage: jest.fn(async (..._: unknown[]) =>
      over.ai === undefined
        ? { kind: 'captura', description: 'Captura de un terreno.' }
        : over.ai,
    ),
  };
  const evolution = {
    mediaBase64: jest.fn(async (..._: unknown[]) => over.evo ?? null),
  };
  const service = new IncomingImagesService(
    prisma as never,
    evolution as never,
    ai as never,
  );
  return { service, prisma, ai, evolution };
};

const cw = (id: string, url = `${BASE}/rails/a.png`, extra: object = {}) => ({
  id,
  externalId: `cw:${id}`,
  content: 'sigue disponible?',
  attachments: [{ type: 'image', url, transcription: null, ...extra }] as unknown,
});

describe('IncomingImagesService', () => {
  const fetchMock = jest.fn();
  const realFetch = global.fetch;
  const image = (bytes = 3, type = 'image/png') =>
    new Response(new Uint8Array(bytes), { headers: { 'content-type': type } });

  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => image());
    global.fetch = fetchMock as never;
  });
  afterAll(() => {
    global.fetch = realFetch;
  });

  it('Chatwoot: descarga, describe y guarda la descripción en el mensaje', async () => {
    const { service, prisma, ai } = make();
    const m = cw('1');
    await service.describe([m]);
    expect(ai.describeImage).toHaveBeenCalledWith(
      expect.objectContaining({ mime: 'image/png' }),
      'sigue disponible?',
    );
    const saved = {
      type: 'image',
      kind: 'captura',
      description: 'Captura de un terreno.',
    };
    expect(m.attachments).toEqual([expect.objectContaining(saved)]);
    expect(prisma.message.update).toHaveBeenCalledWith({
      where: { id: '1' },
      data: { attachments: [expect.objectContaining(saved)] },
    });
  });

  it('nunca descarga de un servidor que no sea el Chatwoot configurado', async () => {
    for (const url of [
      'http://169.254.169.254/latest/meta-data',
      'https://chat.example.com.evil.com/a.png',
      'file:///app/.env',
      'no-es-url',
    ]) {
      const { service, ai } = make();
      await service.describe([cw('1', url)]);
      expect(ai.describeImage).not.toHaveBeenCalled();
    }
    const { service } = make({ base: null });
    await service.describe([cw('1')]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('no envía a la IA archivos que no son imagen ni demasiado grandes', async () => {
    for (const res of [
      () => image(3, 'text/html'),
      () => image(3, 'image/heic'),
      () => image(MAX_IMAGE_BYTES + 1),
      () => new Response(null, { status: 404 }),
    ]) {
      fetchMock.mockImplementation(async () => res());
      const { service, ai, prisma } = make();
      await service.describe([cw('1')]);
      expect(ai.describeImage).not.toHaveBeenCalled();
      expect(prisma.message.update).not.toHaveBeenCalled();
    }
  });

  it('un fallo de red o de la IA no detiene el turno', async () => {
    fetchMock.mockRejectedValue(new Error('timeout'));
    await expect(make().service.describe([cw('1')])).resolves.toBeUndefined();
    fetchMock.mockImplementation(async () => image());
    const { service, prisma } = make({ ai: null });
    await service.describe([cw('1')]);
    expect(prisma.message.update).not.toHaveBeenCalled();
  });

  it('línea del asesor: pide la imagen a Evolution con la instancia y el id del mensaje', async () => {
    const { service, evolution, ai } = make({
      evo: { bytes: Buffer.from('a'), mime: 'image/jpeg' },
    });
    await service.describe([
      {
        id: 'm',
        externalId: 'evo:asesor:ABC123',
        content: '[image]',
        attachments: [{ type: 'image', transcription: null }],
      },
    ]);
    expect(evolution.mediaBase64).toHaveBeenCalledWith('asesor', 'ABC123');
    // "[image]" es una etiqueta nuestra, no algo que escribió el cliente.
    expect(ai.describeImage).toHaveBeenCalledWith(expect.anything(), null);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('no repite las ya descritas y describe como máximo 3 por turno', async () => {
    const { service, ai } = make();
    await service.describe([cw('0', undefined, { description: 'ya' })]);
    expect(ai.describeImage).not.toHaveBeenCalled();
    await service.describe(['1', '2', '3', '4', '5'].map((id) => cw(id)));
    expect(ai.describeImage).toHaveBeenCalledTimes(3);
  });
});
