import { LeadAttention, leadsNeedingAttention } from './lead-attention';
import {
  ATTENTION_EVENT,
  LeadAttentionAlertsService,
} from './lead-attention-alerts.service';

jest.mock('./lead-attention', () => ({ leadsNeedingAttention: jest.fn() }));

// Miércoles 23/12/2026, 15:00 en Ecuador
const now = new Date('2026-12-23T20:00:00Z');
const ago = (hours: number) => new Date(now.getTime() - hours * 3600_000);

function make(
  due: Record<string, LeadAttention>,
  events: { leadId: string; createdAt: Date }[] = [],
) {
  jest
    .mocked(leadsNeedingAttention)
    .mockResolvedValue(new Map(Object.entries(due)));
  const prisma = {
    leadCaptureSettings: { findFirst: jest.fn(async () => null) },
    leadEvent: { findMany: jest.fn(async () => events) },
    lead: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => ({
        id: where.id,
        assignedUserId: 'u1',
        property: { code: 'TER-1' },
      })),
    },
  };
  const core = {
    notifyOwnerOrAdmins: jest.fn(async () => true),
    addEvent: jest.fn(async () => undefined),
  };
  const service = new LeadAttentionAlertsService(
    {} as never,
    prisma as never,
    core as never,
    { displayName: () => 'Ana' } as never,
    {} as never,
  );
  return { service, core };
}

describe('LeadAttentionAlertsService', () => {
  beforeEach(() => jest.clearAllMocks());

  it('avisa al asesor con push y lo deja registrado', async () => {
    const { service, core } = make({ l1: { kind: 'RETOMAR', since: ago(3) } });
    expect(await service.run(now)).toBe(1);
    expect(core.notifyOwnerOrAdmins).toHaveBeenCalledWith(
      'u1',
      'Lead sin movimiento',
      'Ana no ha vuelto a escribir desde hace 3 h (TER-1). Escríbele para retomar su interés.',
      expect.objectContaining({ id: 'l1' }),
      { push: true },
    );
    expect(core.addEvent).toHaveBeenCalledWith(
      'l1',
      ATTENTION_EVENT,
      { tipo: 'RETOMAR', desde: ago(3).toISOString() },
      'sistema',
    );
  });

  it('un solo aviso por espera, y otro si se movió y volvió a quedarse quieto', async () => {
    const same = make({ l1: { kind: 'RESPONDER', since: ago(5) } }, [
      { leadId: 'l1', createdAt: ago(3) },
    ]);
    expect(await same.service.run(now)).toBe(0);
    const again = make({ l1: { kind: 'RESPONDER', since: ago(2.5) } }, [
      { leadId: 'l1', createdAt: ago(3) },
    ]);
    expect(await again.service.run(now)).toBe(1);
  });

  it('no avisa de lo que lleva muchos días ni fuera del horario de envío', async () => {
    const old = make({ l1: { kind: 'RETOMAR', since: ago(24 * 10) } });
    expect(await old.service.run(now)).toBe(0);
    const night = make({ l1: { kind: 'RESPONDER', since: ago(3) } });
    expect(await night.service.run(new Date('2026-12-24T04:00:00Z'))).toBe(0);
    expect(night.core.notifyOwnerOrAdmins).not.toHaveBeenCalled();
  });

  it('si el aviso no se pudo entregar no se registra, para reintentarlo', async () => {
    const { service, core } = make({
      l1: { kind: 'RESPONDER', since: ago(3) },
    });
    core.notifyOwnerOrAdmins.mockResolvedValue(false);
    expect(await service.run(now)).toBe(0);
    expect(core.addEvent).not.toHaveBeenCalled();
  });
});
