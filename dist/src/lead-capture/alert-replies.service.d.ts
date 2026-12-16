import { Lead } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CaptureCoreService } from './capture-core.service';
export type AlertReplyKind = 'opt_out' | 'declined' | 'replied';
export interface AlertReplyResult {
    kind: AlertReplyKind;
    alertId: string;
    propertyId: string;
}
export declare class AlertRepliesService {
    private readonly prisma;
    private readonly core;
    constructor(prisma: PrismaService, core: CaptureCoreService);
    onIncoming(input: {
        phone: string;
        content: string | null;
        lead: Lead;
        leadCreated: boolean;
        messageId: string;
    }): Promise<AlertReplyResult | null>;
}
