import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Min,
  IsArray,
  IsUUID,
  IsNumber,
  ValidateIf,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import {
  PropertyStatus,
  PropertyType,
  Topography,
  Zone,
} from '@prisma/client';

export class UpdatePropertyDto {
  @IsString()
  @IsOptional()
  code?: string;

  @IsString()
  @IsOptional()
  address?: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @ValidateIf((o) => o.cityId !== undefined)
  @IsUUID()
  @IsNotEmpty()
  cityId?: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @ValidateIf((o) => o.referenceSector !== undefined)
  @IsString()
  @IsNotEmpty()
  referenceSector?: string;

  /** Referencia para ubicar la propiedad ("Cerca de la escuela del Milenio"). Vacía → null. */
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || null : value))
  @IsString()
  @IsOptional()
  locationReference?: string | null;

  @IsString()
  @IsOptional()
  locationUrl?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  constructionArea?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  landArea?: number;

  @IsBoolean()
  @IsOptional()
  hasBasicServices?: boolean;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  basicServices?: string[];

  @IsString()
  @IsOptional()
  features?: string;

  @IsEnum(PropertyType)
  @IsOptional()
  propertyType?: PropertyType;

  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsInt()
  @IsOptional()
  @Type(() => Number)
  constructionYears?: number;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  latitude?: number;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  longitude?: number;

  @IsEnum(Topography)
  @IsOptional()
  topography?: Topography;

  @IsEnum(Zone)
  @IsOptional()
  zone?: Zone;

  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsInt()
  @IsOptional()
  @Type(() => Number)
  cityTime?: number;

  @IsString()
  @IsOptional()
  observations?: string;

  // Descripciones públicas (lo que se envía/muestra al cliente). Vacío → null.
  @Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? null : value))
  @IsString()
  @IsOptional()
  publicShortDescription?: string | null;

  @Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? null : value))
  @IsString()
  @IsOptional()
  publicLongDescription?: string | null;

  @IsEnum(PropertyStatus)
  @IsOptional()
  status?: PropertyStatus;

  @IsUUID()
  @IsOptional()
  advisorId?: string;

  @IsString()
  @IsOptional()
  owner?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  price?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  maxPrice?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  minPrice?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  commission?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  salePrice?: number;

  @IsBoolean()
  @IsOptional()
  isPublic?: boolean;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @IsBoolean()
  @IsOptional()
  isFeatured?: boolean;

  /** El agente IA de clientes puede ofrecer esta propiedad (además de Pública + En venta). */
  @IsBoolean()
  @IsOptional()
  botEnabled?: boolean;

  @IsUrl({}, { message: 'facebookUrl must be a valid URL address' })
  @IsOptional()
  @ValidateIf((obj, value) => value !== '' && value !== null && value !== undefined)
  facebookUrl?: string;

  @IsUrl({}, { message: 'tiktokUrl must be a valid URL address' })
  @IsOptional()
  @ValidateIf((obj, value) => value !== '' && value !== null && value !== undefined)
  tiktokUrl?: string;

  @IsUrl({}, { message: 'instagramUrl must be a valid URL address' })
  @IsOptional()
  @ValidateIf((obj, value) => value !== '' && value !== null && value !== undefined)
  instagramUrl?: string;

  @IsUrl({}, { message: 'youtubeUrl must be a valid URL address' })
  @IsOptional()
  @ValidateIf((obj, value) => value !== '' && value !== null && value !== undefined)
  youtubeUrl?: string;

  @IsArray()
  @IsOptional()
  fileIds?: string[];

  @IsArray()
  @IsOptional()
  documentFileIds?: string[];

  @IsUUID()
  @IsOptional()
  @ValidateIf((obj, value) => value !== null && value !== undefined && value !== '')
  negotiationClientId?: string | null;
}
