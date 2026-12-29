import { Transform, type TransformFnParams } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

/** Todas las activas viajan al agente y al auditor en cada consulta. */
export const MAX_ACTIVE_INSTITUTIONS = 20;

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;
const trimOrNull = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() || null : value;

class CreditInstitutionFieldsDto {
  /** Tasa de interés anual en %. null = sin tasa cargada: el agente dice que es la vigente en ese momento. */
  @IsOptional()
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'La tasa debe ser un número con hasta 2 decimales' },
  )
  @Min(0.01, { message: 'La tasa debe ser mayor a 0' })
  @Max(100, { message: 'La tasa no puede pasar de 100' })
  interestRate?: number | null;

  /** % del avalúo que financia como máximo. null = el agente no menciona ningún porcentaje. */
  @IsOptional()
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'El porcentaje debe ser un número con hasta 2 decimales' },
  )
  @Min(1, { message: 'El porcentaje debe ser al menos 1' })
  @Max(100, { message: 'El porcentaje no puede pasar de 100' })
  financingPercent?: number | null;

  /** Lo que el agente puede decir de la institución. El auditor recorta los textos a 2000 caracteres. */
  @Transform(trimOrNull)
  @IsOptional()
  @IsString()
  @MaxLength(1500, {
    message: 'Las condiciones pueden tener hasta 1500 caracteres',
  })
  conditions?: string | null;

  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}

const NAME_LENGTH = { message: 'El nombre debe tener entre 2 y 120 caracteres' };

export class CreateCreditInstitutionDto extends CreditInstitutionFieldsDto {
  @Transform(trim)
  @IsString()
  @Length(2, 120, NAME_LENGTH)
  name!: string;
}

export class UpdateCreditInstitutionDto extends CreditInstitutionFieldsDto {
  @Transform(trim)
  @ValidateIf((o: UpdateCreditInstitutionDto) => o.name !== undefined)
  @IsString()
  @Length(2, 120, NAME_LENGTH)
  name?: string;
}
