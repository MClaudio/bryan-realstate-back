jest.mock('../files/files.service', () => ({ FilesService: class {} }));
jest.mock('../recommendations/recommendations-queue.service', () => ({
  RecommendationsQueueService: class {},
}));

import { AgentDispatchService } from './agent-dispatch.service';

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
    {} as never,
  );
  return { service, images };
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
