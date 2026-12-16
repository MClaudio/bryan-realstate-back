import {
  IsIn,
  IsISO8601,
  IsObject,
  IsOptional,
  IsString,
  Length,
  MaxLength,
} from 'class-validator';
import { IntegrationSource } from '@prisma/client';

/** Evento ya verificado y normalizado por n8n (sin claves de terceros). */
export class InboundEventDto {
  /** Id único del evento en su origen (comment_id, message id, …): da la idempotencia. */
  @IsString()
  @Length(1, 200)
  eventId!: string;

  /** p. ej. comment.created, message.created, conversation.status_changed, messages.upsert */
  @IsString()
  @Length(1, 60)
  type!: string;

  @IsOptional()
  @IsISO8601()
  occurredAt?: string;

  @IsObject()
  data!: Record<string, unknown>;
}

export class InboundCommentDto extends InboundEventDto {
  @IsIn([IntegrationSource.META, IntegrationSource.TIKTOK])
  source!: IntegrationSource;
}

export class HeartbeatDto {
  @IsIn(Object.values(IntegrationSource))
  source!: IntegrationSource;

  @IsOptional()
  @IsISO8601()
  lastEventAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  lastError?: string;

  @IsOptional()
  @IsISO8601()
  credentialExpiresAt?: string;

  /** Datos de estado no sensibles: quality rating, connectionState, límites de mensajería… */
  @IsOptional()
  @IsObject()
  meta?: Record<string, unknown>;
}
