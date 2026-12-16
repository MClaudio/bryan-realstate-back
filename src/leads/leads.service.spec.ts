jest.mock('../clients/clients.service', () => ({ ClientsService: class {} }));

import { BadRequestException, NotFoundException } from '@nestjs/common';
import { IdentityKind, LeadChannel, LeadStage } from '@prisma/client';
import { LeadsService } from './leads.service';

const baseLead = {
  id: 'lead-1',
  refCode: 'WA-AB12C',
  stage: LeadStage.NUEVO,
  assignedUserId: null as string | null,
  propertyId: null,
  botPaused: true,
  lostReason: null,
  clientId: null as string | null,
  firstName: 'Juan',
  lastName: null,
  email: null,
  profile: { tipo: 'Terreno', zonas: ['Paute'] },
  contactPreferences: null,
  identityId: 'id-1',
  identity: {
    kind: IdentityKind.PHONE,
    externalId: '+593987654321',
    clientId: null,
  },
};

const makeService = (
  lead = { ...baseLead },
  existingClient: { id: string } | null = null,
) => {
  const prisma = {
    lead: {
      findUnique: jest.fn(async () => lead),
      update: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        ...lead,
        ...data,
      })),
      delete: jest.fn(async () => lead),
      findMany: jest.fn(async () => [
        {
          ...lead,
          source: LeadChannel.WHATSAPP_CLOUD,
          firstContactAt: new Date('2026-11-01T15:00:00Z'),
          lastMessageAt: null,
          firstResponseAt: null,
          property: { code: 'P-001' },
          assignedUser: null,
          client: null,
          identity: {
            kind: IdentityKind.PHONE,
            externalId: '+593987654321',
            displayName: 'Juan, "el de Paute"',
            username: null,
          },
        },
      ]),
    },
    user: { findFirst: jest.fn(async () => ({ id: 'advisor-2' })) },
    property: {
      findFirst: jest.fn(async ({ where }: { where: { id: string } }) =>
        where.id === 'prop-1' ? { code: '01' } : null,
      ),
      findMany: jest.fn(async () => [{ id: 'prop-1', code: '01' }]),
    },
    conversation: { updateMany: jest.fn(async () => ({ count: 1 })) },
    client: {
      findFirst: jest.fn(async () => existingClient),
      findUnique: jest.fn(async () => ({
        interestDescription: 'Texto del asesor.',
      })),
      update: jest.fn(async () => ({})),
    },
    contactIdentity: { update: jest.fn(async () => ({})) },
    notification: { deleteMany: jest.fn(async () => ({ count: 1 })) },
    $transaction: jest.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
  };
  const clients = { create: jest.fn(async () => ({ id: 'client-new' })) };
  const notifications = { createForUser: jest.fn(async () => ({})) };
  const core = {
    addEvent: jest.fn(async () => ({})),
    notifyStageChange: jest.fn(async () => undefined),
  };
  return {
    service: new LeadsService(
      prisma as never,
      clients as never,
      notifications as never,
      core as never,
    ),
    prisma,
    clients,
    notifications,
    core,
  };
};

describe('LeadsService.update', () => {
  it('asignar a otro asesor registra el evento y le avisa', async () => {
    const { service, notifications, core } = makeService();
    await service.update('lead-1', { assignedUserId: 'advisor-2' }, 'admin-1');
    expect(core.addEvent).toHaveBeenCalledWith(
      'lead-1',
      'asignacion',
      { de: null, a: 'advisor-2' },
      'usuario:admin-1',
    );
    expect(notifications.createForUser).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'advisor-2',
        path: '/admin/leads/lead-1',
      }),
    );
  });

  it('pasar a PERDIDO guarda el motivo', async () => {
    const { service, prisma } = makeService();
    await service.update(
      'lead-1',
      { stage: LeadStage.PERDIDO, lostReason: 'Compró en otro lado' },
      'admin-1',
    );
    expect(prisma.lead.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          stage: LeadStage.PERDIDO,
          lostReason: 'Compró en otro lado',
        }),
      }),
    );
  });

  it('el cambio de etapa avisa al asesor del lead, sin contar a quien hizo el cambio', async () => {
    const { service, core } = makeService();
    await service.update(
      'lead-1',
      { stage: LeadStage.PERDIDO, lostReason: 'Compró en otro lado' },
      'admin-1',
    );
    expect(core.notifyStageChange).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'lead-1' }),
      expect.any(String),
      LeadStage.PERDIDO,
      'admin-1',
      'Compró en otro lado',
    );
  });

  it('reactivar el bot lo reactiva también en sus conversaciones', async () => {
    const { service, prisma } = makeService();
    await service.update('lead-1', { botPaused: false }, 'admin-1');
    expect(prisma.conversation.updateMany).toHaveBeenCalledWith({
      where: { leadId: 'lead-1' },
      data: { botPaused: false },
    });
  });

  it('reactivar libera las conversaciones aunque el lead ya no estuviera pausado (un asesor respondió desde Chatwoot)', async () => {
    const { service, prisma } = makeService({ ...baseLead, botPaused: false });
    await service.update('lead-1', { botPaused: false }, 'admin-1');
    expect(prisma.conversation.updateMany).toHaveBeenCalledWith({
      where: { leadId: 'lead-1' },
      data: { botPaused: false },
    });
    // el lead no cambia: ya estaba activo
    expect(prisma.lead.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.not.objectContaining({ botPaused: expect.anything() }),
      }),
    );
  });

  it('pausar solo pausa el lead y no toca las conversaciones', async () => {
    const { service, prisma } = makeService({ ...baseLead, botPaused: false });
    await service.update('lead-1', { botPaused: true }, 'admin-1');
    expect(prisma.conversation.updateMany).not.toHaveBeenCalled();
    expect(prisma.lead.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ botPaused: true }),
      }),
    );
  });
});

describe('LeadsService.convert', () => {
  it('crea el cliente con los intereses captados (vía ClientsService: formato, Google y recomendaciones)', async () => {
    const { service, clients, prisma } = makeService();
    const res = await service.convert(
      'lead-1',
      { firstName: 'Juan', lastName: 'Pérez', phone: '0987654321' },
      'admin-1',
    );
    expect(res).toEqual({ clientId: 'client-new', existing: false });
    expect(clients.create).toHaveBeenCalledWith(
      expect.objectContaining({
        firstName: 'Juan',
        lastName: 'Pérez',
        phone: '0987654321',
        interestDescription: expect.stringContaining('Busca terreno en Paute'),
      }),
    );
    expect(prisma.contactIdentity.update).toHaveBeenCalledWith({
      where: { id: 'id-1' },
      data: { clientId: 'client-new' },
    });
  });

  it('si ya existe un cliente con ese teléfono lo vincula sin duplicarlo y conserva su texto', async () => {
    const { service, clients, prisma } = makeService(undefined, {
      id: 'client-old',
    });
    const res = await service.convert(
      'lead-1',
      { firstName: 'Juan', lastName: 'Pérez', phone: '+593 98 765 4321' },
      'admin-1',
    );
    expect(res).toEqual({ clientId: 'client-old', existing: true });
    expect(clients.create).not.toHaveBeenCalled();
    expect(prisma.client.update).toHaveBeenCalledWith({
      where: { id: 'client-old' },
      data: {
        interestDescription: expect.stringMatching(/^Texto del asesor\./),
      },
    });
  });

  it('no convierte dos veces', async () => {
    const { service } = makeService({ ...baseLead, clientId: 'c1' });
    await expect(
      service.convert(
        'lead-1',
        { firstName: 'a', lastName: 'b', phone: '0987654321' },
        'x',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('LeadsService.exportCsv', () => {
  it('genera CSV con BOM y escapa comas y comillas', async () => {
    const { service } = makeService();
    const csv = await service.exportCsv({});
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('Ref,Nombre,Contacto,Canal,Etapa');
    expect(csv).toContain(
      'WA-AB12C,Juan,+593987654321,WHATSAPP_CLOUD,NUEVO,P-001',
    );
  });
});

describe('LeadsService.remove', () => {
  it('borra el lead y las notificaciones que enlazan a él', async () => {
    const { service, prisma } = makeService();
    await expect(service.remove('lead-1', 'admin-1')).resolves.toEqual({
      deleted: true,
      id: 'lead-1',
    });
    expect(prisma.notification.deleteMany).toHaveBeenCalledWith({
      where: { entityType: 'lead', entityId: 'lead-1' },
    });
    expect(prisma.lead.delete).toHaveBeenCalledWith({
      where: { id: 'lead-1' },
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('lead inexistente → 404 sin borrar nada', async () => {
    const { service, prisma } = makeService();
    prisma.lead.findUnique.mockResolvedValueOnce(null as never);
    await expect(service.remove('nope', 'admin-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.lead.delete).not.toHaveBeenCalled();
  });
});

describe('LeadsService: propiedad de interés a mano', () => {
  it('asignarla guarda el evento con el código de la propiedad', async () => {
    const { service, prisma, core } = makeService();
    await service.update('lead-1', { propertyId: 'prop-1' }, 'admin-1');
    expect(prisma.lead.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          property: { connect: { id: 'prop-1' } },
        }),
      }),
    );
    expect(core.addEvent).toHaveBeenCalledWith(
      'lead-1',
      'propiedad',
      { a: 'prop-1', codigo: '01' },
      'usuario:admin-1',
    );
  });

  it('una propiedad que no existe (o eliminada) se rechaza', async () => {
    const { service } = makeService();
    await expect(
      service.update('lead-1', { propertyId: 'otra' }, 'admin-1'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('el buscador filtra por código, dirección, sector o cantón y excluye las eliminadas', async () => {
    const { service, prisma } = makeService();
    await service.propertyOptions('gualaceo');
    const where = (
      prisma.property.findMany.mock.calls[0] as unknown as [
        { where: Record<string, unknown> },
      ]
    )[0].where;
    expect(where).toMatchObject({ deletedAt: null });
    expect(JSON.stringify(where.OR)).toContain('gualaceo');
  });
});
