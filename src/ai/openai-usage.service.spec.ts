import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { OpenAiUsageService } from './openai-usage.service';

const page = (values: number[], next: string | null = null) => ({
  ok: true,
  status: 200,
  json: async () => ({
    data: [{ results: values.map((value) => ({ amount: { value } })) }],
    has_more: Boolean(next),
    next_page: next,
  }),
});
const failure = (status: number) => ({ ok: false, status, json: async () => ({}) });

describe('OpenAiUsageService', () => {
  const env = { ...process.env };
  let fetchMock: jest.SpyInstance;
  let table: { findFirst: jest.Mock; create: jest.Mock; update: jest.Mock };
  let service: OpenAiUsageService;

  /** Responde los costos con `costs`; el spend_limit siempre responde 404. */
  const answer = (...costs: unknown[]) => {
    fetchMock.mockImplementation(async (url: string) =>
      url.includes('spend_limit') ? failure(404) : costs.length > 1 ? costs.shift() : costs[0],
    );
  };

  const checkpoint = (extra: object = {}) => ({
    id: 'c1',
    balanceUsd: 50,
    dayBaselineUsd: 2,
    recordedAt: new Date('2026-12-01T15:30:00Z'),
    lastSpentUsd: 4,
    lastSyncedAt: new Date('2026-12-02T00:00:00Z'),
    ...extra,
  });

  beforeEach(() => {
    process.env.OPENAI_ADMIN_KEY = 'sk-admin-test';
    fetchMock = jest.spyOn(global, 'fetch') as unknown as jest.SpyInstance;
    table = { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn(), update: jest.fn() };
    service = new OpenAiUsageService({ openAiBalanceCheckpoint: table } as never);
  });

  afterEach(() => {
    fetchMock.mockRestore();
    process.env = { ...env };
  });

  it('sin saldo anotado solo informa el gasto', async () => {
    answer(page([1.234, 2]));
    const summary = await service.getSummary();
    expect(summary.spentUsd).toBe(3.23);
    expect(summary.balance).toBeNull();
  });

  it('resta el gasto desde el día de la anotación sin contar dos veces la línea base', async () => {
    table.findFirst.mockResolvedValue(checkpoint());
    answer(page([12]));
    const { balance } = await service.getSummary();
    expect(balance).toMatchObject({ estimatedUsd: 40, recordedUsd: 50, stale: false });
    const sinceDay = Date.parse('2026-12-01T00:00:00Z') / 1000;
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes(`start_time=${sinceDay}`))).toBe(true);
  });

  it('suma todas las páginas', async () => {
    answer(page([1], 'p2'), page([2]));
    expect((await service.getSummary()).spentUsd).toBe(3);
  });

  it('si OpenAI falla usa el último gasto guardado, no cero', async () => {
    table.findFirst.mockResolvedValue(checkpoint());
    answer(failure(401));
    const summary = await service.getSummary();
    expect(summary.error).toBe('La Admin Key de OpenAI no es válida');
    expect(summary.spentUsd).toBeNull();
    expect(summary.balance).toMatchObject({ estimatedUsd: 46, stale: true });
    expect(table.update).not.toHaveBeenCalled();
  });

  it('guarda el saldo con el gasto del día como línea base', async () => {
    answer(page([3.5]));
    await service.saveBalance(20, 'user-1');
    expect(table.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ balanceUsd: 20, dayBaselineUsd: 3.5, recordedById: 'user-1' }),
    });
  });

  it('no guarda el saldo si no puede leer el gasto', async () => {
    answer(failure(500));
    await expect(service.saveBalance(20, null)).rejects.toThrow(ServiceUnavailableException);
    expect(table.create).not.toHaveBeenCalled();
  });

  it('no guarda el saldo sin Admin Key', async () => {
    delete process.env.OPENAI_ADMIN_KEY;
    await expect(service.saveBalance(20, null)).rejects.toThrow(BadRequestException);
  });
});
