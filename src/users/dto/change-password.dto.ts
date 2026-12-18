import { IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator'

export class ChangePasswordDto {
  @IsOptional()
  @IsString()
  currentPassword?: string

  @IsString()
  @IsNotEmpty()
  @MinLength(10, { message: 'La contraseña debe tener al menos 10 caracteres' })
  newPassword: string
}
