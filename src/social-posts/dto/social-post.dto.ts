import { PostSourceType, SocialPlatform, WhatsappLineCode } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class CreateSocialPostDto {
  @IsEnum(SocialPlatform) platform!: SocialPlatform;
  @IsOptional() @IsEnum(PostSourceType) sourceType?: PostSourceType;
  /** URL de la publicación (FB, IG o TikTok). El backend resuelve el id. */
  @IsOptional() @IsString() @MaxLength(600) url?: string;
  /** Id de la publicación si ya se conoce (avanzado / WhatsApp). */
  @IsOptional() @IsString() @MaxLength(200) externalPostId?: string;
  @IsUUID() propertyId!: string;
  @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @Length(1, 60, { each: true }) keywords!: string[];
  @IsOptional() @IsBoolean() matchAnyComment?: boolean;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(1000) dmTemplate?: string | null;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) @MaxLength(300, { each: true }) publicReplyVariants?: string[];
  @IsOptional() @IsBoolean() autoReplyEnabled?: boolean;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsISO8601() startsAt?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsISO8601() endsAt?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsEnum(WhatsappLineCode) waChannel?: WhatsappLineCode | null;
}

export class UpdateSocialPostDto {
  @IsOptional() @IsString() @MaxLength(600) url?: string;
  @IsOptional() @IsString() @MaxLength(200) externalPostId?: string;
  @IsOptional() @IsUUID() propertyId?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @Length(1, 60, { each: true }) keywords?: string[];
  @IsOptional() @IsBoolean() matchAnyComment?: boolean;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(1000) dmTemplate?: string | null;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) @MaxLength(300, { each: true }) publicReplyVariants?: string[];
  @IsOptional() @IsBoolean() autoReplyEnabled?: boolean;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsISO8601() startsAt?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsISO8601() endsAt?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsEnum(WhatsappLineCode) waChannel?: WhatsappLineCode | null;
}

export class TestMatchDto {
  @IsEnum(SocialPlatform) platform!: SocialPlatform;
  @IsOptional() @IsString() @MaxLength(200) externalPostId?: string;
  @IsString() @Length(1, 1000) text!: string;
  @IsOptional() @IsString() @MaxLength(120) authorName?: string;
}

export class PropertyKeywordsDto {
  @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @Length(1, 60, { each: true }) keywords!: string[];
}

export class ListSocialPostsQuery {
  @IsOptional() @IsEnum(SocialPlatform) platform?: SocialPlatform;
  @IsOptional() @IsUUID() propertyId?: string;
  @IsOptional() @Type(() => String) @IsString() active?: string;
}
