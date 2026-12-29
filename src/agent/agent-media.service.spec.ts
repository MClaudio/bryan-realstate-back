jest.mock('../files/files.service', () => ({ FilesService: class {} }));
jest.mock('../recommendations/recommendations-queue.service', () => ({
  RecommendationsQueueService: class {},
}));

import sharp from 'sharp';
import { AgentMediaService } from './agent-media.service';

const claims = {
  sub: 'conversation' as const,
  lid: 'lead-1',
  cid: 'conv-1',
  mids: ['m1'],
  iat: 0,
  exp: 0,
};
const nextTurn = { ...claims, mids: ['m2'] };

const makeWorld = (
  over: {
    property?: Record<string, unknown> | null;
    photos?: number;
    channel?: 'WHATSAPP_CLOUD' | 'WHATSAPP_ASESOR';
    raw?: Buffer | null;
  } = {},
) => {
  const store = new Map<string, string>();
  const redis = {
    get: jest.fn(async (k: string) => store.get(k) ?? null),
    set: jest.fn(async (k: string, v: string, ...opts: unknown[]) => {
      if (opts.includes('NX') && store.has(k)) return null;
      store.set(k, v);
      return 'OK';
    }),
    del: jest.fn(async (k: string) => store.delete(k)),
  };
  const property =
    over.property === null
      ? null
      : {
          id: 'p1',
          code: 'C-1',
          facebookUrl: null,
          tiktokUrl: null,
          files: Array.from({ length: over.photos ?? 3 }, (_, i) => ({
            fileId: `f${i}`,
          })),
          ...over.property,
        };
  const asesor = over.channel === 'WHATSAPP_ASESOR';
  const prisma = {
    property: { findFirst: jest.fn(async (_: unknown) => property) },
    file: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => ({
        id: where.id,
        path: `x/${where.id}`,
      })),
    },
    conversation: {
      findUnique: jest.fn(async () => ({
        channel: over.channel ?? 'WHATSAPP_CLOUD',
        externalThreadId: asesor ? 'asesor:+593987654321' : 'cw:9',
      })),
    },
  };
  const files = {
    getFileBuffer: jest.fn(async () =>
      over.raw === undefined
        ? await sharp({
            create: {
              width: 3200,
              height: 1600,
              channels: 3,
              background: 'red',
            },
          })
            .webp()
            .toBuffer()
        : over.raw,
    ),
  };
  const core = { addMessage: jest.fn(async () => ({ created: true })) };
  const evolution = {
    registerOutbound: jest.fn(async () => ({ registered: true })),
  };
  const tools = {
    handoff: jest.fn(async () => ({ ok: true, nota_interna: 'NOTA' })),
  };
  const service = new AgentMediaService(
    prisma as never,
    files as never,
    core as never,
    evolution as never,
    tools as never,
    redis as never,
  );
  return { service, store, prisma, files, core, evolution, tools };
};

describe('AgentMediaService.request: fotos', () => {
  it('deja preparadas las fotos de la ficha y dice cuántas son', async () => {
    const { service, prisma } = makeWorld({ photos: 3 });
    const res = await service.request(claims, { codigo: 'c-1', tipo: 'fotos' });
    expect(res).toMatchObject({ ok: true, cantidad: 3 });
    expect(prisma.property.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          isPublic: true,
          status: 'Nuevo',
          code: { equals: 'c-1', mode: 'insensitive' },
        }),
        select: expect.objectContaining({
          files: expect.objectContaining({
            where: { fileType: 'image' },
            orderBy: { sortOrder: 'asc' },
            take: 10,
          }),
        }),
      }),
    );
    expect(await service.pendingPhotos(claims)).toBe(3);
  });

  it('sin fotos cargadas: no promete nada y pide avisar al asesor', async () => {
    const { service } = makeWorld({ photos: 0 });
    const res = await service.request(claims, { codigo: 'C-1', tipo: 'fotos' });
    expect(res.ok).toBe(false);
    expect(res.nota).toContain('pasar_a_vendedor');
    expect(await service.pendingPhotos(claims)).toBe(0);
  });

  it('una que ya no está en venta no envía material', async () => {
    const { service } = makeWorld({ property: null });
    const res = await service.request(claims, { codigo: 'C-9', tipo: 'fotos' });
    expect(res.ok).toBe(false);
    expect(await service.pendingPhotos(claims)).toBe(0);
  });

  it('las de una sola propiedad por respuesta: la segunda se ofrece después', async () => {
    const { service, prisma } = makeWorld();
    await service.request(claims, { codigo: 'C-1', tipo: 'fotos' });
    prisma.property.findFirst.mockResolvedValueOnce({
      id: 'p2',
      code: 'C-2',
      facebookUrl: null,
      tiktokUrl: null,
      files: [{ fileId: 'z' }],
    });
    const res = await service.request(claims, { codigo: 'C-2', tipo: 'fotos' });
    expect(res.ok).toBe(false);
    expect(res.nota).toContain('una propiedad a la vez');
    expect(await service.pendingPhotos(claims)).toBe(3);
  });

  it('las que quedaron de otro turno no se envían en este', async () => {
    const { service } = makeWorld();
    await service.request(claims, { codigo: 'C-1', tipo: 'fotos' });
    expect(await service.pendingPhotos(nextTurn)).toBe(0);
    const res = await service.request(nextTurn, {
      codigo: 'C-1',
      tipo: 'fotos',
    });
    expect(res.ok).toBe(true);
    expect(await service.pendingPhotos(nextTurn)).toBe(3);
  });

  it('si la respuesta se bloquea, las fotos se descartan', async () => {
    const { service } = makeWorld();
    await service.request(claims, { codigo: 'C-1', tipo: 'fotos' });
    await service.discard(claims);
    expect(await service.pendingPhotos(claims)).toBe(0);
  });
});

describe('AgentMediaService.request: video', () => {
  const fb = 'https://www.facebook.com/reel/123';
  const tk = 'https://www.tiktok.com/@x/video/1';

  it.each([
    [{ facebookUrl: fb, tiktokUrl: tk }, fb],
    [{ facebookUrl: '  ', tiktokUrl: tk }, tk],
  ])(
    'devuelve un solo enlace: Facebook y, si no hay, TikTok',
    async (property, url) => {
      const { service } = makeWorld({ property });
      const res = await service.request(claims, {
        codigo: 'C-1',
        tipo: 'video',
      });
      expect(res).toMatchObject({ ok: true, enlace: url });
      expect(JSON.stringify(res).match(/https:/g)).toHaveLength(1);
    },
  );

  it('un enlace que no es de Facebook ni TikTok no se envía', async () => {
    const { service } = makeWorld({
      property: { facebookUrl: 'https://otro.com/x', tiktokUrl: 'no es url' },
    });
    const res = await service.request(claims, { codigo: 'C-1', tipo: 'video' });
    expect(res.ok).toBe(false);
    expect(res).not.toHaveProperty('enlace');
  });

  it('sin video ofrece las fotos', async () => {
    const res = await makeWorld().service.request(claims, {
      codigo: 'C-1',
      tipo: 'video',
    });
    expect(res.ok).toBe(false);
    expect(res.nota).toContain('fotos');
  });
});

describe('AgentMediaService.photo', () => {
  it('convierte WebP a JPEG, sin recortar y con 1600 px como máximo', async () => {
    const { service } = makeWorld();
    await service.request(claims, { codigo: 'C-1', tipo: 'fotos' });
    const photo = await service.photo(claims, 1);
    expect(photo).toMatchObject({
      ok: true,
      mimeType: 'image/jpeg',
      fileName: 'foto-2.jpg',
    });
    const meta = await sharp(Buffer.from(photo.base64!, 'base64')).metadata();
    expect(meta).toMatchObject({ format: 'jpeg', width: 1600, height: 800 });
  });

  it('una foto dañada o que no existe no rompe el envío', async () => {
    const broken = makeWorld({ raw: Buffer.from('no es imagen') });
    await broken.service.request(claims, { codigo: 'C-1', tipo: 'fotos' });
    expect(await broken.service.photo(claims, 0)).toEqual({ ok: false });
    expect(await broken.service.photo(claims, 9)).toEqual({ ok: false });
  });
});

describe('AgentMediaService.sent', () => {
  it('Chatwoot: registra la foto como mensaje del bot', async () => {
    const { service, core } = makeWorld();
    await service.request(claims, { codigo: 'C-1', tipo: 'fotos' });
    await service.sent(claims, { index: 0, messageId: '77' });
    expect(core.addMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: 'conv-1',
        externalId: 'cw:77',
        senderType: 'BOT',
        content: '[image]',
      }),
    );
  });

  it('Evolution: registra cada foto (su eco no pausa al bot) y refleja en Chatwoot una sola línea', async () => {
    const { service, evolution, core } = makeWorld({
      channel: 'WHATSAPP_ASESOR',
    });
    await service.request(claims, { codigo: 'C-1', tipo: 'fotos' });
    await service.sent(claims, { index: 0 });
    await service.sent(claims, { index: 1, messageId: 'B' });
    await service.sent(claims, { index: 2, messageId: 'C' });
    expect(core.addMessage).not.toHaveBeenCalled();
    expect(evolution.registerOutbound.mock.calls).toEqual([
      [
        expect.objectContaining({
          instance: 'asesor',
          phone: '+593987654321',
          messageId: 'B',
          text: '[image]',
          mediaType: 'image',
          senderType: 'BOT',
          mirrorText: expect.stringContaining('3 fotos'),
        }),
      ],
      [expect.objectContaining({ messageId: 'C', mirrorText: null })],
    ]);
  });

  it('si no salió ninguna, avisa al asesor; con una enviada, no', async () => {
    const none = makeWorld({ photos: 2 });
    await none.service.request(claims, { codigo: 'C-1', tipo: 'fotos' });
    expect(await none.service.sent(claims, { index: 0 })).toEqual({
      ok: true,
      nota_interna: null,
    });
    expect(await none.service.sent(claims, { index: 1 })).toEqual({
      ok: true,
      nota_interna: 'NOTA',
    });
    expect(none.tools.handoff).toHaveBeenCalledTimes(1);

    const some = makeWorld({ photos: 2 });
    await some.service.request(claims, { codigo: 'C-1', tipo: 'fotos' });
    await some.service.sent(claims, { index: 0, messageId: '1' });
    await some.service.sent(claims, { index: 1 });
    expect(some.tools.handoff).not.toHaveBeenCalled();
  });
});
