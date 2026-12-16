import { WhatsappLine, WhatsappLineCode } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
export declare class WhatsappLinesService {
    private readonly prisma;
    private cache;
    constructor(prisma: PrismaService);
    all(): Promise<WhatsappLine[]>;
    invalidate(): void;
    byInstance(instance: string): Promise<WhatsappLine | null>;
    byCode(code: WhatsappLineCode): Promise<WhatsappLine | null>;
    byChatwootInbox(inboxId: number): Promise<WhatsappLine | null>;
}
