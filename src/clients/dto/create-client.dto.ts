import { IsBoolean, IsDate, IsEmail, IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID, MinLength, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';
import { AlertsPreference } from '@prisma/client';

export class CreateClientDto {
  @IsString()
  @IsNotEmpty()
  firstName: string;

  /** Opcional: hay clientes de los que solo se sabe el nombre. */
  @IsString()
  @IsOptional()
  lastName?: string;

  @IsEmail()
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  @MinLength(6)
  password?: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(10)
  phone: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  @MinLength(10)
  @MaxLength(13)
  ruc?: string;

  @IsDate()
  @IsOptional()
  @Type(() => Date)
  birthDate?: Date;

  @IsUUID()
  @IsOptional()
  userId?: string;

  @IsBoolean()
  @IsOptional()
  lastLogin?: boolean;

  @IsString()
  @IsOptional()
  notes?: string;

  @IsString()
  @IsOptional()
  interestDescription?: string;

  /** Avisos de nuevas propiedades: DEFAULT, REQUESTED (pidió avisos) u OPTED_OUT (no desea recibirlos). */
  @IsEnum(AlertsPreference)
  @IsOptional()
  alertsPreference?: AlertsPreference;
}
