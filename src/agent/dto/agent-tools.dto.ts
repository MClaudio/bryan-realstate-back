import { Type, Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDefined,
  IsIn,
  IsInt,
  IsISO8601,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
  IsBoolean,
} from 'class-validator';
import { PROFILE_FIELDS } from '../client-profile';
import { ALLOWED_INTENTS, PROPERTY_CODE_MAX } from '../reply-validator';

/** Recorta un texto largo escrito por el LLM: pasarse del límite no debe impedir el traspaso. */
const Truncate = (max: number) =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().slice(0, max) : value,
  );

/** Toda llamada de herramienta lleva el token de conversación emitido por el backend. */
export class AgentBaseDto {
  @IsString()
  @Length(20, 2000)
  conversationToken!: string;
}

export class SearchPropertiesDto extends AgentBaseDto {
  @IsOptional() @IsString() @MaxLength(60) tipo?: string;
  @IsOptional() @IsString() @MaxLength(80) canton?: string;
  /** Sector, barrio o referencia que nombró el cliente, tal como lo escribió. */
  @IsOptional() @IsString() @MaxLength(120) sector?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) precioMax?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) precioMin?: number;
  /** "precio" = primero las más económicas. Cualquier otro valor se ignora. */
  @IsOptional() @Transform(({ value }) => (value === 'precio' ? value : undefined)) @IsIn(['precio']) orden?: 'precio';
}

export class PropertyDetailDto extends AgentBaseDto {
  @IsString() @Length(1, PROPERTY_CODE_MAX) codigo!: string;
}

export class MediaRequestDto extends AgentBaseDto {
  @IsString() @Length(1, PROPERTY_CODE_MAX) codigo!: string;
  @IsIn(['fotos', 'video']) tipo!: 'fotos' | 'video';
}

export class MediaPhotoDto extends AgentBaseDto {
  @IsInt() @Min(0) @Max(20) index!: number;
}

export class MediaSentDto extends MediaPhotoDto {
  /** Id del mensaje en Chatwoot o Evolution. Vacío = la foto no salió. */
  @IsOptional() @Transform(({ value }) => (value === null || value === undefined ? undefined : String(value))) @IsString() @MaxLength(200)
  messageId?: string;
}

export class CompanyInfoDto extends AgentBaseDto {
  /** Lo envía n8n, pero ya no filtra: el agente no conoce los temas guardados. */
  @IsOptional() @IsString() @MaxLength(300) tema?: string;
}

export class InterestFactDto {
  @IsIn(PROFILE_FIELDS as unknown as string[]) field!: (typeof PROFILE_FIELDS)[number];
  /** string | number | string[]: se normaliza en el servicio */
  @IsDefined() value!: string | number | string[];
}

export class ContactRestrictionDto {
  @IsString() @Length(3, 400) text!: string;
  @IsOptional() @IsObject() preferences?: Record<string, unknown>;
}

export class SaveLeadDataDto extends AgentBaseDto {
  @IsUUID() evidenceMessageId!: string;
  @IsOptional() @IsString() @MaxLength(80) firstName?: string;
  @IsOptional() @IsString() @MaxLength(80) lastName?: string;
  @IsOptional() @IsString() @MaxLength(160) email?: string;
  /** WhatsApp que da el cliente cuando escribe por Messenger/Instagram (en WhatsApp ya se conoce). */
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => InterestFactDto)
  interestFacts?: InterestFactDto[];
  @IsOptional() @ValidateNested() @Type(() => ContactRestrictionDto)
  contactRestriction?: ContactRestrictionDto;
}

export class RegisterAppointmentDto extends AgentBaseDto {
  @IsString() @Length(3, 200) googleEventId!: string;
  @IsISO8601() startsAt!: string;
  @IsISO8601() endsAt!: string;
  @IsOptional() @IsString() @MaxLength(PROPERTY_CODE_MAX) propertyCode?: string;
}

export class HandoffDto extends AgentBaseDto {
  @Truncate(300) @IsString() @Length(3, 300) motivo!: string;
  /** Qué quiere el cliente, para la nota interna. Si falta, lo redacta el backend. */
  @IsOptional() @Truncate(600) @IsString() @MaxLength(600) resumen?: string;
  /** true = al cliente no se le envía nada en este turno; queda pendiente de que responda un asesor. */
  @IsOptional() @Transform(({ value }) => value === true || value === 'true') @IsBoolean() sinRespuesta?: boolean;
  /** true = quiere vender su propiedad: el asistente queda en espera hasta que el equipo lo reactive. */
  @IsOptional() @Transform(({ value }) => value === true || value === 'true') @IsBoolean() quiereVender?: boolean;
  /** true = dio un valor concreto por una propiedad: no se le responde y el asistente queda en espera. */
  @IsOptional() @Transform(({ value }) => value === true || value === 'true') @IsBoolean() ofertaConcreta?: boolean;
}

/** Aviso al asesor sin pausar el bot (antes de compartir su número). */
export class NotifyAdvisorDto extends AgentBaseDto {
  @IsString() @Length(3, 300) motivo!: string;
}

/** El cliente pide que le llamen. */
export class CallRequestDto extends AgentBaseDto {
  @Truncate(300) @IsString() @Length(3, 300) motivo!: string;
}

/** El cliente aceptó que se le escriba otro día. */
export class ScheduleFollowupDto extends AgentBaseDto {
  /** AAAA-MM-DD */
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) fecha!: string;
  @IsUUID() evidenceMessageId!: string;
}

export class AvailabilityDto extends AgentBaseDto {
  @IsOptional() @IsString() @MaxLength(10) dia?: string;
}

export class BookAppointmentDto extends AgentBaseDto {
  @IsString() @Length(10, 40) inicio!: string;
  @IsOptional() @IsString() @MaxLength(PROPERTY_CODE_MAX) codigo?: string;
}

export class AlertsPreferenceDto extends AgentBaseDto {
  @IsUUID() evidenceMessageId!: string;
  @IsOptional() @IsString() @MaxLength(400) criterio?: string;
}

export class ValidateReplyDto extends AgentBaseDto {
  /** Vacío cuando el agente deja la consulta pendiente (sinRespuesta). */
  @IsString() @MaxLength(4000) reply!: string;
  @IsOptional() @IsIn(ALLOWED_INTENTS as unknown as string[]) intent?: string;
  /** Resultados de herramientas de esta ejecución (intermediateSteps) */
  @IsOptional() @IsArray() @ArrayMaxSize(50) facts?: unknown[];
  @IsOptional() @IsString() @MaxLength(60) model?: string;
  @IsOptional() @IsInt() @Min(0) latencyMs?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(30) toolsUsed?: unknown[];
}

export class ReplySentDto extends AgentBaseDto {
  /** ids de los mensajes creados en Chatwoot (para no duplicar con el webhook) */
  @IsOptional() @IsArray() @ArrayMaxSize(5) @IsInt({ each: true }) chatwootMessageIds?: number[];
  @IsArray() @ArrayMaxSize(5) @IsString({ each: true }) texts!: string[];
}
