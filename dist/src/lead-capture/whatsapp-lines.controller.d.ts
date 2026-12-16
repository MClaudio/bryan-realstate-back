import { PrismaService } from '../prisma/prisma.service';
import { UpdateWhatsappLineDto } from './dto/update-whatsapp-line.dto';
import { EvolutionApiService } from './evolution-api.service';
import { WhatsappLinesService } from './whatsapp-lines.service';
type AuthReq = {
    user: {
        userId: string;
    };
};
export declare class WhatsappLinesController {
    private readonly prisma;
    private readonly lines;
    private readonly evolution;
    private readonly logger;
    constructor(prisma: PrismaService, lines: WhatsappLinesService, evolution: EvolutionApiService);
    list(): Promise<{
        lines: ({
            owner: {
                id: string;
                firstName: string;
                lastName: string;
            } | null;
        } & {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            code: import("@prisma/client").$Enums.WhatsappLineCode;
            isActive: boolean;
            displayName: string;
            provider: import("@prisma/client").$Enums.WhatsappProvider;
            chatwootInboxId: number | null;
            evolutionInstance: string | null;
            phoneE164: string | null;
            ownerUserId: string | null;
            botMode: import("@prisma/client").$Enums.BotMode;
            captureOutgoing: boolean;
            replyVia: import("@prisma/client").$Enums.ReplyVia;
        })[];
        statuses: {
            source: import("@prisma/client").$Enums.IntegrationSource;
            lastError: string | null;
            lastEventAt: Date | null;
            credentialExpiresAt: Date | null;
            meta: import("@prisma/client/runtime/client").JsonValue | null;
            reportedAt: Date;
        }[];
        evolutionConfigured: boolean;
    }>;
    connections(): Promise<{
        configured: boolean;
        lines: {
            id: string;
            code: import("@prisma/client").$Enums.WhatsappLineCode;
            displayName: string;
            instance: string | null;
            state: import("./evolution-api.service").EvolutionState;
        }[];
    }>;
    connection(id: string): Promise<{
        configured: boolean;
        state: string;
    }>;
    connect(id: string): Promise<import("./evolution-api.service").EvolutionConnectResult>;
    disconnect(req: AuthReq, id: string): Promise<{
        state: import("./evolution-api.service").EvolutionState;
    }>;
    private evolutionInstanceOf;
    update(id: string, dto: UpdateWhatsappLineDto): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        code: import("@prisma/client").$Enums.WhatsappLineCode;
        isActive: boolean;
        displayName: string;
        provider: import("@prisma/client").$Enums.WhatsappProvider;
        chatwootInboxId: number | null;
        evolutionInstance: string | null;
        phoneE164: string | null;
        ownerUserId: string | null;
        botMode: import("@prisma/client").$Enums.BotMode;
        captureOutgoing: boolean;
        replyVia: import("@prisma/client").$Enums.ReplyVia;
    }>;
}
export {};
