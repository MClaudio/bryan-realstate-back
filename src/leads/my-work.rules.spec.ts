import { LeadStage, PaymentMethod, SaleStage } from '@prisma/client';
import {
  LeadFacts,
  endOfEcuadorDay,
  leadTask,
  processMovedAt,
  processSummary,
  sortTasks,
} from './my-work.rules';

const NOW = new Date('2026-12-23T15:00:00Z');
const ago = (hours: number) => new Date(NOW.getTime() - hours * 3600_000);

const facts = (over: Partial<LeadFacts>): LeadFacts => ({
  stage: LeadStage.INTERESADO,
  hasActiveAppointment: false,
  lastContactAt: ago(500),
  stageSince: null,
  lastCheckAt: null,
  processMovedAt: null,
  ...over,
});
const kind = (over: Partial<LeadFacts>) =>
  leadTask(facts(over), NOW)?.kind ?? null;

describe('leadTask', () => {
  it('visita realizada: pregunta enseguida qué decidió', () => {
    expect(
      kind({ stage: LeadStage.VISITA_REALIZADA, stageSince: ago(1) }),
    ).toBe('DECISION');
  });

  it('visita realizada: calla con otra cita activa o 3 días tras "lo está pensando"', () => {
    const stage = LeadStage.VISITA_REALIZADA;
    expect(kind({ stage, hasActiveAppointment: true })).toBeNull();
    expect(kind({ stage, lastCheckAt: ago(71) })).toBeNull();
    expect(kind({ stage, lastCheckAt: ago(72) })).toBe('DECISION');
  });

  it('negociación: pregunta a los 3 días sin avance', () => {
    const stage = LeadStage.NEGOCIACION;
    expect(kind({ stage, stageSince: ago(71) })).toBeNull();
    expect(kind({ stage, stageSince: ago(72) })).toBe('NEGOCIACION');
    expect(kind({ stage })).toBe('NEGOCIACION');
  });

  it('negociación: un cambio en el proceso o una respuesta del asesor reinicia el plazo', () => {
    const base = { stage: LeadStage.NEGOCIACION, stageSince: ago(400) };
    expect(kind({ ...base, processMovedAt: ago(5) })).toBeNull();
    expect(kind({ ...base, lastCheckAt: ago(5) })).toBeNull();
    expect(
      leadTask(
        facts({ ...base, processMovedAt: ago(100), lastCheckAt: ago(90) }),
        NOW,
      ),
    ).toEqual({
      kind: 'NEGOCIACION',
      since: ago(90),
    });
  });

  it('interesado: solo sin cita activa y con 2 días sin mensajes', () => {
    expect(kind({ lastContactAt: ago(47) })).toBeNull();
    expect(kind({ lastContactAt: ago(48) })).toBe('SIN_CITA');
    expect(kind({ hasActiveAppointment: true })).toBeNull();
  });

  it('cita agendada sin ninguna cita activa (no vino o canceló): avisa sin esperar', () => {
    const stage = LeadStage.CITA_AGENDADA;
    expect(kind({ stage, lastContactAt: ago(1) })).toBe('SIN_CITA');
    expect(kind({ stage, hasActiveAppointment: true })).toBeNull();
  });

  it('nuevo, contactado y cerrados: sin aviso', () => {
    for (const stage of [
      LeadStage.NUEVO,
      LeadStage.CONTACTADO,
      LeadStage.GANADO,
      LeadStage.PERDIDO,
    ])
      expect(kind({ stage })).toBeNull();
  });
});

it('sortTasks: por tipo de aviso y, dentro, el que más espera primero', () => {
  const tasks = [
    { id: 1, kind: 'SIN_CITA' as const, since: ago(900) },
    { id: 2, kind: 'CITA' as const, since: ago(1) },
    { id: 3, kind: 'CITA' as const, since: ago(30) },
    { id: 4, kind: 'RESPONDER' as const, since: ago(2) },
  ];
  expect(sortTasks(tasks).map((t) => t.id)).toEqual([4, 3, 2, 1]);
});

it('endOfEcuadorDay: medianoche de Ecuador, también cuando en UTC ya es el día siguiente', () => {
  expect(endOfEcuadorDay(NOW)).toEqual(new Date('2026-12-24T05:00:00Z'));
  expect(endOfEcuadorDay(new Date('2026-12-24T03:00:00Z'))).toEqual(
    new Date('2026-12-24T05:00:00Z'),
  );
  expect(endOfEcuadorDay(new Date('2026-12-24T05:00:00Z'))).toEqual(
    new Date('2026-12-25T05:00:00Z'),
  );
});

describe('proceso de venta', () => {
  const row = (stage: SaleStage, completed: boolean, updatedAt = ago(100)) => ({
    stage,
    completed,
    createdAt: ago(100),
    updatedAt,
  });

  it('avance y primera etapa que falta según la forma de pago', () => {
    const stages = [
      row(SaleStage.Sena, true),
      row(SaleStage.Cooperativa, false),
      row(SaleStage.Municipio, false),
    ];
    expect(
      processSummary({ paymentMethod: PaymentMethod.Credito, stages }),
    ).toEqual({ progress: 20, missing: 'Cooperativa' });
    expect(
      processSummary({ paymentMethod: PaymentMethod.Efectivo, stages }),
    ).toEqual({ progress: 25, missing: 'Municipio' });
    expect(processSummary(null)).toEqual({ progress: 0, missing: 'Seña' });
  });

  it('abrir el proceso por primera vez no cuenta como avance', () => {
    const paymentMethod = PaymentMethod.Credito;
    expect(processMovedAt(null)).toBeNull();
    expect(
      processMovedAt({ paymentMethod, stages: [row(SaleStage.Sena, false)] }),
    ).toBeNull();
    expect(
      processMovedAt({
        paymentMethod,
        stages: [
          row(SaleStage.Sena, false),
          row(SaleStage.Municipio, true, ago(3)),
        ],
      }),
    ).toEqual(ago(3));
  });
});
