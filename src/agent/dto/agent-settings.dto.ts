import { MatchLevel, WhatsappLineCode } from '@prisma/client';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

/** Líneas que pueden enviar el recordatorio de visita (Polo/ADMIN no atiende clientes). */
const REMINDER_LINES = [WhatsappLineCode.EMPRESA, WhatsappLineCode.ASESOR];

/** Nombre de plantilla de WhatsApp tal como está en Meta. */
const TEMPLATE_NAME = /^[a-z0-9_]{1,80}$/;

/** Configuración funcional de la captación y del agente (sin secretos). */
export class UpdateAgentSettingsDto {
  @IsOptional() @IsBoolean() botEnabled?: boolean;
  @IsOptional() @IsString() @Matches(/^gpt-[a-z0-9.\-]+$/i, { message: 'Modelo de OpenAI inválido' }) aiModel?: string;
  @IsOptional() @ValidateIf((_, v) => v !== null) @Matches(/^\+?[0-9 ()-]{9,20}$/) companyWaNumber?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @Matches(/^\+?[0-9 ()-]{9,20}$/) adminNotifyPhone?: string | null;
  @IsOptional() @IsObject() visitHours?: Record<string, [string, string][]>;
  @IsOptional() @IsInt() @Min(15) @Max(240) visitDurationMin?: number;
  @IsOptional() @IsInt() @Min(0) @Max(240) visitMarginMin?: number;
  @IsOptional() @IsInt() @Min(0) @Max(72) minNoticeHours?: number;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(1) @Max(30) maxVisitsPerDay?: number | null;
  @IsOptional() @IsArray() @ArrayMaxSize(120) @Matches(/^\d{4}-\d{2}-\d{2}$/, { each: true }) nonWorkingDays?: string[];
  @IsOptional() @IsString() @Length(2, 40) personaName?: string;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(600) personaStyle?: string | null;
  @IsOptional() @IsBoolean() useTuDefault?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(2) maxEmojisPerMessage?: number;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(1000) defaultDmTemplate?: string | null;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) publicReplyVariants?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) tiktokReplyVariants?: string[];
  @IsOptional() @IsObject() guideMessages?: Record<string, string>;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(300) officeAddress?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUrl() officeMapsUrl?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(200) officeHours?: string | null;
  @IsOptional() @IsArray() @ArrayMaxSize(60) @IsString({ each: true }) styleExamples?: string[];
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUrl() privacyNoticeUrl?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUrl({ require_tld: false }) chatwootBaseUrl?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(1) chatwootAccountId?: number | null;
  @IsOptional() @IsInt() @Min(1) @Max(7) commentWindowDays?: number;
  @IsOptional() @IsBoolean() alertsAuto?: boolean;
  @IsOptional() @IsEnum(MatchLevel) alertsMinLevel?: MatchLevel;
  @IsOptional() @IsObject() alertsSendHours?: Record<string, [string, string][]>;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(80) alertsTemplateName?: string | null;
  @IsOptional() @IsBoolean() remindersEnabled?: boolean;
  /** Minutos antes de la visita en que se recuerda al cliente (un solo recordatorio). */
  @IsOptional() @IsInt() @Min(15) @Max(1440) reminderMinutesBefore?: number;
  /** Línea para citas agendadas por WhatsApp; null = la misma por la que escribió el cliente. */
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsIn(REMINDER_LINES) reminderWhatsappLine?: WhatsappLineCode | null;
  /** Línea para citas de Messenger/Instagram/web; null = desactivado. Polo (ADMIN) no es una opción. */
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsIn(REMINDER_LINES) reminderOtherChannelsLine?: WhatsappLineCode | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @Matches(TEMPLATE_NAME, { message: 'Nombre de plantilla inválido (minúsculas, números y _)' }) reminderTemplateName?: string | null;
  @IsOptional() @IsBoolean() followupsEnabled?: boolean;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsIn(REMINDER_LINES) followupWhatsappLine?: WhatsappLineCode | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsIn(REMINDER_LINES) followupOtherChannelsLine?: WhatsappLineCode | null;
  @IsOptional() @IsInt() @Min(1) @Max(30) followupAfterDays?: number;
  @IsOptional() @IsInt() @Min(1) @Max(5) followupMax?: number;
  @IsOptional() @ValidateIf((_, v) => v !== null) @Matches(TEMPLATE_NAME, { message: 'Nombre de plantilla inválido (minúsculas, números y _)' }) followupTemplateName?: string | null;
}

export const FAQ_TOPICS = ['oficina', 'ubicacion', 'zonas', 'pagos', 'proceso_compra', 'visitas', 'otros'] as const;

export class CompanyFaqDto {
  @IsString() @Matches(new RegExp(`^(${FAQ_TOPICS.join('|')})$`)) topic!: string;
  @IsString() @Length(3, 300) question!: string;
  @IsString() @Length(2, 2000) answer!: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}

export class UpdateCompanyFaqDto {
  @IsOptional() @IsString() @Matches(new RegExp(`^(${FAQ_TOPICS.join('|')})$`)) topic?: string;
  @IsOptional() @IsString() @Length(3, 300) question?: string;
  @IsOptional() @IsString() @Length(2, 2000) answer?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}
