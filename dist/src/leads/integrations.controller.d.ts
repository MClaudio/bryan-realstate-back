import { PrismaService } from '../prisma/prisma.service';
import { InboundQueueService } from '../internal/inbound-queue.service';
export declare class IntegrationsController {
    private readonly prisma;
    private readonly queue;
    constructor(prisma: PrismaService, queue: InboundQueueService);
    status(): Promise<{
        sources: {
            source: "INSTAGRAM" | "META" | "TIKTOK" | "WHATSAPP" | "GOOGLE" | "CHATWOOT" | "EVOLUTION" | "N8N";
            lastEventAt: Date | null;
            lastError: string | null;
            credentialExpiresAt: Date | null;
            reportedAt: Date | null;
            meta: string | number | boolean | import("@prisma/client/runtime/client").JsonObject | import("@prisma/client/runtime/client").JsonArray | null;
            events24h: number;
            failed24h: number;
        }[];
        failed: {
            type: string;
            id: string;
            error: string | null;
            source: import("@prisma/client").$Enums.IntegrationSource;
            status: import("@prisma/client").$Enums.IntegrationEventStatus;
            attempts: number;
            receivedAt: Date;
        }[];
    }>;
    retry(id: string): Promise<{
        ok: boolean;
    }>;
}
