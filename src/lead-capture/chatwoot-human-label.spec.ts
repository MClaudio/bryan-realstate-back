import { ChatwootProcessor } from './chatwoot.processor';

/**
 * Etiqueta "humano" de Chatwoot: pausa al asistente cuando APARECE, no mientras siga puesta.
 * Antes, en WhatsApp de ventas, cada "conversación actualizada" con la etiqueta volvía a pausarlo.
 */
const build = (
  opts: {
    mirror?: boolean;
    conversation?: Record<string, unknown>;
    /** El lead anterior del chat ya se cerró. */
    closed?: boolean;
  } = {},
) => {
  const conversation = {
    id: 'conv-1',
    leadId: 'lead-1',
    botPaused: false,
    humanLabel: false,
    status: 'OPEN',
    assigneeName: null,
    lead: { identity: { kind: 'PHONE', externalId: '+593900000000' } },
    ...opts.conversation,
  };
  const lead = { id: 'lead-1', propertyId: 'p-1', firstResponseAt: null };
  const prisma = {
    message: {
      update: jest.fn(),
      count: jest.fn(async () => (opts.closed ? 3 : 0)),
    },
    lead: { update: jest.fn(async () => lead) },
    conversation: {
      findUnique: jest.fn(async () => conversation),
      update: jest.fn(async ({ data }: { data: object }) => ({
        ...conversation,
        ...data,
      })),
    },
    contactIdentity: { update: jest.fn() },
  };
  const core = {
    upsertIdentity: jest.fn(async () => ({ id: 'i-1', chatwootContactId: 7 })),
    upsertConversation: jest.fn(async () => conversation),
    addMessage: jest.fn(async () => ({
      created: true,
      message: { id: 'msg-1' },
    })),
    linkByRefCode: jest.fn(async () => null),
    ensureLead: jest.fn(async () => ({ lead, created: false })),
    farewellLead: jest.fn(async () =>
      opts.closed ? { ...lead, id: 'viejo' } : null,
    ),
    endsPauseOfClosedLead: jest.fn(async () => !!opts.closed),
    addEvent: jest.fn(async () => ({})),
    pauseConversation: jest.fn(async () => true),
  };
  const line = opts.mirror
    ? { code: 'ASESOR', provider: 'EVOLUTION', evolutionInstance: 'asesor' }
    : null;
  const clientFlow = {
    onIncoming: jest.fn(async (_: { conversation: object }) => undefined),
  };
  const n8n = { call: jest.fn(async () => ({ ok: true })) };
  const processor = new ChatwootProcessor(
    prisma as never,
    { register: jest.fn() } as never,
    { byChatwootInbox: jest.fn(async () => line) } as never,
    {} as never,
    core as never,
    { matchWhatsApp: jest.fn(async () => ({ propertyId: null })) } as never,
    clientFlow as never,
    n8n as never,
    {} as never,
    {} as never,
    {
      identify: jest.fn(async () => null),
      fromRecentComment: jest.fn(async () => null),
    } as never,
  );
  const send = (labels: string[], message?: object) =>
    processor.handle({
      payload: {
        event: message ? 'message_created' : 'conversation_updated',
        conversation: {
          id: 14,
          inboxId: 1,
          status: 'open',
          labels,
          channelType: opts.mirror ? 'Channel::Api' : 'Channel::FacebookPage',
        },
        contact: { id: 7, sourceId: '555', name: 'Cliente' },
        ...(message
          ? { message: { id: 10, content: 'Hola', createdAt: 1, ...message } }
          : {}),
      },
    } as never);
  return { send, prisma, core, clientFlow, n8n };
};

describe('Etiqueta "humano" en WhatsApp de ventas (bandeja espejo)', () => {
  it('reactivado con la etiqueta todavía puesta: una actualización NO lo vuelve a pausar', async () => {
    const t = build({ mirror: true, conversation: { humanLabel: true } });
    await t.send(['humano']);
    expect(t.core.pauseConversation).not.toHaveBeenCalled();
    expect(t.prisma.conversation.update).not.toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ botPaused: true }),
      }),
    );
  });

  it('la etiqueta aparece: pausa con su motivo y recuerda que ya la vio', async () => {
    const t = build({ mirror: true });
    await t.send(['humano']);
    expect(t.core.pauseConversation).toHaveBeenCalledWith(
      'conv-1',
      'lead-1',
      'etiqueta_humano',
    );
    expect(t.prisma.conversation.update).toHaveBeenCalledWith({
      where: { id: 'conv-1' },
      data: { humanLabel: true },
    });
  });

  it('la etiqueta se quita: lo recuerda, para pausar si la vuelven a poner', async () => {
    const t = build({ mirror: true, conversation: { humanLabel: true } });
    await t.send([]);
    expect(t.prisma.conversation.update).toHaveBeenCalledWith({
      where: { id: 'conv-1' },
      data: { humanLabel: false },
    });
    expect(t.core.pauseConversation).not.toHaveBeenCalled();
  });

  it('el espejo de una respuesta del asistente no lo pausa', async () => {
    const t = build({ mirror: true, conversation: { humanLabel: true } });
    await t.send(['humano'], {
      messageType: 'outgoing',
      senderType: 'user',
      externalId: 'evo:asesor:ABC',
    });
    expect(t.core.pauseConversation).not.toHaveBeenCalled();
    expect(t.n8n.call).not.toHaveBeenCalled();
  });

  it('un asesor responde desde Chatwoot: se envía por WhatsApp y pausa', async () => {
    const t = build({ mirror: true });
    await t.send([], { messageType: 'outgoing', senderType: 'user' });
    expect(t.n8n.call).toHaveBeenCalled();
    expect(t.core.pauseConversation).toHaveBeenCalledWith(
      'conv-1',
      'lead-1',
      'asesor_chatwoot',
    );
  });
});

describe('Etiqueta "humano" en las demás bandejas', () => {
  const incoming = { messageType: 'incoming' };

  it('la etiqueta aparece: pausa con su motivo y el asistente ya no responde', async () => {
    const t = build();
    await t.send(['humano'], incoming);
    expect(t.core.pauseConversation).toHaveBeenCalledWith(
      'conv-1',
      'lead-1',
      'etiqueta_humano',
    );
    expect(t.clientFlow.onIncoming.mock.calls[0][0].conversation).toMatchObject(
      { botPaused: true },
    );
  });

  it('lead nuevo sobre una conversación que ya tenía la etiqueta: no se pausa', async () => {
    const t = build({ conversation: { leadId: null } });
    await t.send(['humano'], incoming);
    expect(t.core.pauseConversation).not.toHaveBeenCalled();
    expect(t.clientFlow.onIncoming.mock.calls[0][0].conversation).toMatchObject(
      { botPaused: false },
    );
  });

  it('un cambio de la conversación con la etiqueta nueva también pausa con motivo', async () => {
    const t = build();
    await t.send(['humano']);
    expect(t.core.pauseConversation).toHaveBeenCalledWith(
      'conv-1',
      'lead-1',
      'etiqueta_humano',
    );
  });
});

describe('El lead anterior del chat ya se cerró (ganado o perdido)', () => {
  const conversation = { leadId: 'viejo', botPaused: true };

  it('el cliente vuelve a escribir: chat en el lead nuevo y asistente activo, aunque un asesor lo hubiera atendido', async () => {
    const t = build({ closed: true, conversation });
    await t.send([], { messageType: 'incoming' });
    expect(t.clientFlow.onIncoming.mock.calls[0][0].conversation).toMatchObject(
      { leadId: 'lead-1', botPaused: false },
    );
  });

  it('la despedida del asesor se queda en el lead cerrado y no abre otro', async () => {
    const t = build({ closed: true, conversation });
    await t.send([], { messageType: 'outgoing', senderType: 'user' });
    expect(t.core.ensureLead).not.toHaveBeenCalled();
    expect(t.prisma.lead.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'viejo' } }),
    );
  });
});
