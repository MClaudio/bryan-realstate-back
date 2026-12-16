import { CanActivate, ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type Redis from 'ioredis';
export declare class InternalAuthGuard implements CanActivate {
    private readonly config;
    private readonly redis;
    private readonly logger;
    constructor(config: ConfigService, redis: Redis);
    canActivate(context: ExecutionContext): Promise<boolean>;
}
