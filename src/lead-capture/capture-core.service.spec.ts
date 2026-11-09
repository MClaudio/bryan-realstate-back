import { IdentityKind, LeadChannel } from '@prisma/client';
import { CaptureCoreService } from './capture-core.service';

const identity = { id: 'id-phone', kind: IdentityKind.PHONE, externalId: '+593987654321', clientId: 'client-1' } as never;

const makeCore = (opts: { refLead?: Record<string, unknown> | null; open?: Record<string, unknown> | null }) => {
  const prisma = {
    lead: {
      findUnique: jest.fn(async () => opts.refLead ?? null),
      findFirst: jest.fn(async () => opts.open ?? null),
      update: jest.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => ({ id: where.id, ...data })),
    },
    leadEvent: { create: jest.fn(async () => ({})) },
  };
  return { core: new CaptureCoreService(prisma as never, {} as never), prisma };
};

describe('CaptureCoreService.linkByRefCode', () => {
  it('quien comentó en TikTok y escribe por WhatsApp con el código: el lead pasa a su teléfono', async () => {
    const { core, prisma } = makeCore({ refLead: { id: 'lead-tk', identityId: 'id-tiktok', clientId: null } });
    const lead = await core.linkByRefCode(identity, 'TK-AB12C', LeadChannel.WHATSAPP_CLOUD);
    expect(lead).toMatchObject({ id: 'lead-tk', identityId: 'id-phone', clientId: 'client-1' });
    expect(prisma.leadEvent.create).toHaveBeenCalled();
  });

  it('si ya tiene un lead abierto: le copia la propiedad del código y sigue con el suyo', async () => {
    const { core, prisma } = makeCore({
      refLead: { id: 'lead-tk', identityId: 'id-tiktok', propertyId: 'prop-1', socialPostId: 'post-1' },
      open: { id: 'lead-wa', propertyId: null, socialPostId: null },
    });
    await expect(core.linkByRefCode(identity, 'TK-AB12C', LeadChannel.WHATSAPP_CLOUD)).resolves.toBeNull();
    expect(prisma.lead.update).toHaveBeenCalledWith({ where: { id: 'lead-wa' }, data: { propertyId: 'prop-1', socialPostId: 'post-1' } });
  });

  it('sin código o con un código inexistente no hace nada', async () => {
    const { core } = makeCore({ refLead: null });
    await expect(core.linkByRefCode(identity, null, LeadChannel.WHATSAPP_CLOUD)).resolves.toBeNull();
    await expect(core.linkByRefCode(identity, 'TK-ZZZZZ', LeadChannel.WHATSAPP_CLOUD)).resolves.toBeNull();
  });
});
