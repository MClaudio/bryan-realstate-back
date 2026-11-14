import { Type } from 'class-transformer';
import { IsNumber, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min } from 'class-validator';

/** Alta de cliente desde el asistente de Polo (WhatsApp del asesor). Firmada con HMAC, sin token de conversación. */
export class RegisterClientAdvisorDto {
  @IsString() @Length(1, 80) nombres!: string;
  @IsOptional() @IsString() @MaxLength(80) apellidos?: string;
  @IsString() @Length(6, 40) phone!: string;
  @IsOptional() @IsString() @MaxLength(120) email?: string;
  @IsOptional() @IsString() @MaxLength(200) address?: string;
  @IsOptional() @IsString() @MaxLength(13) ruc?: string;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  @IsOptional() @IsString() @MaxLength(2000) interest_description?: string;
  @IsOptional() @IsUUID() user_id?: string;
}

/** Herramienta Calendario del asesor: agendar, consultar, listar o eliminar. */
export class CalendarToolAdvisorDto {
  @IsOptional() @IsString() @MaxLength(20) modo?: string;
  @IsOptional() @IsString() @MaxLength(200) titulo?: string;
  @IsOptional() @IsString() @MaxLength(40) fecha_inicio?: string;
  @IsOptional() @IsString() @MaxLength(40) tipo_evento?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(5) @Max(480) duracion_minutos?: number | null;
  @IsOptional() @IsString() @MaxLength(2000) descripcion?: string;
  @IsOptional() @IsString() @MaxLength(200) email_invitado?: string;
  @IsOptional() @IsString() @MaxLength(40) telefono_asesor?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(480) margen_minutos?: number | null;
  @IsOptional() @IsString() @MaxLength(5) hora_bloqueo_inicio?: string;
  @IsOptional() @IsString() @MaxLength(5) hora_bloqueo_fin?: string;
  @IsOptional() @IsString() @MaxLength(40) fecha_referencia?: string;
  @IsOptional() @IsString() @MaxLength(120) nombre_asesor?: string;
  @IsOptional() @IsString() @MaxLength(120) nombre_cliente_cita?: string;
  @IsOptional() @IsString() @MaxLength(40) telefono_cliente_cita?: string;
  @IsOptional() @IsString() @MaxLength(200) event_id?: string;
}

/** Consulta de agenda del día desde el asistente de Polo. */
export class ListCalendarAdvisorDto {
  @IsOptional() @IsString() @MaxLength(40) fecha_texto?: string;
  @IsOptional() @IsString() @MaxLength(40) tipo_evento?: string;
  @IsOptional() @IsString() @MaxLength(40) telefono_asesor?: string;
  @IsOptional() @IsString() @MaxLength(40) fecha_referencia?: string;
}
