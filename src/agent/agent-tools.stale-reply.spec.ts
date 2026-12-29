import 'reflect-metadata';
import { AgentToolsController } from './agent-tools.controller';

jest.mock('uuid', () => ({ v4: () => 'id' }));

const T0 = new Date('2026-12-29T21:00:00Z');
const read = { id: 'm1', createdAt: T0 };

const make = (opts: { newer?: boolean; image?: boolean } = {}) => {
  const store = new Map<string, string>();
  const state = { newer: opts.newer ?? true };
  const audit = jest.fn(async () => ({
    status: 'OK',
    messages: ['hola'],
    violations: [],
    originalReply: 'hola',
    finalReply: 'hola',
  }));
  const controller = new AgentToolsController(
    { turnHasImages: async () => opts.image ?? false } as never,
    {} as never,
    {
      leadCaptureSettings: { findFirst: async () => null },
      aiReplyAudit: { create: async () => ({}) },
      message: {
        findFirst: async ({
          where,
        }: {
          where: { id: { in?: string[] }; createdAt?: { gt: Date } };
        }) => {
          if (where.id.in) return read;
          return state.newer && where.createdAt?.gt === T0 ? { id: 'm2' } : null;
        },
      },
    } as never,
    {} as never,
    {
      get: async (k: string) => store.get(k) ?? null,
      set: async (k: string, v: string, ...rest: unknown[]) => {
        if (rest.includes('NX') && store.has(k)) return null;
        store.set(k, v);
        return 'OK';
      },
      del: async (k: string) => store.delete(k),
    } as never,
    { audit } as never,
    { pendingPhotos: async () => 0, discard: async () => undefined } as never,
    {} as never,
  );
  const validate = (toolsUsed: string[] = [], reply = 'Hola, ¿qué busca?') =>
    controller.validate(
      { conversation: { lid: 'l1', cid: 'c1', mids: ['m1'] } } as never,
      { reply, toolsUsed } as never,
    );
  return { validate, audit, state };
};

describe('el cliente siguió escribiendo mientras el asistente preparaba la respuesta', () => {
  it.each([[[]], [['buscar_propiedades', 'detalle_propiedad']], [['info_empresa']]])(
    'solo consultó (%j): descarta la respuesta y la siguiente pasada contesta todo junto',
    async (tools) => {
      const t = make();
      await expect(t.validate(tools)).resolves.toMatchObject({
        messages: [],
        escalate: false,
        photos: 0,
      });
      expect(t.audit).not.toHaveBeenCalled();
    },
  );

  it.each([
    'agendar_visita',
    'guardar_datos_cliente',
    'pasar_a_vendedor',
    'avisar_asesor',
    'enviar_multimedia',
    'solicitar_llamada',
    'traspaso',
    'herramienta_nueva',
  ])('ya hizo algo (%s): la respuesta sale', async (tool) => {
    const t = make();
    const res = await t.validate(['info_empresa', tool]);
    expect(res.messages).toEqual(['hola']);
  });

  it('sin mensajes nuevos, sale', async () => {
    const res = await make({ newer: false }).validate();
    expect(res.messages).toEqual(['hola']);
  });

  it('con una imagen del cliente, sale: esa conversación pasa a un asesor', async () => {
    const res = await make({ image: true }).validate();
    expect(res.messages).toEqual(['hola']);
  });

  it('no descarta dos seguidas: quien no para de escribir también recibe respuesta', async () => {
    const t = make();
    expect((await t.validate()).messages).toEqual([]);
    expect((await t.validate()).messages).toEqual(['hola']);
    // Ya recibió una: vuelve a poder descartarse.
    expect((await t.validate()).messages).toEqual([]);
  });
});
