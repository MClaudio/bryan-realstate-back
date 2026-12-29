jest.mock('../files/files.service', () => ({ FilesService: class {} }));
jest.mock('../recommendations/recommendations-queue.service', () => ({
  RecommendationsQueueService: class {},
}));

import { DelayedError } from 'bullmq';
import { AgentDispatchService, DEBOUNCE_MS } from './agent-dispatch.service';

interface FakeJob {
  state: 'delayed' | 'active';
  delay: number;
}

const make = (lock: 'OK' | null = 'OK') => {
  const jobs = new Map<string, FakeJob>();
  const queue = {
    getJob: async (id: string) => {
      const job = jobs.get(id);
      return (
        job && {
          getState: async () => job.state,
          remove: async () => void jobs.delete(id),
        }
      );
    },
    add: async (_n: string, _d: unknown, o: { jobId: string; delay: number }) => {
      if (!jobs.has(o.jobId))
        jobs.set(o.jobId, { state: 'delayed', delay: o.delay });
    },
  };
  const service = new AgentDispatchService(
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    { set: async () => lock, del: async () => 1 } as never,
  );
  Object.assign(service, { queue });
  return { service, jobs };
};

describe('AgentDispatchService: espera antes de responder', () => {
  it('son 4 segundos', () => expect(DEBOUNCE_MS).toBe(4000));

  it('cada mensaje reinicia la espera: queda una sola pasada', async () => {
    const { service, jobs } = make();
    await service.schedule('c1');
    await service.schedule('c1');
    expect([...jobs.values()]).toEqual([{ state: 'delayed', delay: 4000 }]);
  });

  it('mientras responde, los mensajes nuevos comparten una sola pasada más, que también se reinicia', async () => {
    const { service, jobs } = make();
    jobs.set('conv-c1', { state: 'active', delay: 0 });
    await service.schedule('c1');
    await service.schedule('c1');
    expect(jobs.size).toBe(2);
    // Termina la primera y llega otro mensaje: sigue habiendo una sola pasada pendiente.
    jobs.delete('conv-c1');
    await service.schedule('c1');
    expect(jobs.size).toBe(1);
  });

  it('si la pasada empieza justo al llegar el mensaje, se agenda otra', async () => {
    const { service, jobs } = make();
    const queue = (service as unknown as { queue: { getJob: unknown } }).queue;
    const getJob = queue.getJob as (id: string) => Promise<unknown>;
    jobs.set('conv-c1', { state: 'active', delay: 0 });
    queue.getJob = async (id: string) =>
      id === 'conv-c1'
        ? {
            getState: async () => 'delayed',
            remove: async () => Promise.reject(new Error('locked')),
          }
        : getJob(id);
    await service.schedule('c1');
    expect(jobs.get('conv-c1-next')).toEqual({ state: 'delayed', delay: 4000 });
  });

  it('si la conversación está ocupada, la misma pasada vuelve a intentar en 1 segundo', async () => {
    const { service } = make(null);
    const moveToDelayed = jest.fn(async (_at: number, _token?: string) => undefined);
    const before = Date.now();
    await expect(
      (
        service as unknown as {
          process: (job: unknown, token: string) => Promise<void>;
        }
      ).process({ id: 'j', data: { conversationId: 'c1' }, moveToDelayed }, 'tk'),
    ).rejects.toThrow(DelayedError);
    const [at, token] = moveToDelayed.mock.calls[0];
    expect(token).toBe('tk');
    expect(at - before).toBeGreaterThanOrEqual(1000);
    expect(at - before).toBeLessThan(1500);
  });
});
