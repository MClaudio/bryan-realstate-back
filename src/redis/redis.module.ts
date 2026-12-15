import {
  Global,
  Inject,
  Injectable,
  Logger,
  Module,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis, { type RedisOptions } from 'ioredis';

export const REDIS_CLIENT = Symbol('REDIS_CLIENT');

/** Opciones de conexión compartidas (mismas variables que BullMQ). */
export const buildRedisOptions = (config: ConfigService): RedisOptions => ({
  host: config.get<string>('REDIS_HOST') || '127.0.0.1',
  port: Number(config.get<string>('REDIS_PORT') || '6379'),
  username: config.get<string>('REDIS_USER') || undefined,
  password: config.get<string>('REDIS_PASSWORD') || undefined,
  maxRetriesPerRequest: null,
});

@Injectable()
class RedisLifecycle implements OnModuleDestroy {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async onModuleDestroy(): Promise<void> {
    await this.redis.quit().catch(() => undefined);
  }
}

/**
 * Cliente Redis para estado efímero: nonces anti-replay, locks por conversación/propiedad,
 * debounce y rate limit. (Las colas siguen usando BullMQ con su propia conexión.)
 */
@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService): Redis => {
        const logger = new Logger('Redis');
        // lazyConnect: solo conecta al primer uso (si la captación está apagada, no abre conexión).
        const client = new Redis({ ...buildRedisOptions(config), lazyConnect: true });
        client.on('error', (err) =>
          logger.warn(`Redis no disponible: ${err.message}`),
        );
        return client;
      },
    },
    RedisLifecycle,
  ],
  exports: [REDIS_CLIENT],
})
export class RedisModule {}
