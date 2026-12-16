import { AppointmentStatus, IdentityKind } from '@prisma/client';
import { AppointmentGoogleSyncService, googleErrorText } from './appointment-google-sync.service';

const googleDown = Object.assign(new Error('Request failed'), {
  response: { status: 403, data: { error: { code: 403, message: 'Request had insufficient authentication scopes.', status: 'PERMISSION_DENIED' } } },
});

function setup(appts: Record<string, Record<string, unknown>>) {
  const rows = new Map(Object.entries(appts));
  const prisma = {
    appointment: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => rows.get(where.id) ?? null),
      findMany: jest.fn(async () => [...rows.values()].filter((r) => r.googleSyncPending).map((r) => ({ id: r.id }))),
      update: jest.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const row = { ...rows.get(where.id), ...data };
        rows.set(where.id, row);
        return row;
      }),
    },
  };
  const calendar = { createEvent: jest.fn(), updateEvent: jest.fn() };
  const service = new AppointmentGoogleSyncService(prisma as never, calendar as never);
  return { service, prisma, calendar, rows };
}

const appt = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  googleEventId: null,
  googleSyncPending: true,
  status: AppointmentStatus.AGENDADA,
  startsAt: new Date('2026-12-01T14:00:00Z'),
  endsAt: new Date('2026-12-01T14:40:00Z'),
  lead: { firstName: 'Martín', lastName: null, email: null, identity: { kind: IdentityKind.PHONE, externalId: '+593999999999' }, client: null },
  client: null,
  property: { code: '01', propertyType: 'Terreno', locationUrl: null, city: { name: 'Gualaceo' } },
  ...extra,
});

describe('AppointmentGoogleSyncService', () => {
  it('Google no responde: la cita queda pendiente con el motivo, sin lanzar error', async () => {
    const { service, calendar, rows } = setup({ a1: appt('a1') });
    calendar.createEvent.mockRejectedValue(googleDown);
    await expect(service.sync('a1')).resolves.toBe(false);
    expect(rows.get('a1')).toMatchObject({ googleSyncPending: true, googleEventId: null });
    expect(String(rows.get('a1')!.googleSyncError)).toContain('HTTP 403');
  });

  it('Google responde: crea el evento con la marca de la cita y la deja sincronizada', async () => {
    const { service, calendar, rows } = setup({ a1: appt('a1') });
    calendar.createEvent.mockResolvedValue({ id: 'EV1', htmlLink: null });
    await expect(service.sync('a1')).resolves.toBe(true);
    expect(rows.get('a1')).toMatchObject({ googleEventId: 'EV1', googleSyncPending: false, googleSyncError: null });
    expect(calendar.createEvent.mock.calls[0][0].description).toContain('[cita:a1]');
    expect(calendar.createEvent.mock.calls[0][0].summary).toBe('Visita 01 — Martín');
  });

  it('cita cancelada antes de llegar a Google: no crea evento y deja de estar pendiente', async () => {
    const { service, calendar, rows } = setup({ a1: appt('a1', { status: AppointmentStatus.CANCELADA }) });
    await expect(service.sync('a1')).resolves.toBe(true);
    expect(calendar.createEvent).not.toHaveBeenCalled();
    expect(rows.get('a1')!.googleSyncPending).toBe(false);
  });

  it('sincronización programada: crea las pendientes y corta el lote si Google sigue caído', async () => {
    const ok = setup({ a1: appt('a1'), a2: appt('a2') });
    ok.calendar.createEvent.mockResolvedValueOnce({ id: 'E1' }).mockResolvedValueOnce({ id: 'E2' });
    await expect(ok.service.syncPending()).resolves.toEqual({ synced: 2, pending: 2 });

    const down = setup({ a1: appt('a1'), a2: appt('a2') });
    down.calendar.createEvent.mockRejectedValue(googleDown);
    await expect(down.service.syncPending()).resolves.toEqual({ synced: 0, pending: 2 });
    expect(down.calendar.createEvent).toHaveBeenCalledTimes(1);
  });

  it('googleErrorText: código HTTP y mensaje de la API (objeto) o el mensaje del error', () => {
    expect(googleErrorText(googleDown)).toBe('HTTP 403: Request had insufficient authentication scopes.');
    expect(googleErrorText(new Error('socket hang up'))).toBe('socket hang up');
  });

  it('reprogramada (con evento y pendiente): actualiza el evento en vez de crear otro', async () => {
    const { service, calendar, rows } = setup({ a1: appt('a1', { googleEventId: 'EV1', assignedUser: { firstName: 'Ana', lastName: 'Pérez' }, createdBy: 'usuario' }) });
    calendar.updateEvent.mockResolvedValue({ id: 'EV1' });
    await expect(service.sync('a1')).resolves.toBe(true);
    expect(calendar.createEvent).not.toHaveBeenCalled();
    expect(calendar.updateEvent.mock.calls[0][0]).toBe('EV1');
    expect(calendar.updateEvent.mock.calls[0][1].description).toContain('Atiende: Ana Pérez');
    expect(rows.get('a1')).toMatchObject({ googleEventId: 'EV1', googleSyncPending: false });
  });

  it('el evento ya no existe en Google (borrado a mano): se crea uno nuevo', async () => {
    const { service, calendar, rows } = setup({ a1: appt('a1', { googleEventId: 'EV-borrado' }) });
    calendar.updateEvent.mockRejectedValue(Object.assign(new Error('Not Found'), { code: 404 }));
    calendar.createEvent.mockResolvedValue({ id: 'EV-nuevo' });
    await expect(service.sync('a1')).resolves.toBe(true);
    expect(rows.get('a1')!.googleEventId).toBe('EV-nuevo');
  });
});

