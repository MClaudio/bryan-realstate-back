import { IntegrationSource } from '@prisma/client';
export declare class InboundEventDto {
    eventId: string;
    type: string;
    occurredAt?: string;
    data: Record<string, unknown>;
}
export declare class InboundCommentDto extends InboundEventDto {
    source: IntegrationSource;
}
export declare class HeartbeatDto {
    source: IntegrationSource;
    lastEventAt?: string;
    lastError?: string;
    credentialExpiresAt?: string;
    meta?: Record<string, unknown>;
}
