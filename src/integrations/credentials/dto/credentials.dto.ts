import { IsBoolean, IsIn, IsNotEmpty, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';

export const PROVIDER_VALUES = ['META', 'TIKTOK', 'WHATSAPP', 'GOOGLE'] as const;

/** Datos editables de un proveedor. Los secretos vacíos no borran el guardado. */
export class UpdateCredentialSettingsDto {
  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  secrets?: Record<string, unknown>;
}

export class OAuthCallbackDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  code!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  state!: string;
}

export class MetaManualDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  userToken!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  pageId?: string;
}

export class MetaPageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  pageId!: string;
}

export class WhatsAppTokenDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  token!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  phoneNumberId?: string;
}

export class SubscribeWebhooksDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  callbackUrl!: string;
}

// ── Internos (n8n) ───────────────────────────────────────────────────────────────────

export class InternalTokenDto {
  @IsIn(PROVIDER_VALUES as unknown as string[])
  provider!: (typeof PROVIDER_VALUES)[number];

  @IsOptional()
  @IsBoolean()
  force?: boolean;
}

export class MetaWebhookVerifyDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  mode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(256)
  verifyToken?: string;

  @IsOptional()
  @IsString()
  @MaxLength(256)
  challenge?: string;
}

/** Ejemplo enviado desde el botón "Probar" del panel de Webhooks de Meta (BRE-10 lo reconoce por entry.id = "0"). */
export class MetaWebhookTestDto {
  @IsIn(['page', 'instagram'])
  object!: string;

  @IsString()
  @MaxLength(64)
  field!: string;
}

export class MetaVerifySignatureDto {
  @IsString()
  @MaxLength(2_000_000)
  rawBodyBase64!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  signature?: string;
}
