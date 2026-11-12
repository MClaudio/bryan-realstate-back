import { PrismaService } from '../prisma/prisma.service';
import { UpdateWhatsappLineDto } from './dto/update-whatsapp-line.dto';
import { WhatsappLinesService } from './whatsapp-lines.service';
export declare class WhatsappLinesController {
    private readonly prisma;
    private readonly lines;
    constructor(prisma: PrismaService, lines: WhatsappLinesService);
    list(): Promise<{
        lines: ({
            owner: {
                firstName: string;
                lastName: string;
                id: string;
            } | null;
        } & {
            isActive: boolean;
            id: string;
            createdAt: Date;
            updatedAt: Date;
            code: import("@prisma/client").$Enums.WhatsappLineCode;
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
            lastError: string | null;
            source: import("@prisma/client").$Enums.IntegrationSource;
            lastEventAt: Date | null;
            credentialExpiresAt: Date | null;
            meta: import("@prisma/client/runtime/client").JsonValue | null;
            reportedAt: Date;
        }[];
    }>;
    update(id: string, dto: UpdateWhatsappLineDto): Promise<{
        isActive: boolean;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        code: import("@prisma/client").$Enums.WhatsappLineCode;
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
