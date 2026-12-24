import { IdentityKind, LeadChannel } from '@prisma/client';
import { CaptureCoreService } from './capture-core.service';

const identity = { id: 'id-phone', kind: IdentityKind.PHONE, externalId: '+593987654321', clientId: 'client-1' } as never;

const makeCore = (opts: { refLead?: Record<string, unknown> | null; open?: Record<string, unknown> | null }) => {
  const prisma = {
    lead: {
      findUnique: jest.fn(async () => opts.refLead ?? null),
      findFirst: jest.fn(async () => opts.open ?? null),
      update: jest.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => ({ id: where.id, ...data })),
    },
    leadEvent: { create: jest.fn(async () => ({})) },
  };
  return { core: new CaptureCoreService(prisma as never, {} as never), prisma };
};

describe('CaptureCoreService.linkByRefCode', () => {
  it('quien comentó en TikTok y escribe por WhatsApp con el código: el lead pasa a su teléfono', async () => {
    const { core, prisma } = makeCore({ refLead: { id: 'lead-tk', identityId: 'id-tiktok', clientId: null } });
    const lead = await core.linkByRefCode(identity, 'TK-AB12C', LeadChannel.WHATSAPP_CLOUD);
    expect(lead).toMatchObject({ id: 'lead-tk', identityId: 'id-phone', clientId: 'client-1' });
    expect(prisma.leadEvent.create).toHaveBeenCalled();
  });

  it('si ya tiene un lead abierto: le copia la propiedad del código y sigue con el suyo', async () => {
    const { core, prisma } = makeCore({
      refLead: { id: 'lead-tk', identityId: 'id-tiktok', propertyId: 'prop-1', socialPostId: 'post-1' },
      open: { id: 'lead-wa', propertyId: null, socialPostId: null },
    });
    await expect(core.linkByRefCode(identity, 'TK-AB12C', LeadChannel.WHATSAPP_CLOUD)).resolves.toBeNull();
    expect(prisma.lead.update).toHaveBeenCalledWith({ where: { id: 'lead-wa' }, data: { propertyId: 'prop-1', socialPostId: 'post-1' } });
  });

  it('sin código o con un código inexistente no hace nada', async () => {
    const { core } = makeCore({ refLead: null });
    await expect(core.linkByRefCode(identity, null, LeadChannel.WHATSAPP_CLOUD)).resolves.toBeNull();
    await expect(core.linkByRefCode(identity, 'TK-ZZZZZ', LeadChannel.WHATSAPP_CLOUD)).resolves.toBeNull();
  });
});

describe('CaptureCoreService.ensureLead (sin leads duplicados)', () => {
  const person = { id: 'id-rocio', kind: IdentityKind.PHONE, externalId: '+593987654321', clientId: null } as never;

  /** Prisma en memoria: $transaction serializa por persona, como el bloqueo advisory de Postgres. */
  const makeStore = () => {
    const leads: { id: string; identityId: string; refCode: string; stage: string }[] = [];
    let queue: Promise<unknown> = Promise.resolve();
    const locks: string[] = [];
    const tx = {
      $executeRaw: jest.fn(async (_s: TemplateStringsArray, ...v: unknown[]) => {
        locks.push(String(v[0]));
      }),
      lead: {
        // "lee" con retraso para que, sin bloqueo, las dos llamadas verían la lista vacía
        findFirst: jest.fn(async ({ where }: { where: { identityId: string } }) => {
          await new Promise((r) => setTimeout(r, 5));
          return leads.find((l) => l.identityId === where.identityId && l.stage !== 'GANADO' && l.stage !== 'PERDIDO') ?? null;
        }),
        findUnique: jest.fn(async ({ where }: { where: { refCode: string } }) => leads.find((l) => l.refCode === where.refCode) ?? null),
        create: jest.fn(async ({ data }: { data: { identityId: string; refCode: string; stage: string } }) => {
          const lead = { id: `lead-${leads.length + 1}`, identityId: data.identityId, refCode: data.refCode, stage: data.stage };
          leads.push(lead);
          return lead;
        }),
      },
    };
    const prisma = {
      $transaction: jest.fn((fn: (t: typeof tx) => Promise<unknown>) => {
        const run = queue.then(() => fn(tx));
        queue = run.catch(() => undefined);
        return run;
      }),
      leadEvent: { create: jest.fn(async () => ({})) },
    };
    return { prisma, leads, locks, tx };
  };

  it('dos mensajes simultáneos de la misma persona crean UN solo lead', async () => {
    const { prisma, leads, locks } = makeStore();
    const core = new CaptureCoreService(prisma as never, {} as never);
    const [a, b] = await Promise.all([
      core.ensureLead({ identity: person, source: LeadChannel.WHATSAPP_ASESOR }),
      core.ensureLead({ identity: person, source: LeadChannel.WHATSAPP_ASESOR }),
    ]);
    expect(leads).toHaveLength(1);
    expect(a.lead.id).toBe(b.lead.id);
    expect([a.created, b.created].filter(Boolean)).toHaveLength(1);
    expect(locks).toEqual(['bre:lead:id-rocio', 'bre:lead:id-rocio']);
    // el evento "lead creado" se registra una sola vez
    expect(prisma.leadEvent.create).toHaveBeenCalledTimes(1);
  });

  it('personas distintas sí tienen su propio lead', async () => {
    const { prisma, leads } = makeStore();
    const core = new CaptureCoreService(prisma as never, {} as never);
    await Promise.all([
      core.ensureLead({ identity: person, source: LeadChannel.WHATSAPP_ASESOR }),
      core.ensureLead({ identity: { ...(person as object), id: 'id-otra' } as never, source: LeadChannel.WHATSAPP_ASESOR }),
    ]);
    expect(leads).toHaveLength(2);
  });

  it('si el lead anterior se cerró (GANADO/PERDIDO), al volver a escribir se abre uno nuevo', async () => {
    const { prisma, leads } = makeStore();
    leads.push({ id: 'lead-viejo', identityId: 'id-rocio', refCode: 'WA-OLD01', stage: 'PERDIDO' });
    const core = new CaptureCoreService(prisma as never, {} as never);
    const r = await core.ensureLead({ identity: person, source: LeadChannel.WHATSAPP_ASESOR });
    expect(r.created).toBe(true);
    expect(leads).toHaveLength(2);
  });
});

describe('CaptureCoreService.pauseConversation', () => {
  const build = (count: number) => {
    const prisma = {
      conversation: { updateMany: jest.fn(async () => ({ count })) },
      leadEvent: { create: jest.fn(async () => ({})) },
    };
    return { prisma, core: new CaptureCoreService(prisma as never, {} as never) };
  };

  it('pausa y deja el motivo en el historial del lead', async () => {
    const { core, prisma } = build(1);
    await expect(core.pauseConversation('c1', 'l1', 'asesor_chatwoot')).resolves.toBe(true);
    expect(prisma.conversation.updateMany).toHaveBeenCalledWith({
      where: { id: 'c1', botPaused: false },
      data: { botPaused: true },
    });
    expect(prisma.leadEvent.create).toHaveBeenCalledWith({
      data: { leadId: 'l1', type: 'bot_pausado', detail: { motivo: 'asesor_chatwoot' }, actor: 'sistema' },
    });
  });

  it('si ya estaba pausada no repite el evento', async () => {
    const { core, prisma } = build(0);
    await expect(core.pauseConversation('c1', 'l1', 'asesor_whatsapp')).resolves.toBe(false);
    expect(prisma.leadEvent.create).not.toHaveBeenCalled();
  });
});

describe('CaptureCoreService.pauseLead', () => {
  it.each([
    [1, true, 1],
    [0, false, 0],
  ])('con %p leads sin pausar → %p, y deja %p evento(s)', async (count, paused, events) => {
    const prisma = {
      lead: { updateMany: jest.fn(async () => ({ count })) },
      leadEvent: { create: jest.fn(async () => ({})) },
    };
    const core = new CaptureCoreService(prisma as never, {} as never);
    await expect(core.pauseLead('l1', 'quiere_vender')).resolves.toBe(paused);
    expect(prisma.lead.updateMany).toHaveBeenCalledWith({
      where: { id: 'l1', botPaused: false },
      data: { botPaused: true },
    });
    expect(prisma.leadEvent.create).toHaveBeenCalledTimes(events);
  });
});

describe('CaptureCoreService: el cliente vuelve después de cerrar su lead', () => {
  const closedAt = new Date('2026-12-20T15:00:00Z');
  const later = (hours: number) => new Date(closedAt.getTime() + hours * 3600_000);
  const make = (opts: { stage?: string; open?: object | null; closed?: boolean; resumed?: number } = {}) => {
    const prisma = {
      lead: {
        findUnique: jest.fn(async () => ({ id: 'viejo', stage: opts.stage ?? 'GANADO' })),
        findFirst: jest.fn(async () => opts.open ?? null),
      },
      leadEvent: { findFirst: jest.fn(async () => (opts.closed === false ? null : { createdAt: closedAt })) },
      message: { count: jest.fn(async (_: unknown) => opts.resumed ?? 0) },
    };
    return { core: new CaptureCoreService(prisma as never, {} as never), prisma };
  };
  const chat = { id: 'c-1', leadId: 'viejo', botPaused: true };

  it('la despedida del asesor se queda en el lead cerrado', async () => {
    await expect(make().core.farewellLead(chat, 'i-1', later(2))).resolves.toMatchObject({ id: 'viejo' });
  });

  it('no es despedida: pasó un día, el lead sigue abierto, o la persona ya tiene otro lead', async () => {
    await expect(make().core.farewellLead(chat, 'i-1', later(25))).resolves.toBeNull();
    await expect(make({ stage: 'NEGOCIACION' }).core.farewellLead(chat, 'i-1', later(2))).resolves.toBeNull();
    await expect(make({ open: { id: 'nuevo' } }).core.farewellLead(chat, 'i-1', later(2))).resolves.toBeNull();
    await expect(make().core.farewellLead({ leadId: null }, 'i-1', later(2))).resolves.toBeNull();
  });

  it('el lead nuevo no hereda la pausa del cerrado, tampoco en los que se cerraron antes de este cambio', async () => {
    await expect(make().core.endsPauseOfClosedLead(chat, 'nuevo')).resolves.toBe(true);
    await expect(make({ closed: false }).core.endsPauseOfClosedLead(chat, 'nuevo')).resolves.toBe(true);
  });

  it('la pausa se mantiene en el mismo lead, si el anterior sigue abierto o si un asesor retomó el chat', async () => {
    await expect(make().core.endsPauseOfClosedLead(chat, 'viejo')).resolves.toBe(false);
    await expect(make({ stage: 'NEGOCIACION' }).core.endsPauseOfClosedLead(chat, 'nuevo')).resolves.toBe(false);
    const { core, prisma } = make({ resumed: 1 });
    await expect(core.endsPauseOfClosedLead(chat, 'nuevo')).resolves.toBe(false);
    expect(prisma.message.count).toHaveBeenCalledWith({
      where: { conversationId: 'c-1', senderType: 'AGENT', sentAt: { gt: later(24) } },
    });
  });
});
