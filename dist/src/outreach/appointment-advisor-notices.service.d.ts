import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EvolutionApiService } from '../lead-capture/evolution-api.service';
import { WhatsappLinesService } from '../lead-capture/whatsapp-lines.service';
export declare const ADVISOR_REMINDER_MIN = 40;
export type NoticeResult = 'sent' | 'no_phone' | 'failed' | 'skipped';
export declare class AppointmentAdvisorNoticesService {
    private readonly prisma;
    private readonly evolution;
    private readonly lines;
    private readonly notifications;
    private readonly logger;
    constructor(prisma: PrismaService, evolution: EvolutionApiService, lines: WhatsappLinesService, notifications: NotificationsService);
    noticeAssigned(appointmentId: string, opts?: {
        inApp?: boolean;
    }, now?: Date): Promise<NoticeResult>;
    remind(appointmentId: string, now?: Date): Promise<NoticeResult>;
    sendDue(now?: Date): Promise<{
        reminders: number;
        notices: number;
    }>;
    private details;
    private assignedText;
    private reminderText;
    private summary;
    private minutesLeft;
    private send;
    private load;
    private setError;
}
