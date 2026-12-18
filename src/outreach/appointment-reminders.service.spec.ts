import { IdentityKind, LeadChannel, PropertyType, WhatsappLineCode } from '@prisma/client';
import { AppointmentRemindersService, resolveReminderLine } from './appointment-reminders.service';

const ec = (iso: string) => new Date(`${iso}-05:00`);
const MAPS = 'https://maps.app.goo.gl/abc123';

// Visita: jueves 12/11/2026 10:00, agendada el lunes. Con 60 min, el recordatorio se abre a las 09:00.
const NOW = ec('2026-11-12T09:05:00');

const baseAppt = (over: Record<string, unknown> = {}) => ({
  id: 'appt-1',
  leadId: 'lead-1',
  channel: LeadChannel.WHATSAPP_CLOUD,
  startsAt: ec('2026-11-12T10:00:00'),
  createdAt: ec('2026-11-09T12:00:00'),
  reminderSent: false,
  property: { code: 'COD-123', propertyType: PropertyType.Terreno, locationUrl: MAPS, city: { name: 'Gualaceo' } },
  client: null,
  lead: {
    id: 'lead-1',
    firstName: 'Juan',
    contactPreferences: null,
    identity: { kind: IdentityKind.PHONE, externalId: '+593991234567', displayName: 'Juan P' },
  },
  ...over,
});

interface WorldOpts {
  settings?: Record<string, unknown>;
  n8n?: unknown;
  blacklisted?: boolean;
  evolution?: unknown;
  lastConversationChannel?: LeadChannel | null;
  lines?: Partial<Record<WhatsappLineCode, unknown>>;
}

const makeWorld = (appts: Record<string, unknown>[], opts: WorldOpts = {}) => {
  const claimed = new Set<string>();
  const prisma = {
    leadCaptureSettings: {
      findFirst: jest.fn(async () => ({
        remindersEnabled: true,
        reminderMinutesBefore: 60,
        reminderOtherChannelsLine: null,
        reminderTemplateName: 'recordatorio_visita_ubicacion',
        ...opts.settings,
      })),
    },
    appointment: {
      findMany: jest.fn(async () => appts),
      // claim atómico: solo la primera vez por cita; release lo libera
      updateMany: jest.fn(async ({ where, data }: { where: { id: string }; data: { reminderSent: boolean } }) => {
        if (data.reminderSent === false) {
          claimed.delete(where.id);
          return { count: 1 };
        }
        if (claimed.has(where.id)) return { count: 0 };
        claimed.add(where.id);
        return { count: 1 };
      }),
      update: jest.fn(async () => ({})),
    },
    conversation: {
      findFirst: jest.fn(async () => (opts.lastConversationChannel ? { channel: opts.lastConversationChannel } : null)),
    },
  };
  const n8n = { call: jest.fn(async () => opts.n8n ?? { ok: true, data: { ok: true, messageId: 'wamid.1' } }) };
  const core = { addEvent: jest.fn(async () => ({})) };
  const guard = { isBlacklisted: jest.fn(async () => !!opts.blacklisted) };
  const redis = { set: jest.fn(async () => 'OK'), del: jest.fn(async () => 1) };
  const config = { get: () => 'true' };
  const lines = {
    byCode: jest.fn(async (code: WhatsappLineCode) =>
      code in (opts.lines ?? {})
        ? opts.lines![code]
        : { code, isActive: true, evolutionInstance: code === WhatsappLineCode.ASESOR ? 'asesor' : code === WhatsappLineCode.ADMIN ? 'admin' : null },
    ),
  };
  const evolution = { sendText: jest.fn(async () => opts.evolution ?? { ok: true, messageId: 'EVO1' }) };
  const evolutionProcessor = { registerOutbound: jest.fn(async () => ({ registered: true })) };
  const service = new AppointmentRemindersService(
    config as never,
    prisma as never,
    n8n as never,
    core as never,
    guard as never,
    redis as never,
    lines as never,
    evolution as never,
    evolutionProcessor as never,
  );
  return { service, prisma, n8n, core, guard, evolution, evolutionProcessor, lines };
};

describe('resolveReminderLine', () => {
  it('WhatsApp por la misma línea; los demás canales usan la elegida por el admin', () => {
    expect(resolveReminderLine(LeadChannel.WHATSAPP_ASESOR, null)).toBe(WhatsappLineCode.ASESOR);
    expect(resolveReminderLine(LeadChannel.WHATSAPP_CLOUD, WhatsappLineCode.ASESOR)).toBe(WhatsappLineCode.EMPRESA);
    expect(resolveReminderLine(LeadChannel.INSTAGRAM, null)).toBeNull();
    expect(resolveReminderLine(LeadChannel.MESSENGER, WhatsappLineCode.ADMIN)).toBeNull(); // Polo no atiende clientes
    expect(resolveReminderLine(null, WhatsappLineCode.EMPRESA)).toBe(WhatsappLineCode.EMPRESA);
    expect(resolveReminderLine(null, null)).toBeNull();
    // El admin puede forzar la línea también para las citas de WhatsApp
    expect(resolveReminderLine(LeadChannel.WHATSAPP_CLOUD, null, WhatsappLineCode.ASESOR)).toBe(WhatsappLineCode.ASESOR);
    expect(resolveReminderLine(LeadChannel.WHATSAPP_ASESOR, null, WhatsappLineCode.EMPRESA)).toBe(WhatsappLineCode.EMPRESA);
    expect(resolveReminderLine(LeadChannel.WHATSAPP_ASESOR, null, WhatsappLineCode.ADMIN)).toBe(WhatsappLineCode.ASESOR);
  });
});

describe('AppointmentRemindersService (recordatorio único)', () => {
  it('línea EMPRESA: plantilla por Cloud API con nombre, destino, cuándo, link de Maps y botones', async () => {
    const w = makeWorld([baseAppt()]);
    await expect(w.service.run(NOW)).resolves.toEqual({ sent: 1, failed: 0, skipped: 0 });
    expect(w.n8n.call).toHaveBeenCalledWith(
      'bre-40-recordatorio-cita',
      expect.objectContaining({
        to: '593991234567',
        templateName: 'recordatorio_visita_ubicacion',
        bodyParams: ['Juan', 'al terreno en Gualaceo', 'hoy a las 10:00', MAPS],
        buttonPayloads: ['cita:appt-1:ok', 'cita:appt-1:cambiar'],
      }),
      30_000,
    );
    expect(w.evolution.sendText).not.toHaveBeenCalled();
    expect(w.prisma.appointment.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ reminderAt: expect.any(Date), reminderVia: WhatsappLineCode.EMPRESA }) }),
    );
    expect(w.core.addEvent).toHaveBeenCalledWith(
      'lead-1',
      'recordatorio',
      expect.objectContaining({ linea: 'EMPRESA', ok: true, texto: expect.stringContaining(MAPS) }),
      'sistema',
    );
  });

  it('línea EMPRESA sin link de Maps: la variable lleva el texto de respaldo', async () => {
    const w = makeWorld([baseAppt({ property: { code: 'COD-1', propertyType: PropertyType.Terreno, locationUrl: '  ', city: { name: 'Gualaceo' } } })]);
    await w.service.run(NOW);
    expect(w.n8n.call).toHaveBeenCalledWith(
      'bre-40-recordatorio-cita',
      expect.objectContaining({ bodyParams: ['Juan', 'al terreno en Gualaceo', 'hoy a las 10:00', 'se la compartimos por este chat'] }),
      30_000,
    );
  });

  it('línea ASESOR: texto libre por Evolution con el link, y lo registra como mensaje del bot (sin pausarlo)', async () => {
    const w = makeWorld([baseAppt({ channel: LeadChannel.WHATSAPP_ASESOR })]);
    await expect(w.service.run(NOW)).resolves.toEqual({ sent: 1, failed: 0, skipped: 0 });
    expect(w.n8n.call).not.toHaveBeenCalled();
    expect(w.evolution.sendText).toHaveBeenCalledWith(
      'asesor',
      '+593991234567',
      `Buenos días Juan, le recordamos su visita al terreno en Gualaceo hoy a las 10:00. Esta es la ubicación: ${MAPS}. Cualquier novedad, me escribe por aquí.`,
    );
    expect(w.evolutionProcessor.registerOutbound).toHaveBeenCalledWith(
      expect.objectContaining({ instance: 'asesor', messageId: 'EVO1', senderType: 'BOT', phone: '+593991234567' }),
    );
    expect(w.prisma.appointment.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ reminderVia: WhatsappLineCode.ASESOR }) }),
    );
  });

  it('Instagram con la línea desactivada (por defecto): se omite como canal_sin_linea', async () => {
    const w = makeWorld([baseAppt({ channel: LeadChannel.INSTAGRAM })]);
    await expect(w.service.run(NOW)).resolves.toEqual({ sent: 0, failed: 0, skipped: 1 });
    expect(w.n8n.call).not.toHaveBeenCalled();
    expect(w.evolution.sendText).not.toHaveBeenCalled();
    expect(w.core.addEvent).toHaveBeenCalledWith('lead-1', 'recordatorio', expect.objectContaining({ omitido: 'canal_sin_linea' }), 'sistema');
  });

  it('Messenger con la línea elegida: ASESOR por Evolution, EMPRESA por plantilla', async () => {
    const asesor = makeWorld([baseAppt({ channel: LeadChannel.MESSENGER })], { settings: { reminderOtherChannelsLine: WhatsappLineCode.ASESOR } });
    await asesor.service.run(NOW);
    expect(asesor.evolution.sendText).toHaveBeenCalledWith('asesor', '+593991234567', expect.any(String));

    const empresa = makeWorld([baseAppt({ channel: LeadChannel.MESSENGER })], { settings: { reminderOtherChannelsLine: WhatsappLineCode.EMPRESA } });
    await empresa.service.run(NOW);
    expect(empresa.n8n.call).toHaveBeenCalledTimes(1);
  });

  it('cita de WhatsApp con la línea forzada por el admin: la cita de EMPRESA sale por ASESOR', async () => {
    const w = makeWorld([baseAppt({ channel: LeadChannel.WHATSAPP_CLOUD })], { settings: { reminderWhatsappLine: WhatsappLineCode.ASESOR } });
    await w.service.run(NOW);
    expect(w.n8n.call).not.toHaveBeenCalled();
    expect(w.evolution.sendText).toHaveBeenCalledWith('asesor', '+593991234567', expect.any(String));
  });

  it('cita manual sin canal: usa el canal de la última conversación del lead', async () => {
    const viaAsesor = makeWorld([baseAppt({ channel: null })], { lastConversationChannel: LeadChannel.WHATSAPP_ASESOR });
    await viaAsesor.service.run(NOW);
    expect(viaAsesor.evolution.sendText).toHaveBeenCalledTimes(1);

    const none = makeWorld([baseAppt({ channel: null })], { lastConversationChannel: null });
    await expect(none.service.run(NOW)).resolves.toMatchObject({ skipped: 1 });
  });

  it('respeta el adelanto configurado: con 30 min, a las 09:05 todavía espera', async () => {
    const w = makeWorld([baseAppt()], { settings: { reminderMinutesBefore: 30 } });
    await expect(w.service.run(NOW)).resolves.toEqual({ sent: 0, failed: 0, skipped: 0 });
    await expect(w.service.run(ec('2026-11-12T09:30:00'))).resolves.toMatchObject({ sent: 1 });
  });

  it('no envía dos veces el recordatorio (dos pasadas seguidas)', async () => {
    const w = makeWorld([baseAppt()]);
    await w.service.run(NOW);
    await w.service.run(ec('2026-11-12T09:10:00'));
    expect(w.n8n.call).toHaveBeenCalledTimes(1);
  });

  it('apagado en Configuración: no hace nada', async () => {
    const w = makeWorld([baseAppt()], { settings: { remindersEnabled: false } });
    await w.service.run(NOW);
    expect(w.prisma.appointment.findMany).not.toHaveBeenCalled();
    expect(w.n8n.call).not.toHaveBeenCalled();
  });

  it('agendada dentro de la ventana: se omite (el cliente la acaba de pedir)', async () => {
    const w = makeWorld([baseAppt({ createdAt: ec('2026-11-12T09:15:00') })]);
    await expect(w.service.run(NOW)).resolves.toEqual({ sent: 0, failed: 0, skipped: 1 });
    expect(w.n8n.call).not.toHaveBeenCalled();
  });

  it('sin teléfono o en lista negra: se omite y queda registrado', async () => {
    const noPhone = makeWorld([baseAppt({ lead: { id: 'lead-1', firstName: 'Ana', contactPreferences: null, identity: { kind: IdentityKind.INSTAGRAM_IGSID, externalId: 'ig1', displayName: null } } })]);
    await expect(noPhone.service.run(NOW)).resolves.toMatchObject({ sent: 0, skipped: 1 });
    expect(noPhone.core.addEvent).toHaveBeenCalledWith('lead-1', 'recordatorio', expect.objectContaining({ omitido: 'sin_telefono' }), 'sistema');

    const black = makeWorld([baseAppt()], { blacklisted: true });
    await expect(black.service.run(NOW)).resolves.toMatchObject({ sent: 0, skipped: 1 });
    expect(black.n8n.call).not.toHaveBeenCalled();
  });

  it('si Meta rechaza (plantilla), guarda el error y no reintenta', async () => {
    const w = makeWorld([baseAppt()], { n8n: { ok: true, data: { ok: false, error: '132001 · template does not exist' } } });
    await expect(w.service.run(NOW)).resolves.toMatchObject({ failed: 1 });
    expect(w.prisma.appointment.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { reminderError: '132001 · template does not exist' } }),
    );
    await w.service.run(ec('2026-11-12T09:10:00'));
    expect(w.n8n.call).toHaveBeenCalledTimes(1);
  });

  it('si Evolution falla, guarda el error y reintenta en el siguiente ciclo mientras siga la ventana', async () => {
    const w = makeWorld([baseAppt({ channel: LeadChannel.WHATSAPP_ASESOR })], { evolution: { ok: false, error: 'Evolution respondió 500' } });
    await expect(w.service.run(NOW)).resolves.toMatchObject({ failed: 1 });
    expect(w.prisma.appointment.update).toHaveBeenCalledWith(expect.objectContaining({ data: { reminderError: 'Evolution respondió 500' } }));
    await w.service.run(ec('2026-11-12T09:10:00'));
    expect(w.evolution.sendText).toHaveBeenCalledTimes(2);
    expect(w.evolutionProcessor.registerOutbound).not.toHaveBeenCalled();
  });

  it('línea ASESOR inactiva o sin instancia: falla con un motivo claro', async () => {
    const w = makeWorld([baseAppt({ channel: LeadChannel.WHATSAPP_ASESOR })], { lines: { ASESOR: { code: 'ASESOR', isActive: false, evolutionInstance: 'asesor' } } });
    await expect(w.service.run(NOW)).resolves.toMatchObject({ failed: 1 });
    expect(w.prisma.appointment.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { reminderError: expect.stringContaining('ASESOR') } }),
    );
  });

  it('usa el teléfono del cliente si lo hay y el primer nombre', async () => {
    const w = makeWorld([baseAppt({ client: { firstName: 'Juan Carlos', phone: '0987654321', contactPreferences: null } })]);
    await w.service.run(NOW);
    expect(w.n8n.call).toHaveBeenCalledWith(
      'bre-40-recordatorio-cita',
      expect.objectContaining({ to: '593987654321', bodyParams: ['Juan', 'al terreno en Gualaceo', 'hoy a las 10:00', MAPS] }),
      30_000,
    );
  });
});
