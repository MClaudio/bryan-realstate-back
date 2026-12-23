import { ChatwootProcessor } from './chatwoot.processor';
import { whatsappLink } from './comment-dm';

/** Un cliente comparte una publicación, o escribe en el chat que Facebook abrió por su comentario. */
describe('ChatwootProcessor: publicación compartida', () => {
  const build = (
    opts: {
      leadPropertyId?: string | null;
      shared?: object | null;
      commented?: object | null;
      keyword?: object;
    } = {},
  ) => {
    const lead = {
      id: 'lead-1',
      propertyId: opts.leadPropertyId ?? null,
      firstResponseAt: null,
    };
    const prisma = {
      message: { update: jest.fn(async (_: unknown) => ({})) },
      lead: { update: jest.fn(async (_: unknown) => lead) },
      conversation: {
        update: jest.fn(async (_: unknown) => ({ id: 'conv-1' })),
      },
      contactIdentity: { update: jest.fn() },
    };
    const core = {
      upsertIdentity: jest.fn(async () => ({
        id: 'ident-1',
        chatwootContactId: 7,
      })),
      upsertConversation: jest.fn(async () => ({
        id: 'conv-1',
        botPaused: false,
      })),
      addMessage: jest.fn(async (_: unknown) => ({
        created: true,
        message: { id: 'msg-1' },
      })),
      linkByRefCode: jest.fn(async () => null),
      ensureLead: jest.fn(async () => ({ lead, created: false })),
      addEvent: jest.fn(async () => ({})),
      notifyLead: jest.fn(async () => undefined),
    };
    const matcher = {
      matchWhatsApp: jest.fn(async () => opts.keyword ?? { propertyId: null }),
    };
    const sharedPosts = {
      identify: jest.fn(async () => opts.shared ?? null),
      fromRecentComment: jest.fn(async () => opts.commented ?? null),
    };
    const clientFlow = new Proxy(
      {},
      {
        get: (_, k) =>
          k === 'then' ? undefined : jest.fn(async () => ({ reply: false })),
      },
    );
    const processor = new ChatwootProcessor(
      prisma as never,
      { register: jest.fn() } as never,
      { byChatwootInbox: jest.fn(async () => null) } as never,
      {} as never,
      core as never,
      matcher as never,
      clientFlow as never,
      { enabled: false } as never,
      {} as never,
      {} as never,
      sharedPosts as never,
    );
    const send = (message: object) =>
      processor.handle({
        payload: {
          event: 'message_created',
          conversation: {
            id: 1,
            inboxId: 2,
            status: 'pending',
            channelType: 'Channel::FacebookPage',
            labels: [],
          },
          contact: { id: 7, sourceId: '555', name: 'Cliente' },
          message: {
            id: 10,
            messageType: 'incoming',
            content: 'Precio por favor',
            createdAt: 1_700_000_000,
            ...message,
          },
        },
      } as never);
    const leadData = () =>
      (prisma.lead.update.mock.calls[0][0] as { data: Record<string, unknown> })
        .data;
    return { send, prisma, core, matcher, sharedPosts, leadData };
  };
  const shared = {
    url: 'https://www.facebook.com/reel/1',
    title: 'Terreno',
    propertyId: 'nueva',
    socialPostId: 'sp-1',
    via: 'enlace',
  };

  it('la publicación compartida reemplaza la propiedad anterior y queda marcada en el mensaje', async () => {
    const t = build({ leadPropertyId: 'anterior', shared });
    await t.send({
      attachments: [
        { fileType: 'fallback', dataUrl: shared.url, title: 'Terreno' },
      ],
    });
    expect(t.sharedPosts.identify).toHaveBeenCalledWith({
      text: 'Precio por favor',
      attachments: [
        { fileType: 'fallback', url: shared.url, title: 'Terreno' },
      ],
    });
    expect(t.leadData()).toMatchObject({
      property: { connect: { id: 'nueva' } },
      socialPost: { connect: { id: 'sp-1' } },
    });
    expect(t.prisma.message.update).toHaveBeenCalledWith({
      where: { id: 'msg-1' },
      data: {
        attachments: [
          expect.objectContaining({ type: 'fallback' }),
          expect.objectContaining({ type: 'publicacion', propertyId: 'nueva' }),
        ],
      },
    });
    expect(t.matcher.matchWhatsApp).not.toHaveBeenCalled();
  });

  it('publicación sin identificar: conserva la propiedad del lead', async () => {
    const t = build({
      leadPropertyId: 'anterior',
      shared: { ...shared, propertyId: null, socialPostId: null },
    });
    await t.send({});
    expect(t.leadData()).not.toHaveProperty('property');
    expect(t.prisma.message.update).toHaveBeenCalled();
  });

  it('chat abierto por un comentario, sin enlace: toma la propiedad del comentario', async () => {
    const t = build({
      commented: { propertyId: 'comentada', socialPostId: null },
    });
    await t.send({});
    expect(t.sharedPosts.fromRecentComment).toHaveBeenCalledWith(
      'FACEBOOK',
      '555',
    );
    expect(t.leadData()).toMatchObject({
      property: { connect: { id: 'comentada' } },
    });
  });

  it('si ya hay propiedad, un comentario antiguo no la cambia', async () => {
    const t = build({
      leadPropertyId: 'anterior',
      commented: { propertyId: 'comentada', socialPostId: null },
    });
    await t.send({});
    expect(t.sharedPosts.fromRecentComment).not.toHaveBeenCalled();
  });

  it('el eco de nuestro DM por comentario une el lead y no pausa al bot', async () => {
    const t = build();
    const link = whatsappLink('+593900000000', null, 'FB-AB23C');
    await t.send({
      messageType: 'outgoing',
      senderType: null,
      content: `Hola, escríbanos: ${link}`,
    });
    expect(t.core.addMessage).toHaveBeenCalledWith(
      expect.objectContaining({ senderType: 'BOT' }),
    );
    expect(t.core.linkByRefCode).toHaveBeenCalledWith(
      expect.anything(),
      'FB-AB23C',
      'MESSENGER',
    );
    expect(t.prisma.conversation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.not.objectContaining({ botPaused: true }),
      }),
    );
  });

  it('la respuesta de un asesor sigue pausando al bot', async () => {
    const t = build();
    await t.send({
      messageType: 'outgoing',
      senderType: 'user',
      content: 'Buenas tardes',
    });
    expect(t.prisma.conversation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ botPaused: true }),
      }),
    );
    expect(t.sharedPosts.identify).not.toHaveBeenCalled();
  });
});
