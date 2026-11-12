import type { PrismaService } from '../../prisma/prisma.service';
export declare const POOR_QUALITY: string[];
export declare function whatsappQualityIsPoor(prisma: PrismaService): Promise<boolean>;
