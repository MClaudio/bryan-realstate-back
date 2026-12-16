jest.mock('../files/files.service', () => ({ FilesService: class {} }));
jest.mock('../recommendations/recommendations-queue.service', () => ({ RecommendationsQueueService: class {} }));

import { AlertTrigger, AlertsPreference, MatchLevel, PropertyAlertStatus, PropertyStatus, PropertyType } from '@prisma/client';
import { PropertyAlertsService } from './property-alerts.service';
import { buildAlertFacts, factsHash } from './alert-message';

const ec = (s: string) => new Date(`${s}-05:00`);

const baseProperty = {
  id: 'prop-1',
  code: 'P-001',
  address: 'Gualaceo',
  propertyType: PropertyType.Terreno,
  status: PropertyStatus.Nuevo,
  isPublic: true,
  deletedAt: null,
  referenceSector: 'Centro',
  landArea: 450,
  constructionArea: null,
  price: 28000,
  hasBasicServices: true,
  basicServices: ['agua', 'luz'],
  publicShortDescription: null,
  alertMessageText: null as string | null,
  alertMessageHash: null as string | null,
  alertsAutoSentAt: null as Date | null,
  advisorId: null,
  city: { name: 'Gualaceo' },
  files: [],
};
const CACHED = 'Acaba de entrar un terreno de 450 m² en Gualaceo, a USD 28.000, con agua y luz. ¿Te gustaría conocerlo?';
baseProperty.alertMessageText = CACHED;
baseProperty.alertMessageHash = factsHash(buildAlertFacts(baseProperty));

const client = (id: string, level: MatchLevel, extra: Record<string, unknown> = {}) => ({
  propertyId: 'prop-1',
  clientId: id,
  level,
  score: level === 'ALTO' ? 90 : level === 'MEDIO' ? 60 : 30,
  explanation: 'coincide',
  client: { id, firstName: `Cliente ${id}`, lastName: 'X', phone: '0991234567', alertsPreference: AlertsPreference.DEFAULT, contactPreferences: null, ...extra },
});

const makeWorld = (opts: { settings?: Record<string, unknown>; property?: Record<string, unknown>; alreadyAlerted?: string[] } = {}) => {
  const property = { ...baseProperty, ...opts.property };
  const upserts: { create: Record<string, unknown> }[] = [];
  const prisma = {
    property: { findUnique: jest.fn(async () => property), update: jest.fn(async () => ({})) },
    leadCaptureSettings: { findFirst: jest.fn(async () => ({ alertsAuto: false, alertsSendHours: null, nonWorkingDays: [], alertsTemplateName: null, ...opts.settings })) },
    propertyMatch: {
      findMany: jest.fn(async () => [
        client('alto-1', MatchLevel.ALTO),
        client('alto-out', MatchLevel.ALTO, { alertsPreference: AlertsPreference.OPTED_OUT }),
        client('alto-nophone', MatchLevel.ALTO, { phone: '123' }),
        client('alto-black', MatchLevel.ALTO, { phone: '0997777777' }),
        client('alto-done', MatchLevel.ALTO),
        client('medio-1', MatchLevel.MEDIO),
        client('bajo-1', MatchLevel.BAJO, { contactPreferences: { allowed_days: [6, 7] } }),
      ]),
    },
    propertyAlert: {
      findMany: jest.fn(async () => (opts.alreadyAlerted ?? ['alto-done']).map((clientId) => ({ clientId }))),
      upsert: jest.fn(async (args: { create: Record<string, unknown> }) => {
        upserts.push(args);
        return { id: `alert-${upserts.length}` };
      }),
    },
    propertyAlertBatch: {
      findFirst: jest.fn(async () => null),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 'batch-1', ...data })),
      update: jest.fn(async () => ({})),
    },
  };
  const guard = { isBlacklisted: jest.fn(async (phone: string) => phone === '+593997777777') };
  const ai = { generate: jest.fn(async () => null) };
  const files = { getPublicUrl: jest.fn() };
  const redis = { set: jest.fn(async () => 'OK'), del: jest.fn(async () => 1) };
  const recommendations = { registerPropertyHook: jest.fn() };
  const service = new PropertyAlertsService(
    { get: () => undefined } as never,
    prisma as never,
    { call: jest.fn() } as never,
    { createForUser: jest.fn() } as never,
    files as never,
    ai as never,
    recommendations as never,
    guard as never,
    redis as never,
  );
  return { service, prisma, upserts, ai, redis };
};

describe('PropertyAlertsService', () => {
  afterEach(() => jest.useRealTimers());

  it('vista previa: ALTO/MEDIO/BAJO elegibles y excluidos con su motivo', async () => {
    const { service } = makeWorld();
    const preview = await service.preview('prop-1');
    expect(preview.groups.ALTO.map((c) => c.clientId)).toEqual(['alto-1']);
    expect(preview.groups.MEDIO.map((c) => c.clientId)).toEqual(['medio-1']);
    expect(preview.groups.BAJO.map((c) => c.clientId)).toEqual(['bajo-1']);
    expect(Object.fromEntries(preview.excluded.map((c) => [c.clientId, c.excludedReason]))).toEqual({
      'alto-out': 'opted_out',
      'alto-nophone': 'sin_telefono',
      'alto-black': 'blacklist',
      'alto-done': 'ya_avisado',
    });
    expect(preview.message.text).toBe(CACHED);
    expect(preview.message.preview).toContain('Hola Cliente 👋');
    // No expone teléfonos completos ni preferencias internas
    expect(JSON.stringify(preview)).not.toContain('0991234567');
  });

  it('propiedad no pública: no permite avisar', async () => {
    const { service } = makeWorld({ property: { isPublic: false } });
    await expect(service.preview('prop-1')).rejects.toThrow('Pública');
  });

  it('rechaza un texto editado con un precio que no está en la ficha', async () => {
    const { service } = makeWorld();
    await expect(
      service.send('prop-1', { messageText: 'Terreno en Gualaceo a USD 19.000, ¡una ganga! ¿Te interesa?', clientIds: ['alto-1'] }, 'u1', AlertTrigger.MANUAL),
    ).rejects.toThrow('no se puede enviar');
  });

  it('envía solo a los seleccionados elegibles; un OPTED_OUT forzado queda SKIPPED', async () => {
    jest.useFakeTimers({ now: ec('2026-11-10T10:00:00') });
    const { service, upserts } = makeWorld();
    const res = await service.send('prop-1', { messageText: CACHED, clientIds: ['alto-1', 'medio-1', 'alto-out', 'alto-done'] }, 'u1', AlertTrigger.MANUAL);
    expect(res).toMatchObject({ total: 2, skipped: 1, immediate: true });
    const scheduled = upserts.filter((u) => u.create.status === PropertyAlertStatus.SCHEDULED).map((u) => u.create.clientId);
    expect(scheduled).toEqual(['alto-1', 'medio-1']);
    const skipped = upserts.filter((u) => u.create.status === PropertyAlertStatus.SKIPPED).map((u) => [u.create.clientId, u.create.skipReason]);
    expect(skipped).toEqual([['alto-out', 'opted_out']]);
    // Espaciado de ~50 por hora
    const [a, b] = upserts.filter((u) => u.create.scheduledAt).map((u) => (u.create.scheduledAt as Date).getTime());
    expect(b - a).toBe(72_000);
  });

  it('de noche (22:30) se programa para el día siguiente a las 9:00; el cliente de fin de semana, para el sábado', async () => {
    jest.useFakeTimers({ now: ec('2026-11-10T22:30:00') });
    const { service, upserts } = makeWorld();
    const res = await service.send('prop-1', { messageText: CACHED, clientIds: ['alto-1', 'bajo-1'] }, 'u1', AlertTrigger.MANUAL);
    expect(res.immediate).toBe(false);
    expect(new Date(res.firstAt)).toEqual(ec('2026-11-11T09:00:00'));
    const at = Object.fromEntries(upserts.map((u) => [u.create.clientId, u.create.scheduledAt]));
    expect(at['alto-1']).toEqual(ec('2026-11-11T09:00:00'));
    expect(at['bajo-1']).toEqual(ec('2026-11-14T09:00:00'));
  });

  it('doble clic: si ya hay un envío en curso, rechaza el segundo', async () => {
    const { service, redis } = makeWorld();
    redis.set.mockResolvedValueOnce(null as never);
    await expect(service.send('prop-1', { messageText: CACHED, clientIds: ['alto-1'] }, 'u1', AlertTrigger.MANUAL)).rejects.toThrow('Ya se está enviando');
  });

  describe('aviso automático al publicar', () => {
    it('con "aviso automático" apagado no envía nada', async () => {
      const { service, upserts } = makeWorld({ settings: { alertsAuto: false } });
      await service.onPropertyRecomputed('prop-1');
      expect(upserts).toHaveLength(0);
    });

    it('con "aviso automático" y Público ✓: solo a los de interés ALTO, una sola vez', async () => {
      jest.useFakeTimers({ now: ec('2026-11-10T10:00:00') });
      const { service, upserts, prisma } = makeWorld({ settings: { alertsAuto: true } });
      await service.onPropertyRecomputed('prop-1');
      expect(upserts.filter((u) => u.create.status === PropertyAlertStatus.SCHEDULED).map((u) => u.create.clientId)).toEqual(['alto-1']);
      expect(prisma.property.update).toHaveBeenCalledWith(expect.objectContaining({ data: { alertsAutoSentAt: expect.any(Date) } }));
    });

    it('ya enviado en esta publicación: no repite', async () => {
      const { service, upserts } = makeWorld({ settings: { alertsAuto: true }, property: { alertsAutoSentAt: new Date() } });
      await service.onPropertyRecomputed('prop-1');
      expect(upserts).toHaveLength(0);
    });

    it('Público ✗: no envía', async () => {
      const { service, upserts } = makeWorld({ settings: { alertsAuto: true }, property: { isPublic: false } });
      await service.onPropertyRecomputed('prop-1');
      expect(upserts).toHaveLength(0);
    });
  });
});
