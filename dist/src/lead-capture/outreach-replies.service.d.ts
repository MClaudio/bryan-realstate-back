import { Lead } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CaptureCoreService } from './capture-core.service';
export type OutreachReplyKind = 'cita_confirmada' | 'cita_reprogramar' | 'seguimiento_interesado' | 'seguimiento_no' | 'seguimiento_baja';
export declare class OutreachRepliesService {
    private readonly prisma;
    private readonly core;
    constructor(prisma: PrismaService, core: CaptureCoreService);
    onIncoming(input: {
        phone: string;
        content: string | null;
        lead: Lead;
        messageId: string;
    }): Promise<{
        kind: OutreachReplyKind;
    } | null>;
    private samePhone;
    private appointmentReply;
    private followupReply;
}
