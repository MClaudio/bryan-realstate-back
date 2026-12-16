import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import type Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { N8nClientService } from '../integrations/n8n/n8n-client.service';
import { CaptureCoreService } from '../lead-capture/capture-core.service';
import { ContactGuardService } from '../lead-capture/contact-guard.service';
export declare const FOLLOWUP_EVENTS: string[];
declare const LEAD_INCLUDE: {
    identity: {
        select: {
            kind: true;
            externalId: true;
            displayName: true;
        };
    };
    client: {
        select: {
            firstName: true;
            phone: true;
            alertsPreference: true;
            contactPreferences: true;
        };
    };
    property: {
        select: {
            code: true;
            propertyType: true;
            referenceSector: true;
            isPublic: true;
            status: true;
            deletedAt: true;
            city: {
                select: {
                    name: true;
                };
            };
        };
    };
};
type LeadRow = Prisma.LeadGetPayload<{
    include: typeof LEAD_INCLUDE;
}>;
export type FollowupOutcome = 'sent' | 'failed' | 'asesor' | 'sin_responder' | 'maximo' | 'cita_pendiente' | 'sin_telefono' | 'opted_out' | 'blacklist' | 'restriccion_cliente';
export declare class LeadFollowupsService {
    private readonly config;
    private readonly prisma;
    private readonly n8n;
    private readonly core;
    private readonly guard;
    private readonly redis;
    private readonly logger;
    constructor(config: ConfigService, prisma: PrismaService, n8n: N8nClientService, core: CaptureCoreService, guard: ContactGuardService, redis: Redis);
    tick(): Promise<void>;
    run(now: Date): Promise<Record<FollowupOutcome, number>>;
    process(lead: LeadRow, now: Date, opts: {
        days: number;
        max: number;
        templateName: string;
    }): Promise<FollowupOutcome>;
    private evaluate;
}
export {};
