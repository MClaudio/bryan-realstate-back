import { PrismaService } from '../prisma/prisma.service';
export declare class ContactGuardService {
    private readonly prisma;
    private blacklist;
    private admins;
    constructor(prisma: PrismaService);
    isBlacklisted(phone: string | null | undefined): Promise<boolean>;
    isActiveAdmin(phone: string | null | undefined): Promise<boolean>;
    invalidate(): void;
}
