import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
  MaxLength,
  Matches,
} from 'class-validator';
import { UserType } from '@prisma/client';

export class CreateUserDto {
  @IsString()
  @IsNotEmpty()
  firstName: string;

  @IsString()
  @IsNotEmpty()
  lastName: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/^[a-zA-Z]+$/, { message: 'Username must contain only letters' })
  username: string;

  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(10, { message: 'La contraseña debe tener al menos 10 caracteres' })
  password: string;

  @IsString()
  @IsOptional()
  @MinLength(10)
  phone?: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(10)
  @MaxLength(13)
  ruc: string;

  @IsEnum(UserType)
  @IsNotEmpty()
  type: UserType;

  @IsUUID()
  @IsOptional()
  profileId?: string;
}
