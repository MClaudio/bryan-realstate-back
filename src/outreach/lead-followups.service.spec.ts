import { AlertsPreference, IdentityKind, MessageDirection, PropertyStatus, PropertyType } from '@prisma/client';
import { LeadFollowupsService } from './lead-followups.service';

const ec = (iso: string) => new Date(`${iso}-05:00`);
const NOW = ec('2026-11-10T10:00:00'); // martes 10:00

const baseLead = (over: Record<string, unknown> = {}) => ({
  id: 'lead-1',
  firstName: 'Ana',
  lastName: 'Pérez',
  botPaused: false,
  assignedUserId: 'user-1',
  contactPreferences: null,
  identity: { kind: IdentityKind.PHONE, externalId: '+593991234567', displayName: 'Ana' },
  client: null,
  property: { code: 'COD-123', propertyType: PropertyType.Terreno, isPublic: true, status: PropertyStatus.Nuevo, deletedAt: null, city: { name: 'Paute' } },
  ...over,
});

const makeWorld = (
  leads: Record<string, unknown>[],
  opts: {
    settings?: Record<string, unknown>;
    lastDirection?: MessageDirection | null;
    done?: number;
    upcoming?: number;
    blacklisted?: boolean;
    quality?: string;
  } = {},
) => {
  const prisma = {
    leadCaptureSettings: {
      findFirst: jest.fn(async () => ({
        followupsEnabled: true,
        followupAfterDays: 3,
        followupMax: 2,
        followupTemplateName: 'seguimiento_interes',
        alertsSendHours: null,
        nonWorkingDays: [],
        ...opts.settings,
      })),
    },
    integrationStatus: {
      findMany: jest.fn(async () => (opts.quality ? [{ source: 'WHATSAPP', meta: { whatsappQuality: opts.quality } }] : [])),
    },
    lead: { findMany: jest.fn(async () => leads), update: jest.fn(async () => ({})) },
    message: {
      findFirst: jest.fn(async ({ where }: { where: { direction?: MessageDirection } }) => {
        if (where.direction === MessageDirection.IN) return { sentAt: ec('2026-11-05T10:00:00') };
        const d = opts.lastDirection === undefined ? MessageDirection.OUT : opts.lastDirection;
        return d ? { direction: d } : null;
      }),
    },
    leadEvent: { count: jest.fn(async () => opts.done ?? 0) },
    appointment: { count: jest.fn(async () => opts.upcoming ?? 0) },
  };
  const n8n = { call: jest.fn(async () => ({ ok: true, data: { ok: true, messageId: 'wamid.9' } })) };
  const core = { addEvent: jest.fn(async () => ({})), notifyOwnerOrAdmins: jest.fn(async () => undefined) };
  const guard = { isBlacklisted: jest.fn(async () => !!opts.blacklisted) };
  const redis = { set: jest.fn(async () => 'OK'), del: jest.fn(async () => 1) };
  const service = new LeadFollowupsService({ get: () => 'true' } as never, prisma as never, n8n as never, core as never, guard as never, redis as never);
  return { service, prisma, n8n, core };
};

describe('LeadFollowupsService (BRE-43)', () => {
  it('lead frío al que le respondimos: envía la plantilla con su nombre y la propiedad', async () => {
    const w = makeWorld([baseLead()]);
    await expect(w.service.run(NOW)).resolves.toMatchObject({ sent: 1 });
    expect(w.prisma.lead.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ stage: 'INTERESADO', followupsStopped: false, lastMessageAt: { lte: ec('2026-11-07T10:00:00') } }) }),
    );
    expect(w.n8n.call).toHaveBeenCalledWith(
      'bre-43-seguimiento-lead',
      expect.objectContaining({
        to: '593991234567',
        templateName: 'seguimiento_interes',
        bodyParams: ['Ana', 'el terreno COD-123 en Paute'],
        buttonPayloads: ['seguimiento:lead-1:info', 'seguimiento:lead-1:no', 'seguimiento:lead-1:baja'],
      }),
      30_000,
    );
    expect(w.core.addEvent).toHaveBeenCalledWith('lead-1', 'seguimiento', expect.objectContaining({ numero: 1, ok: true }), 'sistema');
  });

  it('apagado, fuera de horario o con la calidad del número baja: no envía', async () => {
    for (const w of [
      makeWorld([baseLead()], { settings: { followupsEnabled: false } }),
      makeWorld([baseLead()], { quality: 'YELLOW' }),
    ]) {
      await w.service.run(NOW);
      expect(w.n8n.call).not.toHaveBeenCalled();
    }
    const night = makeWorld([baseLead()]);
    await night.service.run(ec('2026-11-10T22:00:00'));
    expect(night.prisma.lead.findMany).not.toHaveBeenCalled();
  });

  it('si el cliente escribió último (sin responder) no es frío', async () => {
    const w = makeWorld([baseLead()], { lastDirection: MessageDirection.IN });
    await expect(w.service.run(NOW)).resolves.toMatchObject({ sent: 0, sin_responder: 1 });
    expect(w.n8n.call).not.toHaveBeenCalled();
  });

  it('respeta el máximo de seguimientos y las visitas pendientes', async () => {
    const max = makeWorld([baseLead()], { done: 2 });
    await expect(max.service.run(NOW)).resolves.toMatchObject({ maximo: 1, sent: 0 });
    const appt = makeWorld([baseLead()], { upcoming: 1 });
    await expect(appt.service.run(NOW)).resolves.toMatchObject({ cita_pendiente: 1, sent: 0 });
  });

  it('no escribe a quien pidió no recibir avisos ni a la lista negra', async () => {
    const out = makeWorld([baseLead({ client: { firstName: 'Ana', phone: '0991234567', alertsPreference: AlertsPreference.OPTED_OUT, contactPreferences: null } })]);
    await expect(out.service.run(NOW)).resolves.toMatchObject({ opted_out: 1, sent: 0 });
    const black = makeWorld([baseLead()], { blacklisted: true });
    await expect(black.service.run(NOW)).resolves.toMatchObject({ blacklist: 1, sent: 0 });
  });

  it('respeta las restricciones del cliente (prueba en la próxima hora, sin marcarlo)', async () => {
    const w = makeWorld([baseLead({ contactPreferences: { no_contact_windows: [{ days: [2], from: '08:00', to: '12:00' }] } })]);
    await expect(w.service.run(NOW)).resolves.toMatchObject({ restriccion_cliente: 1, sent: 0 });
    expect(w.prisma.lead.update).not.toHaveBeenCalled();
  });

  it('lo atiende un asesor (bot pausado): se avisa al asesor, no al cliente', async () => {
    const w = makeWorld([baseLead({ botPaused: true })]);
    await expect(w.service.run(NOW)).resolves.toMatchObject({ asesor: 1, sent: 0 });
    expect(w.n8n.call).not.toHaveBeenCalled();
    expect(w.core.notifyOwnerOrAdmins).toHaveBeenCalledWith('user-1', 'Lead sin actividad', expect.stringContaining('Ana Pérez no escribe hace 3 días (COD-123)'), expect.anything());
  });

  it('propiedad vendida: el seguimiento no la nombra', async () => {
    const w = makeWorld([baseLead({ property: { code: 'COD-9', propertyType: PropertyType.Casa, isPublic: true, status: PropertyStatus.Vendido, deletedAt: null, city: null } })]);
    await w.service.run(NOW);
    expect(w.n8n.call).toHaveBeenCalledWith('bre-43-seguimiento-lead', expect.objectContaining({ bodyParams: ['Ana', 'encontrar tu propiedad'] }), 30_000);
  });
});
