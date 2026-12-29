import { AgentCallbackService } from './agent-callback.service';

const claims = {
  sub: 'conversation' as const,
  lid: 'lead-1',
  cid: 'conv-1',
  mids: ['m1'],
  iat: 0,
  exp: 0,
};
const ec = (iso: string) => new Date(`${iso}-05:00`);
/** Martes en horario de atención. */
const TUESDAY_10 = ec('2026-12-29T10:00:00');

const makeWorld = (
  over: {
    lead?: Record<string, unknown>;
    settings?: Record<string, unknown> | null;
    promised?: { createdAt: Date; detail: unknown } | null;
    done?: { createdAt: Date } | null;
    delivered?: boolean;
    whatsapp?: boolean;
    admins?: { phone: string | null }[];
    due?: { id: string }[];
    claimed?: number;
  } = {},
) => {
  const prisma = {
    lead: {
      update: jest.fn(async () => ({})),
      updateMany: jest.fn(async () => ({ count: over.claimed ?? 1 })),
      findMany: jest.fn(async () => over.due ?? []),
      findUnique: jest.fn(async () => ({
        id: 'lead-1',
        refCode: 'WA-1',
        firstName: 'Ana',
        lastName: 'Pérez',
        phone: null,
        assignedUserId: 'user-1',
        assignedUser: { phone: '0991111111' },
        client: null,
        identity: { kind: 'PHONE', externalId: '+593987654321' },
        property: { code: 'C-1' },
        ...over.lead,
      })),
    },
    leadCaptureSettings: {
      findFirst: jest.fn(async () =>
        over.settings === undefined
          ? { visitHours: null, nonWorkingDays: [] }
          : over.settings,
      ),
    },
    leadEvent: {
      findFirst: jest.fn(async ({ where }: { where: { type: string } }) =>
        where.type === 'llamada_hecha'
          ? (over.done ?? null)
          : (over.promised ?? null),
      ),
    },
    user: { findMany: jest.fn(async () => over.admins ?? []) },
  };
  const core = {
    notifyOwnerOrAdmins: jest.fn(async () => over.delivered ?? true),
    addEvent: jest.fn(async () => ({})),
  };
  const notices = {
    send: jest.fn(async (_phone: string, _text: string) => ({
      ok: over.whatsapp ?? true,
    })),
  };
  const service = new AgentCallbackService(
    prisma as never,
    core as never,
    notices as never,
  );
  return { service, prisma, core, notices };
};

describe('AgentCallbackService.request', () => {
  it('en horario: avisa por la plataforma, promete unos 15 minutos y deja el WhatsApp para 5 minutos antes', async () => {
    const { service, prisma, core, notices } = makeWorld();
    const res = await service.request(
      claims,
      'quiere saber del crédito',
      TUESDAY_10,
    );
    expect(res).toMatchObject({ ok: true, cuando: 'en unos 15 minutos' });
    expect(core.notifyOwnerOrAdmins).toHaveBeenCalledWith(
      'user-1',
      'Llamar a un cliente',
      expect.stringContaining('+593987654321'),
      expect.anything(),
      { push: true },
    );
    expect(notices.send).not.toHaveBeenCalled();
    expect(prisma.lead.update).toHaveBeenCalledWith({
      where: { id: 'lead-1' },
      data: { callReminderAt: ec('2026-12-29T10:10:00') },
    });
    expect(core.addEvent).toHaveBeenCalledWith(
      'lead-1',
      'llamada_prometida',
      {
        para: ec('2026-12-29T10:15:00').toISOString(),
        motivo: 'quiere saber del crédito',
        propiedad: 'C-1',
      },
      'bot',
    );
  });

  it('de noche, en feriado o en domingo ofrece el siguiente momento de atención', async () => {
    const holiday = {
      visitHours: null,
      nonWorkingDays: [new Date('2026-12-30T00:00:00Z')],
    };
    const cases: [Date, Record<string, unknown> | undefined, string, string][] =
      [
        [
          ec('2026-12-29T21:00:00'),
          undefined,
          'mañana en la mañana',
          '2026-12-30T09:00:00',
        ],
        [
          ec('2026-12-29T06:00:00'),
          undefined,
          'hoy en la mañana',
          '2026-12-29T09:00:00',
        ],
        [
          ec('2026-12-30T10:00:00'),
          holiday,
          'mañana en la mañana',
          '2026-12-31T09:00:00',
        ],
        [
          ec('2027-01-03T10:00:00'),
          undefined,
          'mañana en la mañana',
          '2027-01-04T09:00:00',
        ],
      ];
    for (const [now, settings, cuando, para] of cases) {
      const { service, core } = makeWorld({ settings });
      const res = await service.request(claims, 'pide una llamada', now);
      expect(res).toMatchObject({ ok: true, cuando });
      expect(core.addEvent).toHaveBeenCalledWith(
        'lead-1',
        'llamada_prometida',
        expect.objectContaining({ para: ec(para).toISOString() }),
        'bot',
      );
    }
  });

  it('por Messenger o Instagram sin número: lo pide antes y no avisa a nadie', async () => {
    const { service, core, notices } = makeWorld({
      lead: { identity: { kind: 'MESSENGER', externalId: '123' } },
    });
    const res = await service.request(claims, 'pide una llamada', TUESDAY_10);
    expect(res).toMatchObject({ ok: false, falta: 'telefono_whatsapp' });
    expect(core.notifyOwnerOrAdmins).not.toHaveBeenCalled();
    expect(notices.send).not.toHaveBeenCalled();
    expect(core.addEvent).not.toHaveBeenCalled();
  });

  it('si el aviso no llega a nadie no se promete la llamada', async () => {
    const { service, prisma, core } = makeWorld({ delivered: false });
    const res = await service.request(claims, 'pide una llamada', TUESDAY_10);
    expect(res.ok).toBe(false);
    expect(res.nota).toContain('pasar_a_vendedor');
    expect(core.addEvent).not.toHaveBeenCalled();
    expect(prisma.lead.update).not.toHaveBeenCalled();
  });

  it('si faltan menos de 5 minutos para abrir, el WhatsApp sale enseguida', async () => {
    const now = ec('2026-12-29T08:57:00');
    const { service, prisma } = makeWorld();
    await service.request(claims, 'pide una llamada', now);
    expect(prisma.lead.update).toHaveBeenCalledWith({
      where: { id: 'lead-1' },
      data: { callReminderAt: now },
    });
  });

  it('ya hay una llamada en camino: no repite el aviso y mantiene lo prometido', async () => {
    const { service, core, notices } = makeWorld({
      promised: {
        createdAt: ec('2026-12-29T09:55:00'),
        detail: { para: ec('2026-12-29T10:10:00').toISOString() },
      },
    });
    const res = await service.request(claims, 'insiste', TUESDAY_10);
    expect(res.ok).toBe(true);
    expect(res.nota).toContain('Ya');
    expect(notices.send).not.toHaveBeenCalled();
    expect(core.addEvent).not.toHaveBeenCalled();
  });

  it('la llamada prometida no se hizo: se insiste al asesor sin prometer otra hora', async () => {
    const { service, core, prisma } = makeWorld({
      promised: {
        createdAt: ec('2026-12-29T09:00:00'),
        detail: { para: ec('2026-12-29T09:15:00').toISOString() },
      },
    });
    const res = await service.request(claims, 'sigue esperando', TUESDAY_10);
    expect(res).toMatchObject({ ok: true });
    expect(res.cuando).toBeUndefined();
    // Ya va tarde: el WhatsApp no espera.
    expect(prisma.lead.update).toHaveBeenCalledWith({
      where: { id: 'lead-1' },
      data: { callReminderAt: TUESDAY_10 },
    });
    expect(core.addEvent).toHaveBeenCalledTimes(1);
  });

  it('si el asesor ya llamó, una nueva petición es una llamada nueva', async () => {
    const { service } = makeWorld({
      promised: {
        createdAt: ec('2026-12-29T09:00:00'),
        detail: { para: ec('2026-12-29T09:15:00').toISOString() },
      },
      done: { createdAt: ec('2026-12-29T09:10:00') },
    });
    expect(await service.request(claims, 'otra', TUESDAY_10)).toMatchObject({
      ok: true,
      cuando: 'en unos 15 minutos',
    });
  });
});

describe('AgentCallbackService.sendCallReminders', () => {
  const NOW = ec('2026-12-29T10:10:00');
  const promised = {
    createdAt: TUESDAY_10,
    detail: {
      para: ec('2026-12-29T10:15:00').toISOString(),
      motivo: 'quiere saber del crédito',
    },
  };
  const due = [{ id: 'lead-1' }];

  it('5 minutos antes: WhatsApp al asesor con el cliente, su número, la hora y el motivo', async () => {
    const { service, prisma, notices, core } = makeWorld({ due, promised });
    await service.sendCallReminders(NOW);
    expect(prisma.lead.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { callReminderAt: { lte: NOW } } }),
    );
    expect(notices.send).toHaveBeenCalledTimes(1);
    const [phone, text] = notices.send.mock.calls[0];
    expect(phone).toBe('+593991111111');
    expect(text).toContain('en 5 minutos');
    expect(text).toContain('hoy a las 10:15');
    expect(text).toContain('Ana Pérez');
    expect(text).toContain('+593987654321');
    expect(text).toContain('quiere saber del crédito');
    expect(core.notifyOwnerOrAdmins).not.toHaveBeenCalled();
  });

  it('si la hora ya pasó, le dice que llame ahora', async () => {
    const { service, notices } = makeWorld({ due, promised });
    await service.sendCallReminders(ec('2026-12-29T10:40:00'));
    expect(notices.send.mock.calls[0][1]).toContain('ahora');
  });

  it('si ya le llamó, no se le escribe', async () => {
    const { service, notices } = makeWorld({
      due,
      promised,
      done: { createdAt: ec('2026-12-29T10:05:00') },
    });
    await service.sendCallReminders(NOW);
    expect(notices.send).not.toHaveBeenCalled();
  });

  it('si otro proceso ya lo tomó, no se repite', async () => {
    const { service, notices } = makeWorld({ due, promised, claimed: 0 });
    await service.sendCallReminders(NOW);
    expect(notices.send).not.toHaveBeenCalled();
  });

  it('lead sin asesor: va a los administradores activos', async () => {
    const { service, notices } = makeWorld({
      due,
      promised,
      lead: { assignedUserId: null, assignedUser: null },
      admins: [{ phone: '0992222222' }, { phone: null }],
    });
    await service.sendCallReminders(NOW);
    expect(notices.send.mock.calls.map((c) => c[0])).toEqual(['+593992222222']);
  });

  it('si el WhatsApp no sale (o no tiene número), se le recuerda por la plataforma', async () => {
    for (const over of [
      { whatsapp: false },
      { lead: { assignedUser: { phone: null } } },
    ]) {
      const { service, core } = makeWorld({ due, promised, ...over });
      await service.sendCallReminders(NOW);
      expect(core.notifyOwnerOrAdmins).toHaveBeenCalledWith(
        'user-1',
        expect.stringContaining('en 5 minutos'),
        expect.stringContaining('+593987654321'),
        expect.anything(),
        { push: true },
      );
    }
  });
});
