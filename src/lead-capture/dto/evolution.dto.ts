import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  ValidateNested,
} from 'class-validator';

/**
 * Mensaje de Evolution normalizado por n8n (BRE-35). n8n fija `instance` según el webhook por el
 * que entró (/evo-admin o /evo-asesor), nunca desde el body de Evolution, y no reenvía apikey ni
 * server_url.
 */
export class EvolutionMessageDataDto {
  @IsString()
  @Length(1, 60)
  instance!: string;

  @IsString()
  @Length(1, 200)
  messageId!: string;

  @IsString()
  @Length(3, 200)
  remoteJid!: string;

  /** Teléfono real si remoteJid es un LID (Evolution: senderPn / remoteJidAlt). */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsBoolean()
  fromMe!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  pushName?: string;

  /** Segundos unix (messageTimestamp de Evolution). */
  @IsInt()
  timestamp!: number;

  @IsString()
  @MaxLength(60)
  messageType!: string;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  text?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  quotedStanzaId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  quotedRemoteJid?: string;

  @IsOptional()
  @IsIn(['audio', 'image', 'video', 'document', 'sticker', 'location', 'contact', 'other'])
  mediaType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  transcription?: string;

  /** true cuando viene de BRE-37 (importación de historial): sin bot ni notificaciones. */
  @IsOptional()
  @IsBoolean()
  import?: boolean;
}

export class InboundEvolutionDto {
  @IsString()
  @Length(1, 200)
  eventId!: string;

  @IsString()
  @Length(1, 60)
  type!: string;

  @IsOptional()
  @IsISO8601()
  occurredAt?: string;

  @ValidateNested()
  @Type(() => EvolutionMessageDataDto)
  data!: EvolutionMessageDataDto;
}

/** n8n informa un mensaje que ENVIÓ por Evolution (bot o asesor desde Chatwoot) para evitar el eco. */
export class OutboundEvolutionMessageDto {
  @IsString()
  @Length(1, 60)
  instance!: string;

  @IsString()
  @Length(1, 200)
  messageId!: string;

  @IsString()
  @Length(5, 40)
  phone!: string;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  text?: string;

  @IsIn(['BOT', 'AGENT'])
  senderType!: 'BOT' | 'AGENT';

  @IsOptional()
  @IsISO8601()
  sentAt?: string;
}
