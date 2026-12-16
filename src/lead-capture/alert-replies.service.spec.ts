import { AlertsPreference, LeadChannel, LeadStage, PropertyAlertStatus } from '@prisma/client';
import { AlertRepliesService } from './alert-replies.service';

const lead = { id: 'lead-1', propertyId: null, clientId: null, stage: LeadStage.NUEVO } as never;

const makeWorld = (alert: Record<string, unknown> | null = {}) => {
  const prisma = {
    propertyAlert: {
      findFirst: jest.fn(async () =>
        alert === null
          ? null
          : {
              id: 'alert-1',
              clientId: 'client-1',
              propertyId: 'prop-1',
              status: PropertyAlertStatus.SENT,
              repliedAt: null,
              client: { id: 'client-1', phone: '0991234567' },
              property: { id: 'prop-1', code: 'P-001' },
              ...alert,
            },
      ),
      update: jest.fn(async () => ({})),
    },
    client: { update: jest.fn(async () => ({})) },
    recommendationFeedback: { findFirst: jest.fn(async () => null), create: jest.fn(async () => ({})) },
    lead: { update: jest.fn(async () => ({})) },
  };
  const core = { addEvent: jest.fn(async () => ({})) };
  const service = new AlertRepliesService(prisma as never, core as never);
  const reply = (content: string, leadCreated = false) =>
    service.onIncoming({ phone: '+593991234567', content, lead, leadCreated, messageId: 'cw:1' });
  return { service, prisma, core, reply };
};

describe('AlertRepliesService (respuestas a avisos de nuevas propiedades)', () => {
  it('botón "No deseo recibir avisos": el cliente queda OPTED_OUT con evidencia', async () => {
    const w = makeWorld();
    await expect(w.reply('No deseo recibir avisos')).resolves.toMatchObject({ kind: 'opt_out' });
    expect(w.prisma.client.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ alertsPreference: AlertsPreference.OPTED_OUT, alertsPreferenceSource: 'boton_plantilla' }),
      }),
    );
    expect(w.prisma.propertyAlert.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: PropertyAlertStatus.DECLINED }) }));
  });

  it('texto "ya no me avisen" también da de baja', async () => {
    const w = makeWorld();
    await expect(w.reply('Gracias, pero ya no me avisen por favor')).resolves.toMatchObject({ kind: 'opt_out' });
  });

  it('"No me interesa": DECLINED y "no me gusta" para el recomendador, sin dar de baja', async () => {
    const w = makeWorld();
    await expect(w.reply('No me interesa')).resolves.toMatchObject({ kind: 'declined' });
    expect(w.prisma.client.update).not.toHaveBeenCalled();
    expect(w.prisma.recommendationFeedback.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ rating: 'dislike', propertyId: 'prop-1', clientId: 'client-1' }) }),
    );
  });

  it('"Quiero más info": REPLIED, el lead toma la propiedad, pasa a INTERESADO y origen ALERTA si es nuevo', async () => {
    const w = makeWorld();
    await expect(w.reply('Quiero más info', true)).resolves.toMatchObject({ kind: 'replied', propertyId: 'prop-1' });
    expect(w.prisma.propertyAlert.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: PropertyAlertStatus.REPLIED }) }));
    expect(w.prisma.lead.update).toHaveBeenCalledWith({
      where: { id: 'lead-1' },
      data: {
        property: { connect: { id: 'prop-1' } },
        source: LeadChannel.ALERTA,
        stage: LeadStage.INTERESADO,
        client: { connect: { id: 'client-1' } },
      },
    });
  });

  it('sin aviso reciente: no hace nada', async () => {
    const w = makeWorld(null);
    await expect(w.reply('Hola')).resolves.toBeNull();
  });

  it('el teléfono del cliente no coincide exactamente: no hace nada', async () => {
    const w = makeWorld({ client: { id: 'client-1', phone: '+51991234567' } });
    await expect(w.reply('Quiero más info')).resolves.toBeNull();
  });
});
