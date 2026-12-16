import { GoogleCalendarService } from '../google-calendar/google-calendar.service';
export declare const OFFSET_MIN: number;
export declare const DAY_MS = 86400000;
export interface ListCalendarInput {
    fecha_texto?: string;
    tipo_evento?: string;
    telefono_asesor?: string;
    fecha_referencia?: string;
}
export declare const ecYmd: (ms: number) => string;
export declare const addDays: (ymd: string, n: number) => string;
export declare const ecDayStartMs: (ymd: string) => number;
export declare const resolveTargetDay: (texto: string | undefined, refMs: number) => string;
export declare class AdvisorCalendarService {
    private readonly calendar;
    private readonly logger;
    constructor(calendar: GoogleCalendarService);
    listDay(input: ListCalendarInput): Promise<{
        resultado: string;
        motivo: string;
    } | {
        resultado: string;
        motivo?: undefined;
    }>;
}
