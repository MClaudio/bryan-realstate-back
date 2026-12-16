import { ConfigService } from '@nestjs/config';
import { type RedisOptions } from 'ioredis';
export declare const REDIS_CLIENT: unique symbol;
export declare const buildRedisOptions: (config: ConfigService) => RedisOptions;
export declare class RedisModule {
}
