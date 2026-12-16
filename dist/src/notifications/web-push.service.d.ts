import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
export interface PushPayload {
    title: string;
    body: string;
    url?: string | null;
    tag?: string;
}
export interface PushSubscriptionInput {
    endpoint: string;
    keys: {
        p256dh: string;
        auth: string;
    };
}
export declare class WebPushService {
    private readonly prisma;
    private readonly config;
    private readonly logger;
    private ready;
    constructor(prisma: PrismaService, config: ConfigService);
    get publicKey(): string | null;
    get enabled(): boolean;
    subscribe(userId: string, input: PushSubscriptionInput, userAgent?: string | null): Promise<{
        subscribed: boolean;
    }>;
    unsubscribe(userId: string, endpoint: string): Promise<{
        removed: number;
    }>;
    sendToUser(userId: string, payload: PushPayload): Promise<{
        sent: number;
        removed: number;
    }>;
}
