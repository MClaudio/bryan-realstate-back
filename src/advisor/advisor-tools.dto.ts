import { IsOptional, IsString, IsUUID, Length, MaxLength } from 'class-validator';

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
