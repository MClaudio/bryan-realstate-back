import { GoogleCalendarService } from '../google-calendar/google-calendar.service';
export interface CalendarToolInput {
    modo?: string;
    titulo?: string;
    fecha_inicio?: string;
    tipo_evento?: string;
    duracion_minutos?: number | null;
    descripcion?: string;
    email_invitado?: string;
    telefono_asesor?: string;
    margen_minutos?: number | null;
    hora_bloqueo_inicio?: string;
    hora_bloqueo_fin?: string;
    fecha_referencia?: string;
    nombre_asesor?: string;
    nombre_cliente_cita?: string;
    telefono_cliente_cita?: string;
    event_id?: string;
}
export declare class AdvisorCalendarToolService {
    private readonly calendar;
    private readonly logger;
    constructor(calendar: GoogleCalendarService);
    run(input: CalendarToolInput): Promise<{
        resultado: string;
    }>;
    private eliminar;
    private listar;
    private agendarOConsultar;
    private normalizeStart;
    private busyIntervals;
}
