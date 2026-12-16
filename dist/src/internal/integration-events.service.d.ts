import { IntegrationEvent, IntegrationEventStatus, IntegrationSource, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
export interface RecordEventInput {
    source: IntegrationSource;
    eventId: string;
    type: string;
    data: Record<string, unknown>;
    occurredAt?: string;
}
export interface RecordEventResult {
    event: IntegrationEvent;
    isNew: boolean;
}
export declare class IntegrationEventsService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    record(input: RecordEventInput): Promise<RecordEventResult>;
    markProcessed(id: string, status?: IntegrationEventStatus): Prisma.Prisma__IntegrationEventClient<{
        type: string;
        id: string;
        error: string | null;
        source: import("@prisma/client").$Enums.IntegrationSource;
        status: import("@prisma/client").$Enums.IntegrationEventStatus;
        payload: Prisma.JsonValue | null;
        attempts: number;
        eventId: string;
        receivedAt: Date;
        processedAt: Date | null;
    }, never, import("@prisma/client/runtime/client").DefaultArgs, Prisma.PrismaClientOptions>;
    markFailed(id: string, error: string, final: boolean): Prisma.Prisma__IntegrationEventClient<{
        type: string;
        id: string;
        error: string | null;
        source: import("@prisma/client").$Enums.IntegrationSource;
        status: import("@prisma/client").$Enums.IntegrationEventStatus;
        payload: Prisma.JsonValue | null;
        attempts: number;
        eventId: string;
        receivedAt: Date;
        processedAt: Date | null;
    }, never, import("@prisma/client/runtime/client").DefaultArgs, Prisma.PrismaClientOptions>;
    findById(id: string): Prisma.Prisma__IntegrationEventClient<{
        type: string;
        id: string;
        error: string | null;
        source: import("@prisma/client").$Enums.IntegrationSource;
        status: import("@prisma/client").$Enums.IntegrationEventStatus;
        payload: Prisma.JsonValue | null;
        attempts: number;
        eventId: string;
        receivedAt: Date;
        processedAt: Date | null;
    } | null, null, import("@prisma/client/runtime/client").DefaultArgs, Prisma.PrismaClientOptions>;
}
