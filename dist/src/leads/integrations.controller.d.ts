import { PrismaService } from '../prisma/prisma.service';
import { InboundQueueService } from '../internal/inbound-queue.service';
export declare class IntegrationsController {
    private readonly prisma;
    private readonly queue;
    constructor(prisma: PrismaService, queue: InboundQueueService);
    status(): Promise<{
        sources: {
            source: "META" | "TIKTOK" | "CHATWOOT" | "EVOLUTION" | "N8N";
            lastEventAt: Date | null;
            lastError: string | null;
            credentialExpiresAt: Date | null;
            reportedAt: Date | null;
            meta: string | number | boolean | import("@prisma/client/runtime/client").JsonObject | import("@prisma/client/runtime/client").JsonArray | null;
            events24h: number;
            failed24h: number;
        }[];
        failed: {
            error: string | null;
            type: string;
            id: string;
            status: import("@prisma/client").$Enums.IntegrationEventStatus;
            attempts: number;
            source: import("@prisma/client").$Enums.IntegrationSource;
            receivedAt: Date;
        }[];
    }>;
    retry(id: string): Promise<{
        ok: boolean;
    }>;
}
