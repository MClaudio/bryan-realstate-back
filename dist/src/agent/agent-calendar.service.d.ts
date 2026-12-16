import { GoogleCalendarService } from '../google-calendar/google-calendar.service';
import { PrismaService } from '../prisma/prisma.service';
import { AgentToolsService } from './agent-tools.service';
import { AppointmentGoogleSyncService } from '../google-calendar/appointment-google-sync.service';
import type { ConversationClaims } from './conversation-token';
export declare const withinVisitHours: (t: number, durMs: number, rules: {
    hours: Record<string, [string, string][]>;
    nonWorking: Set<string>;
}) => boolean;
export declare const parseVisitStart: (raw: string | null | undefined) => number;
export declare class AgentCalendarService {
    private readonly tools;
    private readonly calendar;
    private readonly prisma;
    private readonly googleSync;
    private readonly logger;
    constructor(tools: AgentToolsService, calendar: GoogleCalendarService, prisma: PrismaService, googleSync: AppointmentGoogleSyncService);
    availability(claims: ConversationClaims, diaInput?: string): Promise<{
        opciones: {
            inicio: string;
            texto: string;
        }[];
        nota: string;
        motivo?: undefined;
    } | {
        opciones: never[];
        motivo: string;
        nota: string;
    }>;
    book(claims: ConversationClaims, input: {
        inicio: string;
        codigo?: string;
    }): Promise<{
        ok: boolean;
        motivo: string;
        faltan: string;
        nota: string;
        cita?: undefined;
    } | {
        ok: boolean;
        motivo: string;
        nota: string;
        faltan?: undefined;
        cita?: undefined;
    } | {
        ok: boolean;
        cita: {
            cuando: string;
            propiedad: string;
        };
        nota: string;
        motivo?: undefined;
        faltan?: undefined;
    }>;
    private resolveProperty;
    private toRules;
    private busyIntervals;
}
