import { AgentToolsController } from './agent-tools.controller';

jest.mock('uuid', () => ({ v4: () => 'id' }));

const claims = { lid: 'lead-1', cid: 'conv-1' };
const req = { conversation: claims } as never;

const make = (status: 'OK' | 'BLOCKED', photos = 4) => {
  const store = new Map<string, string>();
  const redis = {
    get: jest.fn(async (k: string) => store.get(k) ?? null),
    set: jest.fn(async (k: string, v: string) => store.set(k, v)),
    del: jest.fn(async (k: string) => store.delete(k)),
    incr: jest.fn(async () => 1),
    expire: jest.fn(async () => 1),
  };
  const media = {
    pendingPhotos: jest.fn(async () => photos),
    discard: jest.fn(async () => undefined),
  };
  const controller = new AgentToolsController(
    {
      handoff: jest.fn(async () => ({ sinRespuesta: true })),
      turnHasImages: jest.fn(async () => false),
    } as never,
    {} as never,
    {
      leadCaptureSettings: { findFirst: jest.fn(async () => null) },
      aiReplyAudit: { create: jest.fn(async () => ({})) },
    } as never,
    {} as never,
    redis as never,
    {
      audit: jest.fn(async () => ({
        status,
        messages: status === 'OK' ? ['Aquí le envío las fotos.'] : [],
        violations: [],
        originalReply: 'x',
        finalReply: 'x',
      })),
    } as never,
    media as never,
    {} as never,
  );
  return { controller, media };
};

describe('reply/validate: fotos que acompañan la respuesta', () => {
  it('aprobada: BRE-31 recibe cuántas fotos enviar', async () => {
    const { controller, media } = make('OK');
    expect(
      await controller.validate(req, { reply: 'x' } as never),
    ).toMatchObject({ photos: 4 });
    expect(media.discard).not.toHaveBeenCalled();
  });

  it('bloqueada: no se envían', async () => {
    const { controller, media } = make('BLOCKED');
    expect(
      await controller.validate(req, { reply: 'x' } as never),
    ).toMatchObject({ photos: 0 });
    expect(media.discard).toHaveBeenCalledWith(claims);
  });

  it('traspaso sin respuesta: tampoco', async () => {
    const { controller, media } = make('OK');
    await controller.handoff(req, {
      motivo: 'oferta',
      sinRespuesta: true,
    } as never);
    expect(
      await controller.validate(req, { reply: 'x' } as never),
    ).toMatchObject({
      messages: [],
      photos: 0,
    });
    expect(media.discard).toHaveBeenCalled();
  });

  it('el agente pidió las fotos pero no escribió nada: van con una frase breve', async () => {
    const { controller } = make('OK');
    const res = await controller.validate(req, { reply: ' ' } as never);
    expect(res).toMatchObject({ photos: 4, escalate: false });
    expect(res.messages).toHaveLength(1);
  });
});
