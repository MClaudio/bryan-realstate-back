import { AlertsPreference, AppointmentStatus, LeadStage } from '@prisma/client';
import { OutreachRepliesService } from './outreach-replies.service';

const lead = { id: 'lead-cw', assignedUserId: null } as never;

const makeWorld = (opts: { appt?: Record<string, unknown> | null; followLead?: Record<string, unknown> | null } = {}) => {
  const prisma = {
    appointment: {
      findFirst: jest.fn(async () =>
        opts.appt === null
          ? null
          : {
              id: 'appt-1',
              leadId: 'lead-1',
              startsAt: new Date('2026-11-12T15:00:00Z'),
              confirmedAt: null,
              property: { code: 'COD-123' },
              lead: { id: 'lead-1', assignedUserId: 'user-1', firstName: 'Juan', lastName: 'Pérez' },
              client: null,
              ...opts.appt,
            },
      ),
      update: jest.fn(async () => ({})),
    },
    lead: {
      findUnique: jest.fn(async () => ({ id: 'lead-1' })),
      findFirst: jest.fn(async () =>
        opts.followLead === null
          ? null
          : { id: 'lead-1', clientId: 'client-1', propertyId: 'prop-1', client: { id: 'client-1', phone: '0991234567' }, ...opts.followLead },
      ),
      update: jest.fn(async () => ({})),
    },
    client: { update: jest.fn(async () => ({})) },
    recommendationFeedback: { findFirst: jest.fn(async () => null), create: jest.fn(async () => ({})) },
  };
  const core = { addEvent: jest.fn(async () => ({})), notifyOwnerOrAdmins: jest.fn(async () => undefined), notifyStageChange: jest.fn(async () => undefined) };
  const service = new OutreachRepliesService(prisma as never, core as never);
  const reply = (content: string) => service.onIncoming({ phone: '+593991234567', content, lead, messageId: 'cw:9' });
  return { prisma, core, reply };
};

describe('OutreachRepliesService (botones de recordatorio y seguimiento)', () => {
  it('"Confirmo asistencia": la cita queda CONFIRMADA y se avisa al asesor', async () => {
    const w = makeWorld();
    await expect(w.reply('Confirmo asistencia')).resolves.toEqual({ kind: 'cita_confirmada' });
    expect(w.prisma.appointment.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: AppointmentStatus.CONFIRMADA, confirmedAt: expect.any(Date) }) }),
    );
    expect(w.core.notifyOwnerOrAdmins).toHaveBeenCalledWith('user-1', 'Visita confirmada', expect.stringContaining('Juan Pérez confirmó la visita a COD-123'), expect.anything());
  });

  it('"Necesito reprogramar": marca el pedido y avisa al asesor (no cambia la cita)', async () => {
    const w = makeWorld();
    await expect(w.reply('Necesito reprogramar')).resolves.toEqual({ kind: 'cita_reprogramar' });
    expect(w.prisma.appointment.update).toHaveBeenCalledWith(expect.objectContaining({ data: { rescheduleRequestedAt: expect.any(Date) } }));
    expect(w.core.notifyOwnerOrAdmins).toHaveBeenCalledWith('user-1', 'Piden reprogramar una visita', expect.any(String), expect.anything());
  });

  it('sin recordatorio reciente para ese teléfono: no hace nada (lo atiende el agente)', async () => {
    const w = makeWorld({ appt: null });
    await expect(w.reply('Confirmo asistencia')).resolves.toBeNull();
    expect(w.prisma.appointment.update).not.toHaveBeenCalled();
  });

  it('texto libre no es un botón', async () => {
    const w = makeWorld();
    await expect(w.reply('confirmo, pero llego 10 min tarde')).resolves.toBeNull();
    expect(w.prisma.appointment.findFirst).not.toHaveBeenCalled();
  });

  it('"Ya no me interesa": lead PERDIDO, seguimientos detenidos y "no me gusta" de la propiedad', async () => {
    const w = makeWorld();
    await expect(w.reply('Ya no me interesa')).resolves.toEqual({ kind: 'seguimiento_no' });
    expect(w.prisma.lead.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ stage: LeadStage.PERDIDO, followupsStopped: true }) }),
    );
    expect(w.prisma.recommendationFeedback.create).toHaveBeenCalled();
    expect(w.prisma.client.update).not.toHaveBeenCalled();
  });

  it('"No deseo recibir avisos": cliente OPTED_OUT y sin más seguimientos', async () => {
    const w = makeWorld();
    await expect(w.reply('No deseo recibir avisos')).resolves.toEqual({ kind: 'seguimiento_baja' });
    expect(w.prisma.lead.update).toHaveBeenCalledWith(expect.objectContaining({ data: { followupsStopped: true } }));
    expect(w.prisma.client.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ alertsPreference: AlertsPreference.OPTED_OUT, alertsPreferenceSource: 'boton_plantilla' }) }),
    );
  });

  it('"Sí, cuéntame más": solo registra; el agente continúa la conversación', async () => {
    const w = makeWorld();
    await expect(w.reply('Sí, cuéntame más')).resolves.toEqual({ kind: 'seguimiento_interesado' });
    expect(w.prisma.lead.update).not.toHaveBeenCalled();
    expect(w.core.addEvent).toHaveBeenCalledWith('lead-1', 'seguimiento_respuesta', { respuesta: 'interesado' }, 'cliente');
  });
});
