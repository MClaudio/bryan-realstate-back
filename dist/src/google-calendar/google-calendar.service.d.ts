import { calendar_v3 } from 'googleapis';
import { GoogleAuthService } from '../google-auth/google-auth.service';
export declare const AGENDA_CALENDAR_ID = "primary";
export declare const AGENDA_TIME_ZONE = "America/Guayaquil";
export interface CalendarEventInput {
    summary: string;
    description?: string;
    location?: string;
    start: Date;
    end: Date;
    attendees?: string[];
}
export interface BusyInterval {
    start: string;
    end: string;
}
export declare class GoogleCalendarService {
    private readonly googleAuth;
    constructor(googleAuth: GoogleAuthService);
    freeBusy(timeMin: Date, timeMax: Date): Promise<BusyInterval[]>;
    listEvents(timeMin: Date, timeMax: Date): Promise<calendar_v3.Schema$Event[]>;
    createEvent(input: CalendarEventInput): Promise<{
        id: string;
        htmlLink: string | null;
    }>;
    updateEvent(eventId: string, input: CalendarEventInput): Promise<{
        id: string;
    }>;
    deleteEvent(eventId: string): Promise<{
        deleted: boolean;
        alreadyGone: boolean;
    }>;
    private getCalendarClient;
}
