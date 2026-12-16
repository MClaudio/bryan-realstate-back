import { AppointmentStatus, IdentityKind } from '@prisma/client';
import { AppointmentAdvisorNoticesService } from './appointment-advisor-notices.service';

const NOW = new Date('2026-11-30T13:00:00Z'); // 08:00 en Ecuador

const appt = (over: Record<string, unknown> = {}) => ({
  id: 'a1',
  status: AppointmentStatus.AGENDADA,
  startsAt: new Date('2026-11-30T14:00:00Z'),
  endsAt: new Date('2026-11-30T14:40:00Z'),
  notes: null,
  assignedUserId: 'u1',
  assignedNoticeAt: null,
  advisorReminderAt: null,
  advisorNoticeError: null,
  assignedUser: { id: 'u1', firstName: 'Ana', lastName: 'Pérez', phone: '0991234567' },
  property: { code: '01', propertyType: 'Terreno', address: 'Vicente Peña Reyes', locationUrl: 'https://maps.app.goo.gl/x', city: { name: 'Gualaceo' } },
  client: null,
  lead: { id: 'l1', refCode: 'FB-1', firstName: 'Claudio', lastName: null, phone: '+593978781341', identity: { kind: IdentityKind.MESSENGER_PSID, externalId: 'psid' }, client: null },
  ...over,
});

function setup(rows: Record<string, ReturnType<typeof appt>>, opts: { sendOk?: boolean; adminLine?: boolean } = {}) {
  const db = new Map(Object.entries(rows));
  const prisma = {
    appointment: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => db.get(where.id) ?? null),
      findMany: jest.fn(async ({ where }: { where: Record<string, unknown> }) =>
        [...db.values()]
          .filter((r) => ('advisorReminderAt' in where ? r.advisorReminderAt === null && r.startsAt.getTime() - NOW.getTime() <= 40 * 60_000 : r.assignedNoticeAt === null))
          .filter((r) => r.startsAt > NOW && r.assignedUserId)
          .map((r) => ({ id: r.id })),
      ),
      // Reclamo condicionado (como en Postgres): solo si el campo sigue vacío.
      updateMany: jest.fn(async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        const r = db.get(where.id as string);
        const field = Object.keys(data)[0] as keyof typeof r;
        if (!r || r[field] !== null) return { count: 0 };
        db.set(r.id, { ...r, ...data });
        return { count: 1 };
      }),
      update: jest.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const r = { ...db.get(where.id)!, ...data };
        db.set(where.id, r);
        return r;
      }),
    },
  };
  const evolution = {
    sendText: jest.fn(async (_instance: string, _phone: string, _text: string) =>
      opts.sendOk === false ? { ok: false, error: 'Evolution respondió 500' } : { ok: true },
    ),
  };
  const lines = { byCode: jest.fn(async () => (opts.adminLine === false ? null : { isActive: true, evolutionInstance: 'admin' })) };
  const notifications = { createForUser: jest.fn(async () => ({})) };
  const service = new AppointmentAdvisorNoticesService(prisma as never, evolution as never, lines as never, notifications as never);
  return { service, db, evolution, notifications };
}

describe('AppointmentAdvisorNoticesService', () => {
  it('asignación: WhatsApp por la línea ADMIN al número del agente + notificación con push', async () => {
    const { service, db, evolution, notifications } = setup({ a1: appt() });
    await expect(service.noticeAssigned('a1', { inApp: true }, NOW)).resolves.toBe('sent');
    expect(evolution.sendText).toHaveBeenCalledWith('admin', '+593991234567', expect.stringContaining('Te asignaron una visita'));
    expect(evolution.sendText.mock.calls[0][2]).toContain('Claudio · +593978781341');
    expect(notifications.createForUser).toHaveBeenCalledWith(expect.objectContaining({ userId: 'u1', push: true, entityType: 'appointment' }));
    expect(db.get('a1')!.assignedNoticeAt).toEqual(NOW);
  });

  it('asignación sin número: se avisa en la plataforma y queda el motivo, sin WhatsApp', async () => {
    const { service, db, evolution, notifications } = setup({ a1: appt({ assignedUser: { id: 'u1', firstName: 'Ana', lastName: '', phone: null } }) });
    await expect(service.noticeAssigned('a1', { inApp: true }, NOW)).resolves.toBe('no_phone');
    expect(evolution.sendText).not.toHaveBeenCalled();
    expect(JSON.stringify(notifications.createForUser.mock.calls[0])).toContain('número de WhatsApp');
    expect(db.get('a1')!.advisorNoticeError).toContain('no tiene número');
  });

  it('Evolution falla: libera el aviso para reintentarlo, y el reintento no repite la notificación de la plataforma', async () => {
    const { service, db, notifications } = setup({ a1: appt() }, { sendOk: false });
    await expect(service.noticeAssigned('a1', { inApp: true }, NOW)).resolves.toBe('failed');
    expect(db.get('a1')).toMatchObject({ assignedNoticeAt: null, advisorNoticeError: 'Evolution respondió 500' });
    await service.sendDue(NOW);
    expect(notifications.createForUser).toHaveBeenCalledTimes(1);
  });

  it('sin línea ADMIN: no envía y queda el motivo', async () => {
    const { service, db } = setup({ a1: appt() }, { adminLine: false });
    await expect(service.noticeAssigned('a1', { inApp: false }, NOW)).resolves.toBe('failed');
    expect(db.get('a1')!.advisorNoticeError).toContain('línea ADMIN');
  });

  it('recordatorio de 40 min: se envía dentro de la ventana y una sola vez', async () => {
    const soon = appt({ startsAt: new Date(NOW.getTime() + 38 * 60_000), assignedNoticeAt: NOW });
    const later = appt({ id: 'a2', startsAt: new Date(NOW.getTime() + 90 * 60_000), assignedNoticeAt: NOW });
    const { service, evolution } = setup({ a1: soon, a2: later });
    await expect(service.sendDue(NOW)).resolves.toEqual({ reminders: 1, notices: 0 });
    expect(evolution.sendText).toHaveBeenCalledWith('admin', '+593991234567', expect.stringContaining('Visita en 38 minutos'));
    await expect(service.sendDue(NOW)).resolves.toEqual({ reminders: 0, notices: 0 });
    expect(evolution.sendText).toHaveBeenCalledTimes(1);
  });

  it('no avisa citas canceladas ni sin agente', async () => {
    const { service, evolution } = setup({ a1: appt({ status: AppointmentStatus.CANCELADA }), a2: appt({ id: 'a2', assignedUserId: null, assignedUser: null }) });
    await expect(service.noticeAssigned('a1', { inApp: true }, NOW)).resolves.toBe('skipped');
    await expect(service.noticeAssigned('a2', { inApp: true }, NOW)).resolves.toBe('skipped');
    expect(evolution.sendText).not.toHaveBeenCalled();
  });
});
