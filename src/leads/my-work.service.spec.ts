jest.mock('../clients/clients.service', () => ({ ClientsService: class {} }));

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { AppointmentStatus, LeadStage, UserType } from '@prisma/client';
import { LeadOutcomeService } from './lead-outcome.service';
import { LeadsService } from './leads.service';
import { MyWorkService } from './my-work.service';

const NOW = new Date('2026-12-23T15:00:00Z');
const ago = (hours: number) => new Date(NOW.getTime() - hours * 3600_000);
const identity = {
  displayName: null,
  username: null,
  externalId: '+593900000000',
};

const lead = (
  id: string,
  stage: LeadStage,
  over: Record<string, unknown> = {},
) => ({
  id,
  refCode: `WA-${id}`,
  stage,
  firstName: `Lead ${id}`,
  lastName: null,
  lastMessageAt: ago(200),
  firstContactAt: ago(300),
  identity,
  client: null,
  assignedUser: null,
  property: null,
  appointments: [],
  ...over,
});
const appt = (id: string, endsAt: Date, leadId: string | null) => ({
  id,
  startsAt: new Date(endsAt.getTime() - 40 * 60_000),
  endsAt,
  status: AppointmentStatus.AGENDADA,
  client: null,
  assignedUser: null,
  property: null,
  lead: leadId
    ? {
        id: leadId,
        refCode: `WA-${leadId}`,
        stage: LeadStage.CITA_AGENDADA,
        firstName: 'Ana',
        lastName: null,
        client: null,
        identity,
        assignedUser: null,
      }
    : null,
});

function world(
  over: {
    type?: UserType;
    perms?: string[];
    leads?: unknown[];
    appts?: unknown[];
    pending?: unknown[];
    events?: unknown[];
    /** Llamadas prometidas y hechas, de la más reciente a la más antigua. */
    calls?: unknown[];
  } = {},
) {
  const perms = over.perms ?? ['leads.access', 'appointments.access'];
  const prisma = {
    user: {
      findUnique: jest.fn(async () => ({
        type: over.type ?? UserType.SALES_AGENT,
      })),
    },
    lead: {
      groupBy: jest.fn(async (_args: { where: Record<string, unknown> }) => [
        { stage: LeadStage.NEGOCIACION, _count: { _all: 2 } },
      ]),
      findMany: jest.fn(
        async (_args: { where: Record<string, unknown> }) => over.leads ?? [],
      ),
    },
    leadEvent: {
      findMany: jest.fn(async ({ where }: { where: { type: { in: string[] } } }) =>
        where.type.in.includes('llamada_prometida') ? (over.calls ?? []) : (over.events ?? []),
      ),
    },
    appointment: {
      findMany: jest.fn(
        async (_args: { where: Record<string, unknown> }) => over.appts ?? [],
      ),
    },
  };
  const profiles = {
    userCan: jest.fn(async (_u: string, m: string, a: string) =>
      perms.includes(`${m}.${a}`),
    ),
  };
  const leads = {
    humanQueue: jest.fn(async () => ({ pending: over.pending ?? [] })),
    displayName: LeadsService.prototype.displayName,
  };
  return {
    service: new MyWorkService(
      prisma as never,
      profiles as never,
      leads as never,
    ),
    prisma,
    leads,
  };
}

const chat = (id: string, stage: LeadStage = LeadStage.INTERESADO) => ({
  id,
  refCode: `WA-${id}`,
  stage,
  displayName: 'Pedro',
  property: null,
  assignedUser: null,
  waitingSince: ago(3),
  lastClientAt: ago(3),
  clientMessage: 'Hola',
  handoff: null,
  chatwootUrl: 'https://chat/1',
});

describe('MyWorkService', () => {
  it('asesor: todas las consultas se limitan a lo asignado a él', async () => {
    const { service, prisma, leads } = world();
    expect((await service.overview('u1', NOW)).scope).toBe('own');
    expect(leads.humanQueue).toHaveBeenCalledWith({ assignedUserId: 'u1' });
    expect(prisma.lead.groupBy.mock.calls[0][0].where).toMatchObject({
      assignedUserId: 'u1',
    });
    expect(prisma.lead.findMany.mock.calls[0][0].where).toMatchObject({
      assignedUserId: 'u1',
    });
    expect(prisma.appointment.findMany.mock.calls[0][0].where).toMatchObject({
      OR: [
        { assignedUserId: 'u1' },
        { assignedUserId: null, lead: { assignedUserId: 'u1' } },
      ],
    });
  });

  it('ADMIN: ve lo de todo el equipo', async () => {
    const { service, prisma, leads } = world({ type: UserType.ADMIN });
    expect((await service.overview('admin', NOW)).scope).toBe('team');
    expect(leads.humanQueue).toHaveBeenCalledWith({});
    expect(prisma.lead.findMany.mock.calls[0][0].where).not.toHaveProperty(
      'assignedUserId',
    );
    expect(
      prisma.appointment.findMany.mock.calls[0][0].where,
    ).not.toHaveProperty('OR');
  });

  it('sin acceso a Leads o a Citas, esa parte ni se consulta', async () => {
    const onlyAppts = world({
      perms: ['appointments.access'],
      appts: [appt('a1', ago(1), 'l1')],
    });
    const res = await onlyAppts.service.overview('u1', NOW);
    expect(res.tasks.map((t) => t.kind)).toEqual(['CITA']);
    expect(res.stageCounts).toEqual({});
    expect(onlyAppts.leads.humanQueue).not.toHaveBeenCalled();
    expect(onlyAppts.prisma.lead.findMany).not.toHaveBeenCalled();

    const onlyLeads = world({ perms: ['leads.access'] });
    await onlyLeads.service.overview('u1', NOW);
    expect(onlyLeads.prisma.appointment.findMany).not.toHaveBeenCalled();
  });

  it('separa las citas pasadas de las de hoy y no repite un lead por su etapa', async () => {
    const { service } = world({
      appts: [appt('pasada', ago(1), 'l1'), appt('luego', ago(-2), 'l2')],
      pending: [chat('l3')],
      leads: [
        lead('l1', LeadStage.VISITA_REALIZADA),
        lead('l3', LeadStage.INTERESADO),
        lead('l4', LeadStage.INTERESADO),
      ],
    });
    const res = await service.overview('u1', NOW);
    expect(res.tasks.map((t) => [t.kind, t.leadId])).toEqual([
      ['RESPONDER', 'l3'],
      ['CITA', 'l1'],
      ['SIN_CITA', 'l4'],
    ]);
    expect(res.today.map((t) => t.appointment?.id)).toEqual(['luego']);
  });

  it('un chat pendiente de un lead ya cerrado no aparece', async () => {
    const { service } = world({ pending: [chat('l1', LeadStage.PERDIDO)] });
    expect((await service.overview('u1', NOW)).tasks).toEqual([]);
  });

  it('llamada prometida: va primero, con su hora, hasta que el asesor diga que ya llamó', async () => {
    const due = new Date(NOW.getTime() + 10 * 60_000);
    const lead1 = lead('1', LeadStage.INTERESADO);
    const promised = { leadId: '1', lead: lead1, type: 'llamada_prometida', detail: { para: due.toISOString(), motivo: 'pide que le llamen' }, createdAt: ago(0.1) };
    const pending = world({ leads: [lead1], pending: [chat('2')], calls: [promised] });
    const { tasks } = await pending.service.overview('u1', NOW);
    expect(tasks.map((t) => `${t.kind}:${t.leadId}`)).toEqual(['LLAMAR:1', 'RESPONDER:2']);
    expect(tasks[0]).toMatchObject({ key: 'llamada-1', callAt: due, message: 'pide que le llamen' });

    const called = { leadId: '1', lead: lead1, type: 'llamada_hecha', detail: null, createdAt: ago(0.05) };
    const done = world({ calls: [called, promised] });
    expect((await done.service.overview('u1', NOW)).tasks).toEqual([]);
  });

  it('negociación: siempre en la lista de avance; pregunta solo si lleva 3 días sin respuesta', async () => {
    const property = {
      id: 'p1',
      code: '07',
      address: 'Paute',
      deletedAt: null,
      saleProcess: null,
    };
    const { service } = world({
      leads: [
        lead('viejo', LeadStage.NEGOCIACION, { property }),
        lead('reciente', LeadStage.NEGOCIACION),
      ],
      events: [
        {
          leadId: 'reciente',
          type: 'seguimiento_asesor_manual',
          detail: null,
          createdAt: ago(10),
        },
        {
          leadId: 'viejo',
          type: 'etapa',
          detail: { a: LeadStage.NEGOCIACION },
          createdAt: ago(100),
        },
      ],
    });
    const res = await service.overview('u1', NOW);
    expect(res.negotiations.map((n) => n.leadId).sort()).toEqual([
      'reciente',
      'viejo',
    ]);
    expect(res.tasks).toEqual([
      expect.objectContaining({
        kind: 'NEGOCIACION',
        leadId: 'viejo',
        since: ago(100),
        process: { progress: 0, missing: 'Seña' },
      }),
    ]);
    expect(res.stageCounts).toEqual({ NEGOCIACION: 2 });
  });
});

describe('LeadOutcomeService', () => {
  const make = (
    over: { stage?: LeadStage; type?: UserType; canEdit?: boolean } = {},
  ) => {
    const prisma = {
      lead: {
        findUnique: jest.fn(async () => ({
          stage: over.stage ?? LeadStage.NEGOCIACION,
          assignedUserId: 'u1',
        })),
      },
      user: {
        findUnique: jest.fn(async () => ({
          type: over.type ?? UserType.SALES_AGENT,
        })),
      },
    };
    const profiles = { userCan: jest.fn(async () => over.canEdit ?? false) };
    const core = { addEvent: jest.fn(async () => ({})) };
    const leads = { update: jest.fn(async () => ({})) };
    return {
      service: new LeadOutcomeService(
        prisma as never,
        profiles as never,
        core as never,
        leads as never,
      ),
      core,
      leads,
    };
  };

  it('el asesor del lead lo cierra sin permiso de editar Leads', async () => {
    const { service, leads } = make();
    await service.resolve('l1', 'GANADO', null, 'u1');
    expect(leads.update).toHaveBeenCalledWith(
      'l1',
      { stage: LeadStage.GANADO },
      'u1',
    );
    await service.resolve('l1', 'NO', ' Sin crédito ', 'u1');
    expect(leads.update).toHaveBeenLastCalledWith(
      'l1',
      { stage: LeadStage.PERDIDO, lostReason: 'Sin crédito' },
      'u1',
    );
  });

  it('lead ajeno: 403 salvo ADMIN o quien edita Leads', async () => {
    const other = make();
    await expect(
      other.service.resolve('l1', 'GANADO', null, 'u2'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(other.leads.update).not.toHaveBeenCalled();
    for (const over of [{ type: UserType.ADMIN }, { canEdit: true }]) {
      const { service, leads } = make(over);
      await service.resolve('l1', 'GANADO', null, 'u2');
      expect(leads.update).toHaveBeenCalled();
    }
  });

  it('"sigue" guarda un seguimiento propio y no toca la etapa', async () => {
    const { service, core, leads } = make();
    await service.resolve('l1', 'SIGUE', 'Espera al banco', 'u1');
    expect(core.addEvent).toHaveBeenCalledWith(
      'l1',
      'seguimiento_asesor_manual',
      { etapa: LeadStage.NEGOCIACION, nota: 'Espera al banco' },
      'usuario:u1',
    );
    expect(leads.update).not.toHaveBeenCalled();
  });

  it('"ya le llamé" cierra la llamada pendiente; en un lead ajeno, 403', async () => {
    const { service, core } = make({ stage: LeadStage.INTERESADO });
    await service.called('l1', 'u1');
    expect(core.addEvent).toHaveBeenCalledWith('l1', 'llamada_hecha', {}, 'usuario:u1');
    await expect(service.called('l1', 'u2')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('visita realizada + "ha dicho que sí" pasa a Negociación', async () => {
    const { service, leads } = make({ stage: LeadStage.VISITA_REALIZADA });
    await service.resolve('l1', 'SI', null, 'u1');
    expect(leads.update).toHaveBeenCalledWith(
      'l1',
      { stage: LeadStage.NEGOCIACION },
      'u1',
    );
    await expect(
      service.resolve('l1', 'SI', 'motivo', 'u1'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('si el lead ya cambió de etapa: 409', async () => {
    const { service, leads } = make({ stage: LeadStage.GANADO });
    for (const r of ['SI', 'NO', 'SIGUE', 'GANADO'] as const)
      await expect(service.resolve('l1', r, null, 'u1')).rejects.toBeInstanceOf(
        ConflictException,
      );
    expect(leads.update).not.toHaveBeenCalled();
  });
});
