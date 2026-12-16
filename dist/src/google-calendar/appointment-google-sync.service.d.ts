import { GoogleCalendarService } from './google-calendar.service';
import { PrismaService } from '../prisma/prisma.service';
export declare const googleErrorText: (error: unknown) => string;
export declare class AppointmentGoogleSyncService {
    private readonly prisma;
    private readonly calendar;
    private readonly logger;
    private readonly inFlight;
    constructor(prisma: PrismaService, calendar: GoogleCalendarService);
    sync(appointmentId: string): Promise<boolean>;
    syncPending(): Promise<{
        synced: number;
        pending: number;
    }>;
}
