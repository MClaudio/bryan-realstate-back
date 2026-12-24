jest.mock('../clients/clients.service', () => ({ ClientsService: class {} }));

import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { AppointmentStatus, LeadStage, UserType } from '@prisma/client';
import { AppointmentsService } from './appointments.service';

const START = '2026-12-01T14:00:00.000Z';

function world(over: { clash?: Record<string, unknown> | null; existing?: Record<string, unknown>; requesterType?: UserType } = {}) {
  const lead = { id: 'l1', refCode: 'FB-1', firstName: 'Claudio', lastName: null, stage: LeadStage.INTERESADO as LeadStage, clientId: null, propertyId: 'p1', assignedUserId: 'asesor-1' };
  const existing = {
    id: 'a1',
    startsAt: new Date(START),
    endsAt: new Date('2026-12-01T14:40:00.000Z'),
    status: AppointmentStatus.AGENDADA,
    assignedUserId: 'asesor-1',
    googleEventId: 'EV1',
    leadId: 'l1',
    lead,
    ...over.existing,
  };
  const prisma = {
    leadCaptureSettings: { findFirst: jest.fn(async () => ({ visitDurationMin: 40, visitMarginMin: 40, nonWorkingDays: [] })) },
    lead: { findUnique: jest.fn(async () => lead), update: jest.fn(async () => ({})) },
    client: { findUnique: jest.fn(async () => ({ id: 'c1' })) },
    user: {
      findFirst: jest.fn(async () => ({ id: 'u2' })),
      findUnique: jest.fn(async () => ({ type: over.requesterType ?? UserType.ADMIN })),
    },
    appointment: {
      findFirst: jest.fn(async () => over.clash ?? null),
      findUnique: jest.fn(async () => existing),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 'new', ...data })),
      update: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({ ...existing, ...data })),
    },
  };
  const calendar = { deleteEvent: jest.fn(async () => ({ deleted: true })) };
  const core = { addEvent: jest.fn(async () => ({})), notifyStageChange: jest.fn(async () => undefined) };
  const googleSync = { sync: jest.fn(async () => true) };
  const advisorNotices = { noticeAssigned: jest.fn(async () => 'sent') };
  const leadOutcomes = {
    assertCanResolve: jest.fn(async () => undefined),
    // Como el servicio real: mueve la etapa del lead (y avisa él mismo del cambio).
    decide: jest.fn(async (_id: string, result: 'SI' | 'NO') => {
      lead.stage = result === 'SI' ? LeadStage.NEGOCIACION : LeadStage.PERDIDO;
    }),
  };
  const service = new AppointmentsService(prisma as never, calendar as never, core as never, googleSync as never, advisorNotices as never, leadOutcomes as never);
  return { service, prisma, calendar, core, googleSync, advisorNotices, leadOutcomes, lead };
}

describe('AppointmentsService', () => {
  it('cita manual: se guarda primero (pendiente de Google), pasa el lead a Cita agendada y avisa al agente', async () => {
    const { service, prisma, core, googleSync, advisorNotices } = world();
    await service.create({ startsAt: START, leadId: 'l1' }, 'admin-1');
    expect(prisma.appointment.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        createdBy: 'usuario',
        googleSyncPending: true,
        assignedUserId: 'asesor-1', // del lead
        propertyId: 'p1',
        endsAt: new Date('2026-12-01T14:40:00.000Z'), // duración por defecto
      }),
    });
    expect(prisma.lead.update).toHaveBeenCalledWith({ where: { id: 'l1' }, data: { stage: LeadStage.CITA_AGENDADA } });
    expect(core.notifyStageChange).toHaveBeenCalledWith(expect.objectContaining({ id: 'l1' }), LeadStage.INTERESADO, LeadStage.CITA_AGENDADA, 'admin-1', expect.any(String));
    expect(googleSync.sync).toHaveBeenCalledWith('new');
    expect(advisorNotices.noticeAssigned).toHaveBeenCalledWith('new');
  });

  it('choque con otra visita del agente: 409; con force se agenda igual', async () => {
    const clash = { id: 'otra', startsAt: new Date(START), property: { code: '02' } };
    const { service, prisma } = world({ clash });
    await expect(service.create({ startsAt: START, assignedUserId: 'u2' }, 'admin-1')).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.appointment.create).not.toHaveBeenCalled();
    await service.create({ startsAt: START, assignedUserId: 'u2', force: true }, 'admin-1');
    expect(prisma.appointment.create).toHaveBeenCalled();
  });

  it('cambiar de agente: reinicia los avisos, actualiza Google y avisa al nuevo agente', async () => {
    const { service, prisma, googleSync, advisorNotices } = world();
    await service.update('a1', { assignedUserId: 'u2' }, 'admin-1');
    expect(prisma.appointment.update).toHaveBeenCalledWith({
      where: { id: 'a1' },
      data: expect.objectContaining({ assignedUserId: 'u2', assignedNoticeAt: null, advisorReminderAt: null, googleSyncPending: true }),
    });
    expect(googleSync.sync).toHaveBeenCalledWith('a1');
    expect(advisorNotices.noticeAssigned).toHaveBeenCalledWith('a1');
  });

  it('reprogramar: reinicia los recordatorios del cliente y del agente y deja Google pendiente', async () => {
    const { service, prisma, core, advisorNotices } = world();
    await service.update('a1', { startsAt: '2026-12-02T15:00:00.000Z' }, 'admin-1');
    expect(prisma.appointment.update).toHaveBeenCalledWith({
      where: { id: 'a1' },
      data: expect.objectContaining({
        startsAt: new Date('2026-12-02T15:00:00.000Z'),
        endsAt: new Date('2026-12-02T15:40:00.000Z'),
        reminder24hSent: false,
        reminder2hSent: false,
        advisorReminderAt: null,
        googleSyncPending: true,
      }),
    });
    expect(core.addEvent).toHaveBeenCalledWith('l1', 'cita', expect.objectContaining({ reprogramada: expect.any(Date) }), 'usuario:admin-1');
    expect(advisorNotices.noticeAssigned).not.toHaveBeenCalled();
  });

  it('cancelar: borra el evento de Google y no la sincroniza', async () => {
    const { service, calendar, googleSync } = world();
    await service.update('a1', { status: AppointmentStatus.CANCELADA }, 'admin-1');
    expect(calendar.deleteEvent).toHaveBeenCalledWith('EV1');
    expect(googleSync.sync).not.toHaveBeenCalled();
  });

  it('agente vendedor: sus citas nuevas quedan asignadas a él, aunque pida otro agente', async () => {
    const { service, prisma } = world({ requesterType: UserType.SALES_AGENT });
    await service.create({ startsAt: START, leadId: 'l1', assignedUserId: 'u2' }, 'vendedor-1');
    expect(prisma.appointment.create).toHaveBeenCalledWith({ data: expect.objectContaining({ assignedUserId: 'vendedor-1' }) });
  });

  it('agente vendedor: no puede cambiar el agente que atiende, pero sí el resto de la cita', async () => {
    const { service, prisma } = world({ requesterType: UserType.SALES_AGENT });
    await expect(service.update('a1', { assignedUserId: 'u2' }, 'vendedor-1')).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.appointment.update).not.toHaveBeenCalled();
    await service.update('a1', { assignedUserId: 'asesor-1', notes: 'Llevar llaves' }, 'vendedor-1');
    expect(prisma.appointment.update).toHaveBeenCalled();
  });
});

describe('AppointmentsService.resolve («¿Cómo fue la cita?»)', () => {
  const statusSaved = (prisma: ReturnType<typeof world>['prisma']) => prisma.appointment.update.mock.calls.map(([arg]) => arg.data.status);

  it.each(['SI', 'NO'] as const)('%s: mueve el lead, deja la cita Realizada y no avisa además de "Visita realizada"', async (result) => {
    const { service, prisma, core, leadOutcomes } = world();
    const note = result === 'NO' ? 'Compró en otro lado' : undefined;
    await service.resolve('a1', result, note, 'asesor-1');
    expect(leadOutcomes.decide).toHaveBeenCalledWith('l1', result, note, 'asesor-1');
    expect(statusSaved(prisma)).toEqual([AppointmentStatus.REALIZADA]);
    expect(core.notifyStageChange).not.toHaveBeenCalled();
    expect(prisma.lead.update).not.toHaveBeenCalled();
  });

  it('no vino: cita en No asistió y el lead no cambia', async () => {
    const { service, prisma, leadOutcomes } = world();
    await service.resolve('a1', 'NO_VINO', undefined, 'asesor-1');
    expect(statusSaved(prisma)).toEqual([AppointmentStatus.NO_ASISTIO]);
    expect(leadOutcomes.decide).not.toHaveBeenCalled();
    expect(prisma.lead.update).not.toHaveBeenCalled();
  });

  it('sin lead, o con el lead ya cerrado: solo cambia la cita', async () => {
    const closed = { id: 'l1', stage: LeadStage.GANADO, assignedUserId: null };
    for (const existing of [{ lead: null, leadId: null }, { lead: closed }]) {
      const { service, prisma, leadOutcomes } = world({ existing });
      await service.resolve('a1', 'NO', undefined, 'asesor-1');
      expect(statusSaved(prisma)).toEqual([AppointmentStatus.REALIZADA]);
      expect(leadOutcomes.decide).not.toHaveBeenCalled();
      expect(prisma.lead.update).not.toHaveBeenCalled();
    }
  });

  it('cita ya marcada: 409; todavía sin empezar: 400; sin tocar nada', async () => {
    const done = world({ existing: { status: AppointmentStatus.REALIZADA } });
    await expect(done.service.resolve('a1', 'SI', undefined, 'asesor-1')).rejects.toBeInstanceOf(ConflictException);
    const future = world({ existing: { startsAt: new Date(Date.now() + 3600_000) } });
    await expect(future.service.resolve('a1', 'SI', undefined, 'asesor-1')).rejects.toBeInstanceOf(BadRequestException);
    for (const w of [done, future]) {
      expect(w.leadOutcomes.decide).not.toHaveBeenCalled();
      expect(w.prisma.appointment.update).not.toHaveBeenCalled();
    }
  });

  it('lead de otro asesor: 403 antes de cambiar nada', async () => {
    const { service, prisma, leadOutcomes } = world();
    leadOutcomes.assertCanResolve.mockRejectedValueOnce(new ForbiddenException());
    await expect(service.resolve('a1', 'NO', undefined, 'otro')).rejects.toBeInstanceOf(ForbiddenException);
    expect(leadOutcomes.assertCanResolve).toHaveBeenCalledWith('otro', ['asesor-1', 'asesor-1']);
    expect(leadOutcomes.decide).not.toHaveBeenCalled();
    expect(prisma.appointment.update).not.toHaveBeenCalled();
  });

  it('si el lead no se puede cambiar, la cita sigue pendiente', async () => {
    const { service, prisma, leadOutcomes } = world();
    leadOutcomes.decide.mockRejectedValueOnce(new Error('BD caída'));
    await expect(service.resolve('a1', 'SI', undefined, 'asesor-1')).rejects.toThrow('BD caída');
    expect(prisma.appointment.update).not.toHaveBeenCalled();
  });
});
