export declare class RegisterClientAdvisorDto {
    nombres: string;
    apellidos?: string;
    phone: string;
    email?: string;
    address?: string;
    ruc?: string;
    notes?: string;
    interest_description?: string;
    user_id?: string;
}
export declare class CalendarToolAdvisorDto {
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
export declare class ListCalendarAdvisorDto {
    fecha_texto?: string;
    tipo_evento?: string;
    telefono_asesor?: string;
    fecha_referencia?: string;
}
