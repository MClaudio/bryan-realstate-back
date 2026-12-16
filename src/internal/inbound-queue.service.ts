import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IntegrationEvent } from '@prisma/client';
import { Job, Queue, Worker } from 'bullmq';
import { buildRedisOptions } from '../redis/redis.module';
import { IntegrationEventsService } from './integration-events.service';

/** Procesa un evento; devolver 'IGNORED' si no aplica (p. ej. mensaje de grupo). */
export type InboundHandler = (
  event: IntegrationEvent,
) => Promise<void | 'IGNORED'>;

const QUEUE_NAME = 'inbound-events';
const ATTEMPTS = 5;

/**
 * Cola de eventos entrantes (n8n → backend). Los endpoints internos responden rápido y encolan;
 * los procesadores (comentarios, Chatwoot, Evolution…) se registran con `register(clave, handler)`
 * donde clave = `${source}:${type}` o solo `${source}` como comodín.
 */
@Injectable()
export class InboundQueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(InboundQueueService.name);
  private readonly handlers = new Map<string, InboundHandler>();
  private queue?: Queue<{ eventId: string }>;
  private worker?: Worker<{ eventId: string }>;

  constructor(
    private readonly config: ConfigService,
    private readonly events: IntegrationEventsService,
  ) {}

  onModuleInit(): void {
    if (this.config.get<string>('LEAD_CAPTURE_ENABLED') !== 'true') return;
    const connection = buildRedisOptions(this.config);
    this.queue = new Queue(QUEUE_NAME, {
      connection,
      defaultJobOptions: {
        attempts: ATTEMPTS,
        backoff: { type: 'exponential', delay: 3000 },
        removeOnComplete: true,
        removeOnFail: 500,
      },
    });
    this.worker = new Worker(QUEUE_NAME, (job) => this.process(job), {
      connection,
      concurrency: 4,
    });
    this.worker.on('failed', (job, err) =>
      this.logger.error(`Evento ${job?.data.eventId ?? '?'} falló: ${err.message}`),
    );
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
  }

  register(key: string, handler: InboundHandler): void {
    this.handlers.set(key, handler);
  }

  async enqueue(event: IntegrationEvent, delayMs = 0): Promise<void> {
    if (!this.queue) return;
    try {
      await this.queue.add(
        event.type,
        { eventId: event.id },
        { jobId: event.id, ...(delayMs > 0 ? { delay: delayMs } : {}) },
      );
    } catch (error) {
      // El evento ya quedó guardado (RECEIVED); un reintento manual lo reprocesa.
      this.logger.warn(
        `No se pudo encolar ${event.id}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /** Reintento manual desde la plataforma: quita el job fallido (mismo id) y lo vuelve a encolar. */
  async retry(event: IntegrationEvent): Promise<boolean> {
    if (!this.queue) return false;
    const old = await this.queue.getJob(event.id);
    if (old) await old.remove().catch(() => undefined);
    await this.queue.add(event.type, { eventId: event.id }, { jobId: event.id });
    return true;
  }

  private async process(job: Job<{ eventId: string }>): Promise<void> {
    const event = await this.events.findById(job.data.eventId);
    if (!event || event.status === 'PROCESSED' || event.status === 'IGNORED') return;

    const handler =
      this.handlers.get(`${event.source}:${event.type}`) ??
      this.handlers.get(event.source);
    if (!handler) {
      this.logger.debug(`Sin procesador para ${event.source}:${event.type}; queda RECEIVED.`);
      return;
    }
    try {
      const result = await handler(event);
      await this.events.markProcessed(
        event.id,
        result === 'IGNORED' ? 'IGNORED' : 'PROCESSED',
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const final = job.attemptsMade + 1 >= (job.opts.attempts ?? ATTEMPTS);
      await this.events.markFailed(event.id, message, final);
      throw error;
    }
  }
}
