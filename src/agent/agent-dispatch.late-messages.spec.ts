jest.mock('../files/files.service', () => ({ FilesService: class {} }));
jest.mock('../recommendations/recommendations-queue.service', () => ({
  RecommendationsQueueService: class {},
}));

import { AgentDispatchService } from './agent-dispatch.service';

/**
 * Recorre dos turnos: el cliente escribe "Gracias" y, mientras el asistente redacta la despedida, hace otra
 * consulta. La despedida queda registrada con una hora posterior a la de la consulta.
 */
const make = () => {
  const store = new Map<string, string>();
  const messages: {
    id: string;
    content: string;
    direction: string;
    senderType: string;
    sentAt: Date;
    createdAt: Date;
  }[] = [];
  let clock = Date.now() - 60_000;
  const write = (id: string, senderType: 'CONTACT' | 'BOT') => {
    clock += 1000;
    messages.push({
      id,
      content: id,
      direction: senderType === 'CONTACT' ? 'IN' : 'OUT',
      senderType,
      sentAt: new Date(clock),
      createdAt: new Date(clock),
    });
  };
  const sent: { pendingMessages: { id: string }[]; history: { id: string }[] }[] = [];
  let whileReplying: () => { ok: boolean } = () => ({ ok: true });
  const n8n = {
    call: async (_path: string, payload: (typeof sent)[number]) => {
      sent.push(payload);
      return whileReplying();
    },
  };
  const conversation = {
    id: 'c1',
    channel: 'WHATSAPP_ASESOR',
    lineCode: null,
    chatwootConversationId: 17,
    lead: {
      id: 'l1',
      refCode: 'WA-1',
      propertyId: null,
      identity: { kind: 'PHONE', externalId: '+593900000000' },
      client: null,
      property: null,
    },
  };
  const service = new AgentDispatchService(
    { get: () => 'secreto-de-prueba' } as never,
    {
      conversation: {
        findUnique: async () => ({
          ...conversation,
          messages: [...messages].sort((a, b) => +b.sentAt - +a.sentAt),
        }),
      },
      leadEvent: { findMany: async () => [], findFirst: async () => null },
      leadCaptureSettings: { findFirst: async () => null },
      appointment: { findFirst: async () => null },
      message: {
        findFirst: async (q: { where: { createdAt: { gt: Date } } }) =>
          messages.find(
            (m) =>
              m.senderType === 'BOT' && m.createdAt > q.where.createdAt.gt,
          ) ?? null,
      },
    } as never,
    n8n as never,
    { shouldAgentReply: async () => ({ reply: true }) } as never,
    { byCode: async () => null } as never,
    {} as never,
    { describe: async () => undefined } as never,
    {
      get: async (k: string) => store.get(k) ?? null,
      set: async (k: string, v: string) => {
        store.set(k, v);
        return 'OK';
      },
      del: async (k: string) => store.delete(k),
    } as never,
  );
  const run = () =>
    (
      service as unknown as { process: (job: unknown) => Promise<void> }
    ).process({ id: 'j', data: { conversationId: 'c1' } });
  return {
    write,
    run,
    sent,
    during: (fn: typeof whileReplying) => (whileReplying = fn),
  };
};

const lastTurn = (t: ReturnType<typeof make>) =>
  t.sent[t.sent.length - 1].pendingMessages.map((m) => m.id);

describe('AgentDispatchService: el cliente escribe mientras el asistente redacta', () => {
  const chat = async (answer: { ok: boolean } = { ok: true }) => {
    const t = make();
    t.write('gracias', 'CONTACT');
    t.during(() => {
      t.write('quiero vender', 'CONTACT');
      t.write('despedida', 'BOT');
      return answer;
    });
    await t.run();
    return t;
  };

  it('responde la consulta en la siguiente pasada y luego no la repite', async () => {
    const t = await chat();
    expect(lastTurn(t)).toEqual(['gracias']);
    t.during(() => {
      t.write('respuesta', 'BOT');
      return { ok: true };
    });
    await t.run();
    expect(lastTurn(t)).toEqual(['quiero vender']);
    // El historial termina en lo que falta responder, no en la despedida.
    expect(t.sent[1].history.map((h) => h.id)).toEqual([
      'gracias',
      'despedida',
      'quiero vender',
    ]);
    await t.run();
    expect(t.sent).toHaveLength(2);
  });

  // Sin traspaso, el último nodo de BRE-31 no devuelve datos y n8n contesta 500 aunque el mensaje salió.
  it('n8n contesta con error pero la respuesta salió: el turno cuenta y no se reintenta', async () => {
    const t = await chat({ ok: false });
    t.during(() => {
      t.write('respuesta', 'BOT');
      return { ok: false };
    });
    await t.run();
    expect(lastTurn(t)).toEqual(['quiero vender']);
    await t.run();
    expect(t.sent).toHaveLength(2);
  });

  it('n8n contesta bien pero no se envió nada: lo que leyó sigue por responder', async () => {
    const t = make();
    t.write('hola', 'CONTACT');
    await t.run();
    t.write('busco un terreno', 'CONTACT');
    await t.run();
    expect(lastTurn(t)).toEqual(['hola', 'busco un terreno']);
  });

  it('si esa pasada falla, el reintento todavía la responde', async () => {
    const t = await chat();
    t.during(() => ({ ok: false }));
    await expect(t.run()).rejects.toThrow('BRE-31');
    t.during(() => ({ ok: true }));
    await t.run();
    expect(lastTurn(t)).toEqual(['quiero vender']);
  });
});
