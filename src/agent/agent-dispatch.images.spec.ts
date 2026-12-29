jest.mock('../files/files.service', () => ({ FilesService: class {} }));
jest.mock('../recommendations/recommendations-queue.service', () => ({
  RecommendationsQueueService: class {},
}));

import { AgentDispatchService } from './agent-dispatch.service';
import { MAX_PHOTOS } from './agent-media.service';

const make = (attachments: unknown, reply = true) => {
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
    messages: [
      {
        id: 'm1',
        externalId: 'cw:1',
        content: '[image]',
        attachments,
        direction: 'IN',
        senderType: 'CONTACT',
        sentAt: new Date(),
      },
    ],
  };
  const prisma = {
    conversation: { findUnique: async () => conversation },
    leadEvent: { findMany: async () => [], findFirst: async () => null },
    leadCaptureSettings: { findFirst: async () => null },
    appointment: { findFirst: async () => null },
  };
  const images = {
    describe: jest.fn(async (messages: { attachments: unknown }[]) => {
      for (const m of messages)
        m.attachments = (m.attachments as object[]).map((a) => ({
          description: 'Captura de un terreno.',
          ...a,
        }));
    }),
  };
  const service = new AgentDispatchService(
    { get: () => 'secreto-de-prueba' } as never,
    prisma as never,
    {} as never,
    { shouldAgentReply: async () => ({ reply }) } as never,
    { byCode: async () => null } as never,
    {} as never,
    images as never,
    { get: async () => null } as never,
  );
  return { service, images, conversation };
};

describe('AgentDispatchService: imágenes del cliente', () => {
  it('el agente recibe qué se ve en la imagen y BRE-31 sabe que debe pasar la conversación', async () => {
    const { service } = make([{ type: 'image' }]);
    const payload = await service.buildPayload('c1');
    expect(payload).toMatchObject({
      hasImages: true,
      pendingMessages: [{ text: '[Envió una imagen: Captura de un terreno.]' }],
      history: [{ text: '[Envió una imagen: Captura de un terreno.]' }],
    });
  });

  it('un sticker no pasa la conversación', async () => {
    const { service } = make([{ type: 'image', kind: 'sticker' }]);
    expect(await service.buildPayload('c1')).toMatchObject({
      hasImages: false,
      pendingMessages: [{ text: '[Envió un sticker]' }],
    });
  });

  it('con el asistente pausado no se gasta IA en la imagen', async () => {
    const { service, images } = make([{ type: 'image' }], false);
    expect(await service.buildPayload('c1')).toBeNull();
    expect(images.describe).not.toHaveBeenCalled();
  });
});

describe('AgentDispatchService: fotos que envió el asistente', () => {
  it('ocupan una línea del historial y no son su último mensaje', async () => {
    const { service, conversation } = make([]);
    const at = Date.now();
    const msg = (i: number, senderType: string, content: string) => ({
      id: `x${i}`,
      externalId: `cw:x${i}`,
      content,
      attachments: [],
      direction: senderType === 'CONTACT' ? 'IN' : 'OUT',
      senderType,
      sentAt: new Date(at + i * 1000),
    });
    // La base entrega primero los más recientes.
    conversation.messages = [
      msg(0, 'CONTACT', 'me envía fotos?'),
      msg(1, 'BOT', 'Aquí le envío las fotos.'),
      ...Array.from({ length: 10 }, (_, i) => msg(i + 2, 'BOT', '[image]')),
      msg(12, 'CONTACT', 'está linda'),
    ].reverse() as never;
    const payload = (await service.buildPayload('c1')) as {
      history: { text: string }[];
      lastBotMessage: string;
    };
    expect(payload.history.map((h) => h.text)).toEqual([
      'me envía fotos?',
      'Aquí le envío las fotos.',
      '[Le enviaste 10 fotos de la propiedad]',
      'está linda',
    ]);
    expect(payload.lastBotMessage).toBe('Aquí le envío las fotos.');
  });
});

describe('AgentDispatchService: tiempo de espera', () => {
  it('alcanza para enviar todas las fotos y el bloqueo dura más que la espera', async () => {
    const { conversation } = make([]);
    const redis = {
      set: jest.fn(async () => 'OK'),
      del: jest.fn(async () => 1),
    };
    const n8n = { call: jest.fn(async () => ({ ok: true })) };
    const service = new AgentDispatchService(
      {} as never,
      {} as never,
      n8n as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      redis as never,
    );
    jest.spyOn(service, 'buildPayload').mockResolvedValue({});
    await (
      service as unknown as { process(job: unknown): Promise<void> }
    ).process({ id: 'j1', data: { conversationId: conversation.id } });
    const waitMs = (n8n.call.mock.calls[0] as unknown[])[2] as number;
    const lockSeconds = (redis.set.mock.calls[0] as unknown[])[3] as number;
    // 60 s para pensar y responder, y hasta 15 s por foto.
    expect(waitMs).toBeGreaterThanOrEqual((60 + MAX_PHOTOS * 15) * 1000);
    expect(lockSeconds * 1000).toBeGreaterThan(waitMs);
  });
});

describe('AgentDispatchService: dónde vive el cliente', () => {
  it('se deduce del país de su número; otros países no se suponen', async () => {
    for (const [phone, country] of [
      ['+593987654321', 'Ecuador'],
      ['+13476543210', 'Estados Unidos'],
      ['+14165550123', null],
      ['+34612345678', null],
    ]) {
      const { service, conversation } = make([]);
      conversation.lead.identity.externalId = phone as string;
      expect(await service.buildPayload('c1')).toMatchObject({
        lead: { phoneCountry: country },
      });
    }
  });

  it('por Messenger sin número no se sabe', async () => {
    const { service, conversation } = make([]);
    conversation.lead.identity = { kind: 'MESSENGER', externalId: '123' };
    expect(await service.buildPayload('c1')).toMatchObject({
      lead: { phoneCountry: null },
    });
  });
});
