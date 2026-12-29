import { WhatsappLineCode } from '@prisma/client';
import { EvolutionProcessor } from './evolution.processor';

const ADMIN_PHONE_JID = '593999000111@s.whatsapp.net';
const CLIENT_JID = '593987654321@s.whatsapp.net';

const lines = {
  byInstance: jest.fn(async (instance: string) =>
    instance === 'admin'
      ? { code: WhatsappLineCode.ADMIN, isActive: true }
      : instance === 'asesor'
        ? { code: WhatsappLineCode.ASESOR, isActive: true }
        : null,
  ),
};

const guard = {
  isActiveAdmin: jest.fn(async (phone: string) => phone === '+593999000111'),
  isBlacklisted: jest.fn(async (phone: string) => phone === '+593911111111'),
};

const processor = () =>
  new EvolutionProcessor(
    {} as never,
    { register: jest.fn() } as never,
    lines as never,
    guard as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );

const msg = (over: Record<string, unknown>) =>
  ({
    instance: 'admin',
    messageId: 'm1',
    remoteJid: CLIENT_JID,
    fromMe: false,
    timestamp: 1_700_000_000,
    messageType: 'conversation',
    text: 'hola',
    ...over,
  }) as never;

describe('EvolutionProcessor.decideRoute', () => {
  it('ADMIN escribiendo a la línea ADMIN → Polo', async () => {
    await expect(processor().decideRoute(msg({ remoteJid: ADMIN_PHONE_JID }))).resolves.toEqual({
      route: 'polo',
    });
  });

  it('cliente escribiendo a la línea ADMIN → se ignora (la línea es solo para Polo)', async () => {
    await expect(processor().decideRoute(msg({}))).resolves.toEqual({
      route: 'ignored',
      reason: 'linea_solo_admin',
    });
  });

  it('mensajes propios en la línea ADMIN hacia un cliente también se ignoran', async () => {
    await expect(processor().decideRoute(msg({ fromMe: true }))).resolves.toMatchObject({
      route: 'ignored',
    });
  });

  it('ADMIN escribiendo a la línea ASESOR → flujo de cliente, nunca Polo', async () => {
    await expect(
      processor().decideRoute(msg({ instance: 'asesor', remoteJid: ADMIN_PHONE_JID })),
    ).resolves.toEqual({ route: 'client' });
  });

  it('respuestas de Polo a un ADMIN se ignoran', async () => {
    await expect(
      processor().decideRoute(msg({ remoteJid: ADMIN_PHONE_JID, fromMe: true })),
    ).resolves.toMatchObject({ route: 'ignored' });
  });

  it('grupos, difusiones, lista negra y líneas desconocidas se ignoran', async () => {
    const p = processor();
    await expect(p.decideRoute(msg({ remoteJid: '1203630@g.us' }))).resolves.toMatchObject({ route: 'ignored' });
    await expect(p.decideRoute(msg({ remoteJid: 'status@broadcast' }))).resolves.toMatchObject({ route: 'ignored' });
    await expect(
      p.decideRoute(msg({ instance: 'asesor', remoteJid: '593911111111@s.whatsapp.net' })),
    ).resolves.toMatchObject({ route: 'ignored', reason: 'lista_negra' });
    await expect(p.decideRoute(msg({ instance: 'otra' }))).resolves.toMatchObject({ route: 'ignored' });
  });

  it('usa el teléfono real cuando el remoteJid es un LID', async () => {
    await expect(
      processor().decideRoute(
        msg({ instance: 'asesor', remoteJid: '123456789@lid', phone: '+593987654321' }),
      ),
    ).resolves.toEqual({ route: 'client' });
  });

  it('cliente escribiendo a la línea ASESOR → flujo de cliente', async () => {
    await expect(processor().decideRoute(msg({ instance: 'asesor' }))).resolves.toEqual({
      route: 'client',
    });
  });
});

describe('EvolutionProcessor.registerOutbound (espejo de las respuestas del bot)', () => {
  const sentAt = new Date('2026-11-14T20:00:00Z');
  const build = (created: boolean) => {
    const asesorLine = { code: WhatsappLineCode.ASESOR, isActive: true, chatwootInboxId: 1 };
    const n8n = { enabled: true, call: jest.fn(async () => ({ ok: true, data: { chatwootConversationId: 55 } })) };
    const prisma = { lead: { updateMany: jest.fn(async () => ({ count: 1 })) }, conversation: { updateMany: jest.fn(async () => ({ count: 1 })) }, contactIdentity: { update: jest.fn(async () => ({})) } };
    const core = {
      upsertConversation: jest.fn(async () => ({ id: 'conv-1', leadId: 'lead-1', botPaused: false })),
      pauseConversation: jest.fn(async () => true),
      addMessage: jest.fn(async () => ({ created, message: { id: 'msg-1', externalId: 'evo:asesor:ABC', sentAt } })),
    };
    const processor = new EvolutionProcessor(
      prisma as never,
      { register: jest.fn() } as never,
      { byInstance: jest.fn(async () => asesorLine) } as never,
      guard as never,
      core as never,
      {} as never,
      {} as never,
      n8n as never,
    );
    return { processor, n8n, prisma, core };
  };
  const base = { instance: 'asesor', messageId: 'ABC', phone: '+593987654321', text: 'Hola, soy Sofía' };

  it('la respuesta del bot se refleja en Chatwoot como saliente, con su id para evitar bucles', async () => {
    const { processor, n8n, prisma, core } = build(true);
    await expect(processor.registerOutbound({ ...base, senderType: 'BOT' })).resolves.toEqual({ registered: true });
    expect(n8n.call).toHaveBeenCalledWith(
      'bre-36-espejo-evolution',
      expect.objectContaining({
        action: 'mirror',
        inboxId: 1,
        contact: { phone: '+593987654321', name: null },
        message: expect.objectContaining({ content: 'Hola, soy Sofía', direction: 'outgoing', externalId: 'evo:asesor:ABC' }),
      }),
    );
    // Al vincularla por primera vez, una etiqueta "humano" que ya estuviera en Chatwoot no cuenta como nueva.
    expect(prisma.conversation.updateMany).toHaveBeenCalledWith({
      where: { id: 'conv-1', OR: [{ chatwootConversationId: null }, { chatwootConversationId: { not: 55 } }] },
      data: { chatwootConversationId: 55, humanLabel: true },
    });
    expect(core.pauseConversation).not.toHaveBeenCalled();
  });

  it('las fotos del bot se guardan como imagen y en Chatwoot queda solo el resumen', async () => {
    const { processor, n8n, core } = build(true);
    const photo = { ...base, text: '[image]', mediaType: 'image', senderType: 'BOT' as const };
    await processor.registerOutbound({ ...photo, mirrorText: 'Le envió 3 fotos' });
    expect(core.addMessage).toHaveBeenCalledWith(
      expect.objectContaining({ content: '[image]', attachments: [{ type: 'image' }] }),
    );
    expect(n8n.call).toHaveBeenCalledWith(
      'bre-36-espejo-evolution',
      expect.objectContaining({ message: expect.objectContaining({ content: 'Le envió 3 fotos' }) }),
    );
    n8n.call.mockClear();
    await processor.registerOutbound({ ...photo, mirrorText: null });
    expect(n8n.call).not.toHaveBeenCalled();
  });

  it('lo que responde un asesor desde Chatwoot no se vuelve a reflejar (ya nació ahí)', async () => {
    const { processor, n8n, core } = build(true);
    await processor.registerOutbound({ ...base, senderType: 'AGENT' });
    expect(n8n.call).not.toHaveBeenCalled();
    expect(core.pauseConversation).toHaveBeenCalledWith('conv-1', 'lead-1', 'asesor_chatwoot');
  });

  it.each(['BOT', 'AGENT'] as const)('la respuesta (%s) deja el lead como atendido', async (senderType) => {
    const { processor, prisma } = build(true);
    await processor.registerOutbound({ ...base, senderType });
    expect(prisma.lead.updateMany).toHaveBeenCalledWith({
      where: { id: 'lead-1', firstResponseAt: null },
      data: { firstResponseAt: sentAt },
    });
  });

  it('un mensaje ya registrado (duplicado) no se refleja otra vez', async () => {
    const { processor, n8n } = build(false);
    await expect(processor.registerOutbound({ ...base, senderType: 'BOT' })).resolves.toEqual({ registered: false });
    expect(n8n.call).not.toHaveBeenCalled();
  });
});

describe('EvolutionProcessor: la copia a Chatwoot no frena la respuesta', () => {
  const build = (chatwootConversationId: number | null) => {
    const log: string[] = [];
    const releases: (() => void)[] = [];
    let n = 0;
    const core = {
      upsertIdentity: async () => ({ id: 'i-1', displayName: null }),
      upsertConversation: async () => ({ id: 'conv-1', leadId: 'lead-1', botPaused: false, chatwootConversationId }),
      addMessage: async () => ({
        created: true,
        message: { id: `msg-${++n}`, externalId: `evo:asesor:${n}`, sentAt: new Date() },
      }),
      linkByRefCode: async () => null,
      ensureLead: async () => ({ lead: { id: 'lead-1', propertyId: 'p-1' }, created: false }),
    };
    const p = new EvolutionProcessor(
      {
        lead: { update: async () => ({ id: 'lead-1' }), updateMany: async () => ({}) },
        conversation: { findUniqueOrThrow: async () => ({ id: 'conv-1' }), updateMany: async () => ({}) },
        contactIdentity: { update: async () => ({}) },
      } as never,
      { register: jest.fn() } as never,
      { byInstance: async () => ({ code: WhatsappLineCode.ASESOR, isActive: true, chatwootInboxId: 1 }) } as never,
      guard as never,
      core as never,
      {} as never,
      { onIncoming: async () => void log.push('asistente') } as never,
      {
        enabled: true,
        call: (_f: string, b: { message: { content: string } }) => {
          log.push(`copia ${b.message.content}`);
          return new Promise((ok, fail) =>
            releases.push(() => (b.message.content === 'falla' ? fail(new Error('red')) : ok({ ok: true, data: {} }))),
          );
        },
      } as never,
    );
    const tick = () => new Promise((r) => setTimeout(r, 5));
    const incoming = () => p.handle({ payload: msg({ instance: 'asesor', text: 'hola' }) } as never);
    const bot = (text: string) =>
      p.registerOutbound({ instance: 'asesor', messageId: text, phone: '+593987654321', text, senderType: 'BOT' });
    return { log, releases, tick, incoming, bot };
  };

  it('si el chat ya está en Chatwoot, el asistente arranca sin esperar la copia', async () => {
    const t = build(55);
    const done = t.incoming();
    await t.tick();
    expect(t.log).toContain('asistente');
    t.releases[0]();
    await done;
  });

  it('en el primer contacto espera la copia: la nota al asesor necesita el chat de Chatwoot', async () => {
    const t = build(null);
    const done = t.incoming();
    await t.tick();
    expect(t.log).toEqual(['copia hola']);
    t.releases[0]();
    await done;
    expect(t.log).toEqual(['copia hola', 'asistente']);
  });

  it('las respuestas del bot se registran sin esperar y se copian en orden, aunque una falle', async () => {
    const t = build(55);
    await expect(t.bot('falla')).resolves.toEqual({ registered: true });
    await t.bot('dos');
    await t.bot('tres');
    await t.tick();
    expect(t.log).toEqual(['copia falla']);
    t.releases[0]();
    await t.tick();
    expect(t.log).toEqual(['copia falla', 'copia dos']);
    t.releases[1]();
    await t.tick();
    expect(t.log).toEqual(['copia falla', 'copia dos', 'copia tres']);
    t.releases[2]();
  });
});

describe('EvolutionProcessor.handle: mensajes que salen del teléfono de ventas', () => {
  const build = (created: boolean) => {
    const core = {
      upsertIdentity: jest.fn(async () => ({ id: 'i-1', displayName: null })),
      upsertConversation: jest.fn(async () => ({ id: 'conv-1', leadId: 'lead-1', botPaused: false })),
      addMessage: jest.fn(async () => ({ created, message: { id: 'msg-1', externalId: 'evo:asesor:ABC' } })),
      ensureLead: jest.fn(async () => ({ lead: { id: 'lead-1', firstResponseAt: new Date() }, created: false })),
      farewellLead: jest.fn(async () => null),
      pauseConversation: jest.fn(async () => true),
    };
    const p = new EvolutionProcessor(
      { lead: { update: jest.fn(async () => ({ id: 'lead-1' })) }, conversation: { update: jest.fn() } } as never,
      { register: jest.fn() } as never,
      lines as never,
      guard as never,
      core as never,
      {} as never,
      {} as never,
      { enabled: false } as never,
    );
    const send = () => p.handle({ payload: msg({ instance: 'asesor', fromMe: true }) } as never);
    return { send, core };
  };

  it('un asesor responde desde su celular: pausa y deja el motivo', async () => {
    const { send, core } = build(true);
    await send();
    expect(core.pauseConversation).toHaveBeenCalledWith('conv-1', 'lead-1', 'asesor_whatsapp');
  });

  it('el eco de un mensaje del asistente (ya registrado) no pausa', async () => {
    const { send, core } = build(false);
    await expect(send()).resolves.toBe('IGNORED');
    expect(core.pauseConversation).not.toHaveBeenCalled();
  });
});

describe('EvolutionProcessor.handle: el lead anterior ya se cerró', () => {
  const build = (opts: { farewell?: boolean; resume?: boolean } = {}) => {
    const core = {
      upsertIdentity: jest.fn(async () => ({ id: 'i-1', displayName: null })),
      upsertConversation: jest.fn(async () => ({ id: 'conv-1', leadId: 'viejo', botPaused: true })),
      addMessage: jest.fn(async () => ({ created: true, message: { id: 'msg-1', externalId: 'evo:asesor:ABC' } })),
      linkByRefCode: jest.fn(async () => null),
      ensureLead: jest.fn(async () => ({ lead: { id: 'nuevo', propertyId: 'p-1' }, created: true })),
      farewellLead: jest.fn(async () => (opts.farewell ? { id: 'viejo', firstResponseAt: new Date() } : null)),
      endsPauseOfClosedLead: jest.fn(async () => opts.resume ?? true),
      pauseConversation: jest.fn(async () => true),
      notifyOwnerOrAdmins: jest.fn(async () => true),
    };
    const prisma = {
      lead: { update: jest.fn(async ({ where }: { where: { id: string } }) => ({ id: where.id })) },
      conversation: { update: jest.fn(async (_: unknown) => ({})), findUniqueOrThrow: jest.fn(async () => ({ id: 'conv-1' })) },
    };
    const clientFlow = { onIncoming: jest.fn(async (_: unknown) => undefined) };
    const p = new EvolutionProcessor(
      prisma as never,
      { register: jest.fn() } as never,
      lines as never,
      guard as never,
      core as never,
      {} as never,
      clientFlow as never,
      { enabled: false } as never,
    );
    const send = (over: object = {}) => p.handle({ payload: msg({ instance: 'asesor', ...over }) } as never);
    return { send, core, prisma, clientFlow };
  };

  it('el cliente vuelve a escribir: el chat pasa al lead nuevo y el asistente retoma', async () => {
    const t = build();
    await t.send();
    expect(t.prisma.conversation.update).toHaveBeenCalledWith({
      where: { id: 'conv-1' },
      data: { lead: { connect: { id: 'nuevo' } }, botPaused: false },
    });
    expect(t.clientFlow.onIncoming).toHaveBeenCalledWith(expect.objectContaining({ lead: { id: 'nuevo' } }));
  });

  it('si un asesor había retomado el chat, pasa al lead nuevo pero sigue pausado', async () => {
    const t = build({ resume: false });
    await t.send();
    expect(t.prisma.conversation.update).toHaveBeenCalledWith({
      where: { id: 'conv-1' },
      data: { lead: { connect: { id: 'nuevo' } } },
    });
  });

  it('la despedida del asesor no abre un lead nuevo ni mueve el chat', async () => {
    const t = build({ farewell: true });
    await t.send({ fromMe: true });
    expect(t.core.ensureLead).not.toHaveBeenCalled();
    expect(t.prisma.conversation.update).not.toHaveBeenCalled();
  });
});
