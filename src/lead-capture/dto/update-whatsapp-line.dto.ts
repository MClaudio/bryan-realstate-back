import { BotMode } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Min,
  ValidateIf,
} from 'class-validator';

/** Datos editables de una línea de WhatsApp (sin secretos: apikey y tokens viven en n8n). */
export class UpdateWhatsappLineDto {
  @IsOptional()
  @IsString()
  @Length(2, 80)
  displayName?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Matches(/^\+?[0-9 ()-]{9,20}$/, { message: 'Teléfono inválido' })
  phoneE164?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  ownerUserId?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(1)
  chatwootInboxId?: number | null;

  @IsOptional()
  @IsEnum(BotMode)
  botMode?: BotMode;

  @IsOptional()
  @IsBoolean()
  captureOutgoing?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
