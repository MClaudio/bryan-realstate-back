import { LeadChannel, LeadStage } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class ListLeadsQuery {
  @IsOptional() @IsEnum(LeadStage) stage?: LeadStage;
  @IsOptional() @IsEnum(LeadChannel) source?: LeadChannel;
  @IsOptional() @IsString() @MaxLength(40) assignedUserId?: string; // uuid o "none"
  @IsOptional() @IsUUID() propertyId?: string;
  @IsOptional() @IsString() @MaxLength(80) q?: string;
  @IsOptional() @IsISO8601() from?: string;
  @IsOptional() @IsISO8601() to?: string;
  /** "true": leads abiertos sin primera respuesta hace más de 2 h */
  @IsOptional() @IsIn(['true', 'false']) unattended?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) pageSize?: number;
}

export class UpdateLeadDto {
  @IsOptional() @IsEnum(LeadStage) stage?: LeadStage;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() assignedUserId?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() propertyId?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(300) lostReason?: string | null;
  @IsOptional() @IsBoolean() botPaused?: boolean;
  @IsOptional() @IsString() @MaxLength(80) firstName?: string;
  @IsOptional() @IsString() @MaxLength(80) lastName?: string;
  @IsOptional() @ValidateIf((_, v) => v !== null && v !== '') @IsEmail() email?: string | null;
}

export class ConvertLeadDto {
  @IsString() @Length(1, 80) firstName!: string;
  @IsString() @Length(1, 80) lastName!: string;
  @IsString() @Length(7, 30) phone!: string;
  @IsOptional() @ValidateIf((_, v) => v !== null && v !== '') @IsEmail() email?: string | null;
}
