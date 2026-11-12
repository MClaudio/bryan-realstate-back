import { ConfigService } from '@nestjs/config';
import type Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { N8nClientService } from '../integrations/n8n/n8n-client.service';
import { CaptureCoreService } from '../lead-capture/capture-core.service';
import { ContactGuardService } from '../lead-capture/contact-guard.service';
export interface ReminderRunResult {
    sent: number;
    failed: number;
    skipped: number;
}
export declare class AppointmentRemindersService {
    private readonly config;
    private readonly prisma;
    private readonly n8n;
    private readonly core;
    private readonly guard;
    private readonly redis;
    private readonly logger;
    constructor(config: ConfigService, prisma: PrismaService, n8n: N8nClientService, core: CaptureCoreService, guard: ContactGuardService, redis: Redis);
    tick(): Promise<void>;
    run(now: Date): Promise<ReminderRunResult>;
    private phoneOf;
    private claim;
    private markSkipped;
    private send;
}
