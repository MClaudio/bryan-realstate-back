import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { RecomputeSummary } from './match-engine.service';
export declare class RecommendationNotifierService {
    private readonly prisma;
    private readonly notifications;
    private readonly logger;
    constructor(prisma: PrismaService, notifications: NotificationsService);
    notifyPropertyRecompute(propertyId: string, summary: RecomputeSummary, trigger: 'create' | 'update' | 'manual' | 'scheduler', userId: string | null): Promise<void>;
    notifySyncFinished(userId: string | null, summary: {
        extracted: number;
        byAi: number;
        propertiesRecomputed: number;
        clientsRecomputed: number;
        created: number;
        deleted: number;
        errors: number;
    }): Promise<void>;
    notifyNewAltoForClient(clientId: string, propertyIds: string[]): Promise<void>;
    private send;
}
