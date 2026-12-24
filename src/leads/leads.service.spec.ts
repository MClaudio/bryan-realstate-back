jest.mock('../clients/clients.service', () => ({ ClientsService: class {} }));

import {
  BadGatewayException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import {
  IdentityKind,
  LeadChannel,
  LeadStage,
  WhatsappLineCode,
} from '@prisma/client';
import { LeadsService } from './leads.service';

const baseLead = {
  id: 'lead-1',
  refCode: 'WA-AB12C',
  stage: LeadStage.NUEVO,
  assignedUserId: null as string | null,
  propertyId: null,
  botPaused: true,
  lostReason: null,
  clientId: null as string | null,
  firstName: 'Juan',
  lastName: null,
  email: null,
  profile: { tipo: 'Terreno', zonas: ['Paute'] },
  contactPreferences: null,
  identityId: 'id-1',
  identity: {
    kind: IdentityKind.PHONE,
    externalId: '+593987654321',
    clientId: null,
  },
};

const makeService = (
  lead = { ...baseLead },
  existingClient: { id: string } | null = null,
) => {
  const prisma = {
    lead: {
      findUnique: jest.fn(async () => lead),
      update: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        ...lead,
        ...data,
      })),
      delete: jest.fn(async () => lead),
      findMany: jest.fn(async () => [
        {
          ...lead,
          source: LeadChannel.WHATSAPP_CLOUD,
          firstContactAt: new Date('2026-11-01T15:00:00Z'),
          lastMessageAt: null,
          firstResponseAt: null,
          property: { code: 'P-001' },
          assignedUser: null,
          client: null,
          identity: {
            kind: IdentityKind.PHONE,
            externalId: '+593987654321',
            displayName: 'Juan, "el de Paute"',
            username: null,
          },
        },
      ]),
    },
    user: { findFirst: jest.fn(async () => ({ id: 'advisor-2' })) },
    property: {
      findFirst: jest.fn(async ({ where }: { where: { id: string } }) =>
        where.id === 'prop-1' ? { code: '01' } : null,
      ),
      findMany: jest.fn(async () => [{ id: 'prop-1', code: '01' }]),
    },
    conversation: {
      updateMany: jest.fn(async () => ({ count: 1 })),
      deleteMany: jest.fn(async () => ({ count: 1 })),
    },
    aiReplyAudit: { deleteMany: jest.fn(async () => ({ count: 1 })) },
    client: {
      findFirst: jest.fn(async () => existingClient),
      findUnique: jest.fn(async () => ({
        interestDescription: 'Texto del asesor.',
      })),
      update: jest.fn(async () => ({})),
    },
    contactIdentity: { update: jest.fn(async () => ({})) },
    notification: { deleteMany: jest.fn(async () => ({ count: 1 })) },
    $transaction: jest.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
  };
  const clients = { create: jest.fn(async () => ({ id: 'client-new' })) };
  const notifications = { createForUser: jest.fn(async () => ({})) };
  const core = {
    addEvent: jest.fn(async () => ({})),
    notifyStageChange: jest.fn(async () => undefined),
  };
  const n8n = {
    enabled: true,
    call: jest.fn(async (): Promise<unknown> => ({
      ok: true,
      status: 200,
      data: { ok: true, failed: [] },
    })),
  };
  return {
    service: new LeadsService(
      prisma as never,
      clients as never,
      notifications as never,
      core as never,
      n8n as never,
    ),
    prisma,
    n8n,
    clients,
    notifications,
    core,
  };
};

describe('LeadsService.update', () => {
  it('asignar a otro asesor registra el evento y le avisa', async () => {
    const { service, notifications, core } = makeService();
    await service.update('lead-1', { assignedUserId: 'advisor-2' }, 'admin-1');
    expect(core.addEvent).toHaveBeenCalledWith(
      'lead-1',
      'asignacion',
      { de: null, a: 'advisor-2' },
      'usuario:admin-1',
    );
    expect(notifications.createForUser).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'advisor-2',
        path: '/admin/leads/lead-1',
      }),
    );
  });

  it('pasar a PERDIDO guarda el motivo', async () => {
    const { service, prisma } = makeService();
    await service.update(
      'lead-1',
      { stage: LeadStage.PERDIDO, lostReason: 'Compró en otro lado' },
      'admin-1',
    );
    expect(prisma.lead.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          stage: LeadStage.PERDIDO,
          lostReason: 'Compró en otro lado',
        }),
      }),
    );
  });

  it('el cambio de etapa avisa al asesor del lead, sin contar a quien hizo el cambio', async () => {
    const { service, core } = makeService();
    await service.update(
      'lead-1',
      { stage: LeadStage.PERDIDO, lostReason: 'Compró en otro lado' },
      'admin-1',
    );
    expect(core.notifyStageChange).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'lead-1' }),
      expect.any(String),
      LeadStage.PERDIDO,
      'admin-1',
      'Compró en otro lado',
    );
  });

  it('reactivar el bot lo reactiva también en sus conversaciones', async () => {
    const { service, prisma } = makeService();
    await service.update('lead-1', { botPaused: false }, 'admin-1');
    expect(prisma.conversation.updateMany).toHaveBeenCalledWith({
      where: { leadId: 'lead-1' },
      data: { botPaused: false },
    });
  });

  it('reactivar libera las conversaciones aunque el lead ya no estuviera pausado (un asesor respondió desde Chatwoot)', async () => {
    const { service, prisma } = makeService({ ...baseLead, botPaused: false });
    await service.update('lead-1', { botPaused: false }, 'admin-1');
    expect(prisma.conversation.updateMany).toHaveBeenCalledWith({
      where: { leadId: 'lead-1' },
      data: { botPaused: false },
    });
    // el lead no cambia: ya estaba activo
    expect(prisma.lead.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.not.objectContaining({ botPaused: expect.anything() }),
      }),
    );
  });

  it.each([LeadStage.GANADO, LeadStage.PERDIDO])(
    'cerrar el lead (%s) deja activo al asistente para cuando el cliente vuelva',
    async (stage) => {
      const { service, prisma, core } = makeService();
      await service.update('lead-1', { stage }, 'admin-1');
      expect(prisma.conversation.updateMany).toHaveBeenCalledWith({
        where: { leadId: 'lead-1' },
        data: { botPaused: false },
      });
      expect(prisma.lead.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ stage, botPaused: false }),
        }),
      );
      expect(core.addEvent).toHaveBeenCalledWith(
        'lead-1',
        'bot_reactivado',
        { motivo: 'lead_cerrado' },
        'usuario:admin-1',
      );
    },
  );

  it('pasar a otra etapa abierta no reactiva al asistente', async () => {
    const { service, prisma } = makeService();
    await service.update(
      'lead-1',
      { stage: LeadStage.NEGOCIACION },
      'admin-1',
    );
    expect(prisma.conversation.updateMany).not.toHaveBeenCalled();
  });

  it('pausar solo pausa el lead y no toca las conversaciones', async () => {
    const { service, prisma } = makeService({ ...baseLead, botPaused: false });
    await service.update('lead-1', { botPaused: true }, 'admin-1');
    expect(prisma.conversation.updateMany).not.toHaveBeenCalled();
    expect(prisma.lead.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ botPaused: true }),
      }),
    );
  });
});

describe('LeadsService.convert', () => {
  it('crea el cliente con los intereses captados (vía ClientsService: formato, Google y recomendaciones)', async () => {
    const { service, clients, prisma } = makeService();
    const res = await service.convert(
      'lead-1',
      { firstName: 'Juan', lastName: 'Pérez', phone: '0987654321' },
      'admin-1',
    );
    expect(res).toEqual({ clientId: 'client-new', existing: false });
    expect(clients.create).toHaveBeenCalledWith(
      expect.objectContaining({
        firstName: 'Juan',
        lastName: 'Pérez',
        phone: '0987654321',
        interestDescription: expect.stringContaining('Busca terreno en Paute'),
      }),
    );
    expect(prisma.contactIdentity.update).toHaveBeenCalledWith({
      where: { id: 'id-1' },
      data: { clientId: 'client-new' },
    });
  });

  it('si ya existe un cliente con ese teléfono lo vincula sin duplicarlo y conserva su texto', async () => {
    const { service, clients, prisma } = makeService(undefined, {
      id: 'client-old',
    });
    const res = await service.convert(
      'lead-1',
      { firstName: 'Juan', lastName: 'Pérez', phone: '+593 98 765 4321' },
      'admin-1',
    );
    expect(res).toEqual({ clientId: 'client-old', existing: true });
    expect(clients.create).not.toHaveBeenCalled();
    expect(prisma.client.update).toHaveBeenCalledWith({
      where: { id: 'client-old' },
      data: {
        interestDescription: expect.stringMatching(/^Texto del asesor\./),
      },
    });
  });

  it('no convierte dos veces', async () => {
    const { service } = makeService({ ...baseLead, clientId: 'c1' });
    await expect(
      service.convert(
        'lead-1',
        { firstName: 'a', lastName: 'b', phone: '0987654321' },
        'x',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('LeadsService.exportCsv', () => {
  it('genera CSV con BOM y escapa comas y comillas', async () => {
    const { service } = makeService();
    const csv = await service.exportCsv({});
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('Ref,Nombre,Contacto,Canal,Etapa');
    expect(csv).toContain(
      'WA-AB12C,Juan,+593987654321,WHATSAPP_CLOUD,NUEVO,P-001',
    );
  });
});

describe('LeadsService.remove', () => {
  const cloud = {
    id: 'conv-1',
    lineCode: WhatsappLineCode.EMPRESA,
    externalThreadId: 'cw:7',
    chatwootConversationId: 7,
    chatwootInboxId: 3,
  };
  const mirror = {
    id: 'conv-2',
    lineCode: WhatsappLineCode.ASESOR,
    externalThreadId: 'asesor:+593987654321',
    chatwootConversationId: 9,
    chatwootInboxId: 5,
  };
  const withConversations = (conversations: unknown[]) =>
    makeService({
      ...baseLead,
      identity: { ...baseLead.identity, chatwootContactId: 40 },
      conversations,
    } as never);

  const expectNothingDeleted = (
    prisma: ReturnType<typeof makeService>['prisma'],
  ) => {
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.conversation.deleteMany).not.toHaveBeenCalled();
    expect(prisma.lead.delete).not.toHaveBeenCalled();
  };

  it('borra el lead con sus conversaciones, auditorías y notificaciones', async () => {
    const { service, prisma } = withConversations([cloud]);
    await expect(service.remove('lead-1', 'admin-1')).resolves.toEqual({
      deleted: true,
      id: 'lead-1',
      chatwootPending: false,
    });
    expect(prisma.notification.deleteMany).toHaveBeenCalledWith({
      where: { entityType: 'lead', entityId: 'lead-1' },
    });
    // Los mensajes caen en cascada: el asistente no recibe la conversación anterior si la persona vuelve.
    expect(prisma.conversation.deleteMany).toHaveBeenCalledWith({
      where: { leadId: 'lead-1' },
    });
    expect(prisma.aiReplyAudit.deleteMany).toHaveBeenCalledWith({
      where: {
        OR: [{ leadId: 'lead-1' }, { conversationId: { in: ['conv-1'] } }],
      },
    });
    expect(prisma.lead.delete).toHaveBeenCalledWith({
      where: { id: 'lead-1' },
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('borra en Chatwoot antes que en la base; en el espejo, también las anteriores del contacto', async () => {
    const { service, prisma, n8n } = withConversations([cloud, mirror]);
    await service.remove('lead-1', 'admin-1');
    expect(n8n.call).toHaveBeenCalledWith(
      'bre-38-eliminar-conversacion',
      { conversationIds: [7, 9], contactId: 40, mirrorInboxIds: [5] },
      expect.any(Number),
    );
    expect(n8n.call.mock.invocationCallOrder[0]).toBeLessThan(
      prisma.$transaction.mock.invocationCallOrder[0],
    );
  });

  it('un espejo que es de otro teléfono no arrastra las conversaciones de este contacto', async () => {
    const { service, n8n } = withConversations([
      { ...mirror, externalThreadId: 'asesor:+593911111111' },
    ]);
    await service.remove('lead-1', 'admin-1');
    expect(n8n.call).toHaveBeenCalledWith(
      'bre-38-eliminar-conversacion',
      { conversationIds: [9], contactId: 40, mirrorInboxIds: [] },
      expect.any(Number),
    );
  });

  it('sin conversación en Chatwoot no llama a n8n', async () => {
    const { service, prisma, n8n } = withConversations([
      { ...mirror, chatwootConversationId: null },
    ]);
    await service.remove('lead-1', 'admin-1');
    expect(n8n.call).not.toHaveBeenCalled();
    expect(prisma.lead.delete).toHaveBeenCalled();
  });

  it.each([
    ['n8n no responde', { ok: false, status: 0, error: 'timeout' }],
    ['el flujo no está importado', { ok: false, status: 404 }],
    [
      'Chatwoot rechaza el borrado',
      {
        ok: true,
        status: 200,
        data: { ok: false, failed: [{ id: 7, status: 401 }] },
      },
    ],
    ['respuesta vacía', { ok: true, status: 200 }],
  ])('%s → error y no se borra nada', async (_, result) => {
    const { service, prisma, n8n } = withConversations([cloud]);
    n8n.call.mockResolvedValueOnce(result);
    await expect(service.remove('lead-1', 'admin-1')).rejects.toBeInstanceOf(
      BadGatewayException,
    );
    expectNothingDeleted(prisma);
  });

  it('con la integración apagada borra en la base y avisa que Chatwoot queda pendiente', async () => {
    const { service, prisma, n8n } = withConversations([cloud]);
    n8n.enabled = false;
    await expect(service.remove('lead-1', 'admin-1')).resolves.toMatchObject({
      deleted: true,
      chatwootPending: true,
    });
    expect(n8n.call).not.toHaveBeenCalled();
    expect(prisma.conversation.deleteMany).toHaveBeenCalled();
  });

  it('lead inexistente → 404 sin borrar nada', async () => {
    const { service, prisma, n8n } = makeService();
    prisma.lead.findUnique.mockResolvedValueOnce(null as never);
    await expect(service.remove('nope', 'admin-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(n8n.call).not.toHaveBeenCalled();
    expectNothingDeleted(prisma);
  });
});

describe('LeadsService: propiedad de interés a mano', () => {
  it('asignarla guarda el evento con el código de la propiedad', async () => {
    const { service, prisma, core } = makeService();
    await service.update('lead-1', { propertyId: 'prop-1' }, 'admin-1');
    expect(prisma.lead.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          property: { connect: { id: 'prop-1' } },
        }),
      }),
    );
    expect(core.addEvent).toHaveBeenCalledWith(
      'lead-1',
      'propiedad',
      { a: 'prop-1', codigo: '01' },
      'usuario:admin-1',
    );
  });

  it('una propiedad que no existe (o eliminada) se rechaza', async () => {
    const { service } = makeService();
    await expect(
      service.update('lead-1', { propertyId: 'otra' }, 'admin-1'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('el buscador filtra por código, dirección, sector o cantón y excluye las eliminadas', async () => {
    const { service, prisma } = makeService();
    await service.propertyOptions('gualaceo');
    const where = (
      prisma.property.findMany.mock.calls[0] as unknown as [
        { where: Record<string, unknown> },
      ]
    )[0].where;
    expect(where).toMatchObject({ deletedAt: null });
    expect(JSON.stringify(where.OR)).toContain('gualaceo');
  });
});

describe('LeadsService: chats que lleva un asesor', () => {
  const at = (hhmm: string) => new Date(`2026-12-23T${hhmm}:00Z`);
  const row = (leadId: string, over: Record<string, unknown> = {}) => ({
    leadId,
    paused: true,
    lastClientAt: at('10:00'),
    burstStartAt: at('10:00'),
    lastAgentAt: null,
    lastReactivatedAt: null,
    lastBotBeforePauseAt: null,
    lastHandoffAt: null,
    clientMessage: '¿Tiene escrituras?',
    channel: LeadChannel.WHATSAPP_CLOUD,
    chatwootConversationId: 7,
    ...over,
  });

  const makeQueue = (
    rows: ReturnType<typeof row>[],
    visible = rows.map((r) => r.leadId),
    facts: Record<string, unknown>[] = [],
  ) => {
    const lead = (id: string) => ({
      ...baseLead,
      id,
      botPaused: false,
      firstContactAt: at('08:00'),
      firstResponseAt: null,
      lastMessageAt: at('12:00'),
      client: null,
      assignedUser: id === 'sin-nombre' ? null : { firstName: 'Bryan' },
      conversations:
        id === 'con-asesor'
          ? [{ assigneeName: 'María' }]
          : id === 'con-bot'
            ? []
            : [{ assigneeName: null }],
    });
    const prisma = {
      $queryRaw: jest.fn(async (query: { sql: string }) =>
        query.sql.includes('"clientWrote"') ? facts : rows,
      ),
      lead: {
        findMany: jest.fn(async (_args: { where: unknown }) =>
          visible.map(lead),
        ),
        count: jest.fn(async () => visible.length),
      },
      message: { findMany: jest.fn(async () => []) },
      leadEvent: {
        findMany: jest.fn(async () => [
          {
            leadId: 'traspaso',
            detail: {
              motivo: 'dato que falta',
              resumen: 'Quiere un terreno con riego.',
              pregunta: '¿Hay riego?',
            },
          },
        ]),
      },
      leadCaptureSettings: {
        findFirst: jest.fn(async () => ({
          chatwootBaseUrl: 'https://chat.example.com/',
          chatwootAccountId: 2,
        })),
      },
    };
    const service = new LeadsService(
      prisma as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    return { service, prisma };
  };

  it('separa pendientes de contestados y pone primero el mensaje más reciente', async () => {
    const { service } = makeQueue([
      row('antiguo'),
      row('contestado', { lastAgentAt: at('10:30') }),
      row('reciente', { lastClientAt: at('11:00'), burstStartAt: at('11:00') }),
    ]);
    const res = await service.humanQueue({});
    expect(res.pending.map((i) => i.id)).toEqual(['reciente', 'antiguo']);
    expect(res.answered.map((i) => i.id)).toEqual(['contestado']);
    expect([res.pendingCount, res.answeredCount]).toEqual([2, 1]);
    expect(res.pending[0]).toMatchObject({
      waitingSince: at('11:00'),
      clientMessage: '¿Tiene escrituras?',
      chatwootUrl: 'https://chat.example.com/app/accounts/2/conversations/7',
    });
  });

  it('un traspaso sin contestar sale pendiente con el asistente activo, su motivo y la pregunta', async () => {
    const { service } = makeQueue([
      row('traspaso', { paused: false, lastHandoffAt: at('10:01') }),
    ]);
    const res = await service.humanQueue({});
    expect(res.pending[0]).toMatchObject({
      botPaused: false,
      handoff: {
        reason: 'dato que falta',
        summary: 'Quiere un terreno con riego.',
        question: '¿Hay riego?',
      },
    });
  });

  it('un traspaso ya resuelto en Chatwoot, con el asistente activo, no aparece', async () => {
    const { service } = makeQueue([
      row('resuelto', {
        paused: false,
        lastHandoffAt: at('10:01'),
        lastClientAt: null,
      }),
    ]);
    const res = await service.humanQueue({});
    expect([res.pendingCount, res.answeredCount]).toEqual([0, 0]);
  });

  it('respeta los filtros: solo cuenta los leads que cumplen la búsqueda', async () => {
    const { service, prisma } = makeQueue([row('a'), row('b')], ['b']);
    const res = await service.humanQueue({ assignedUserId: 'none' });
    expect(res.pending.map((i) => i.id)).toEqual(['b']);
    expect(res.pendingCount).toBe(1);
    expect(prisma.lead.findMany.mock.calls[0][0].where).toEqual({
      AND: [{ assignedUserId: null }, { id: { in: ['a', 'b'] } }],
    });
  });

  it('la lista marca "asesor" también cuando la pausa está en la conversación', async () => {
    const { service } = makeQueue([], ['con-asesor', 'con-bot']);
    const { items } = await service.list({});
    expect(items.map((i) => i.botPaused)).toEqual([true, false]);
    expect(items[0]).not.toHaveProperty('conversations');
  });

  it('marca los que llevan más de 2 h quietos, contestados o no, y filtra por ellos', async () => {
    const quiet = {
      leadId: 'contestado',
      stage: LeadStage.CONTACTADO,
      firstContactAt: at('08:00'),
      firstResponseAt: at('08:01'),
      followupsStopped: false,
      lastDirection: 'OUT',
      lastMessageAt: at('10:30'),
      lastResolved: false,
      clientWrote: true,
      appointmentAt: null,
    };
    const { service, prisma } = makeQueue(
      [row('contestado', { lastAgentAt: at('10:30') })],
      ['contestado'],
      [quiet],
    );
    const attention = { kind: 'RETOMAR', since: at('10:30') };
    const queue = await service.humanQueue({});
    expect(queue.answered[0]).toMatchObject({ attention });
    expect(queue.attentionCount).toBe(1);

    prisma.lead.findMany.mockClear();
    const { items } = await service.list({ unattended: 'true' });
    expect(items[0]).toMatchObject({ attention, unattended: true });
    expect(prisma.lead.findMany.mock.calls[0][0].where).toEqual({
      id: { in: ['contestado'] },
    });
  });

  it('la lista dice qué asesor lleva el chat: el de Chatwoot o, si no hay, el del lead', async () => {
    const { service } = makeQueue([], ['con-asesor', 'linea', 'sin-nombre']);
    const { items } = await service.list({});
    expect(items.map((i) => i.advisorName)).toEqual(['María', 'Bryan', null]);
  });
});
