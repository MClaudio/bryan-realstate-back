import { IdentityKind, PropertyType } from '@prisma/client';
import { AppointmentRemindersService } from './appointment-reminders.service';

const ec = (iso: string) => new Date(`${iso}-05:00`);

const baseAppt = (over: Record<string, unknown> = {}) => ({
  id: 'appt-1',
  leadId: 'lead-1',
  startsAt: ec('2026-11-12T10:00:00'),
  createdAt: ec('2026-11-09T12:00:00'),
  reminder24hSent: false,
  reminder2hSent: false,
  property: { code: 'COD-123', propertyType: PropertyType.Terreno, city: { name: 'Gualaceo' } },
  client: null,
  lead: {
    id: 'lead-1',
    firstName: 'Juan',
    contactPreferences: null,
    identity: { kind: IdentityKind.PHONE, externalId: '+593991234567', displayName: 'Juan P' },
  },
  ...over,
});

const makeWorld = (appts: Record<string, unknown>[], opts: { settings?: Record<string, unknown>; n8n?: unknown; blacklisted?: boolean } = {}) => {
  const claimed = new Set<string>();
  const prisma = {
    leadCaptureSettings: {
      findFirst: jest.fn(async () => ({ remindersEnabled: true, reminder24h: true, reminder2h: true, reminderTemplateName: 'recordatorio_visita', ...opts.settings })),
    },
    appointment: {
      findMany: jest.fn(async () => appts),
      // claim atómico: solo la primera vez por (cita, recordatorio)
      updateMany: jest.fn(async ({ where, data }: { where: { id: string }; data: Record<string, boolean> }) => {
        const key = `${where.id}:${Object.keys(data)[0]}`;
        if (claimed.has(key)) return { count: 0 };
        claimed.add(key);
        return { count: 1 };
      }),
      update: jest.fn(async () => ({})),
    },
  };
  const n8n = { call: jest.fn(async () => opts.n8n ?? { ok: true, data: { ok: true, messageId: 'wamid.1' } }) };
  const core = { addEvent: jest.fn(async () => ({})) };
  const guard = { isBlacklisted: jest.fn(async () => !!opts.blacklisted) };
  const redis = { set: jest.fn(async () => 'OK'), del: jest.fn(async () => 1) };
  const config = { get: () => 'true' };
  const service = new AppointmentRemindersService(config as never, prisma as never, n8n as never, core as never, guard as never, redis as never);
  return { service, prisma, n8n, core, guard };
};

describe('AppointmentRemindersService (BRE-40)', () => {
  it('envía el de 24 h con la plantilla, variables y botones con el id de la cita', async () => {
    const w = makeWorld([baseAppt()]);
    await expect(w.service.run(ec('2026-11-11T10:00:00'))).resolves.toEqual({ sent: 1, failed: 0, skipped: 0 });
    expect(w.n8n.call).toHaveBeenCalledWith(
      'bre-40-recordatorio-cita',
      expect.objectContaining({
        to: '593991234567',
        templateName: 'recordatorio_visita',
        bodyParams: ['Juan', 'al terreno COD-123 en Gualaceo', 'mañana jueves 12 de noviembre a las 10:00'],
        buttonPayloads: ['cita:appt-1:ok', 'cita:appt-1:cambiar'],
      }),
      30_000,
    );
    expect(w.prisma.appointment.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ reminder24hAt: expect.any(Date) }) }));
    expect(w.core.addEvent).toHaveBeenCalledWith('lead-1', 'recordatorio', expect.objectContaining({ tipo: '24h', ok: true, texto: expect.stringContaining('Hola Juan') }), 'sistema');
  });

  it('no envía dos veces el mismo recordatorio (dos pasadas seguidas)', async () => {
    const w = makeWorld([baseAppt()]);
    await w.service.run(ec('2026-11-11T10:00:00'));
    await w.service.run(ec('2026-11-11T10:05:00'));
    expect(w.n8n.call).toHaveBeenCalledTimes(1);
  });

  it('apagado en Configuración: no hace nada', async () => {
    const w = makeWorld([baseAppt()], { settings: { remindersEnabled: false } });
    await w.service.run(ec('2026-11-11T10:00:00'));
    expect(w.prisma.appointment.findMany).not.toHaveBeenCalled();
    expect(w.n8n.call).not.toHaveBeenCalled();
  });

  it('solo el de 2 h activado: el de 24 h no se envía', async () => {
    const w = makeWorld([baseAppt()], { settings: { reminder24h: false } });
    await w.service.run(ec('2026-11-11T10:00:00'));
    expect(w.n8n.call).not.toHaveBeenCalled();
  });

  it('sin teléfono o en lista negra: se omite y queda registrado', async () => {
    const noPhone = makeWorld([baseAppt({ lead: { id: 'lead-1', firstName: 'Ana', contactPreferences: null, identity: { kind: IdentityKind.INSTAGRAM_IGSID, externalId: 'ig1', displayName: null } } })]);
    await expect(noPhone.service.run(ec('2026-11-11T10:00:00'))).resolves.toMatchObject({ sent: 0, skipped: 1 });
    expect(noPhone.core.addEvent).toHaveBeenCalledWith('lead-1', 'recordatorio', expect.objectContaining({ omitido: 'sin_telefono' }), 'sistema');

    const black = makeWorld([baseAppt()], { blacklisted: true });
    await expect(black.service.run(ec('2026-11-11T10:00:00'))).resolves.toMatchObject({ sent: 0, skipped: 1 });
    expect(black.n8n.call).not.toHaveBeenCalled();
  });

  it('si Meta rechaza, guarda el error y no reintenta', async () => {
    const w = makeWorld([baseAppt()], { n8n: { ok: true, data: { ok: false, error: '132001 · template does not exist' } } });
    await expect(w.service.run(ec('2026-11-11T10:00:00'))).resolves.toMatchObject({ failed: 1 });
    expect(w.prisma.appointment.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { reminderError: '24h: 132001 · template does not exist' } }),
    );
    await w.service.run(ec('2026-11-11T10:05:00'));
    expect(w.n8n.call).toHaveBeenCalledTimes(1);
  });

  it('usa el teléfono del cliente si lo hay', async () => {
    const w = makeWorld([baseAppt({ client: { firstName: 'Juan Carlos', phone: '0987654321', contactPreferences: null } })]);
    await w.service.run(ec('2026-11-12T08:00:00'));
    expect(w.n8n.call).toHaveBeenCalledWith('bre-40-recordatorio-cita', expect.objectContaining({ to: '593987654321', bodyParams: ['Juan', 'al terreno COD-123 en Gualaceo', 'hoy a las 10:00'] }), 30_000);
  });
});
