import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min } from 'class-validator'
import { cleanName } from '../common/persian.js'

/** The panel shows these lists whole, so they have an end. */
export const MAX_LIST = 500
export const SIZE_KINDS = ['AGE', 'NUMBER', 'TEXT', 'HEIGHT', 'FREE'] as const
export const ATTRIBUTE_GROUPS = ['FABRIC', 'SEASON', 'OCCASION'] as const
export type AttributeGroup = (typeof ATTRIBUTE_GROUPS)[number]
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/

const Clean = () => Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? cleanName(value) : value))
/** Ids are compared as text, so they are written as the database writes them. */
const Small = () => Transform(({ value }: { value: unknown }) => (Array.isArray(value) ? value.map(small) : small(value)))
const small = (v: unknown) => (typeof v === 'string' ? v.toLowerCase() : v)
/** An empty box of a form means "nothing". */
const CleanOrNull = () => Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? cleanName(value) || null : value))

class VersionDto { @ApiProperty({ description: 'The version that was being looked at' }) @IsInt() @Min(1) version!: number }
class ActiveDto extends VersionDto { @ApiProperty() @IsBoolean() isActive!: boolean }

export class OrderDto {
  @ApiProperty({ type: [String], format: 'uuid', description: 'Every entry of the list, in the new order' }) @Small() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(MAX_LIST) @ArrayUnique() @IsUUID(undefined, { each: true }) ids!: string[]
}

// brands
export class BrandCreateDto {
  @ApiProperty({ example: 'my-brand', description: 'Cannot be changed later' }) @IsString() @MaxLength(60) @Matches(SLUG) slug!: string
  @ApiProperty() @Clean() @IsString() @Length(1, 80) name!: string
}
export class BrandUpdateDto extends ActiveDto { @ApiProperty() @Clean() @IsString() @Length(1, 80) name!: string }
export class BrandDto extends BrandUpdateDto { @ApiProperty() id!: string; @ApiProperty() slug!: string }

// colours
class ColorFields {
  @ApiProperty() @Clean() @IsString() @Length(1, 60) name!: string
  @ApiProperty({ example: '#FAF5EC' }) @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.toUpperCase() : value)) @Matches(/^#[0-9A-F]{6}$/) hex!: string
  @ApiProperty({ description: 'What the customer filters by: several shades, one family' }) @Clean() @IsString() @Length(1, 40) family!: string
}
export class ColorCreateDto extends ColorFields { @ApiProperty({ example: 'CRM', description: 'Part of the SKU. Cannot be changed later' }) @Matches(/^[A-Z0-9]{2,6}$/) code!: string }
export class ColorUpdateDto extends ColorFields {
  @ApiProperty() @IsBoolean() isActive!: boolean
  @ApiProperty() @IsInt() @Min(1) version!: number
}
export class ColorDto extends ColorUpdateDto { @ApiProperty() id!: string; @ApiProperty() code!: string; @ApiProperty() sortOrder!: number }

// size guides
export class SizeGuideCreateDto {
  @ApiProperty() @Clean() @IsString() @Length(1, 80) name!: string
  @ApiProperty({ type: [String], example: ['سایز', 'قد', 'دور سینه'] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(10) @IsString({ each: true }) @Length(1, 40, { each: true }) columns!: string[]
  @ApiProperty({ type: 'array', items: { type: 'array', items: { type: 'string' } }, description: 'Each row has one text per column' }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(40) @IsArray({ each: true }) rows!: string[][]
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @CleanOrNull() @IsString() @MaxLength(500) note?: string | null
}
export class SizeGuideUpdateDto extends SizeGuideCreateDto {
  @ApiProperty() @IsBoolean() isActive!: boolean
  @ApiProperty() @IsInt() @Min(1) version!: number
}
export class SizeGuideDto extends SizeGuideUpdateDto {
  @ApiProperty() id!: string
  @ApiProperty({ type: String, nullable: true }) declare note: string | null
}

// size systems and sizes
class SizeSystemFields {
  @ApiProperty() @Clean() @IsString() @Length(1, 80) name!: string
  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true, description: 'The usual guide; a product may name its own' }) @IsOptional() @Small() @IsUUID() sizeGuideId?: string | null
}
export class SizeSystemCreateDto extends SizeSystemFields {
  @ApiProperty({ enum: SIZE_KINDS, description: 'Cannot be changed later' }) @IsIn(SIZE_KINDS) kind!: (typeof SIZE_KINDS)[number]
  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true, description: 'Only for goods of this brand. Cannot be changed later' }) @IsOptional() @Small() @IsUUID() brandId?: string | null
}
export class SizeSystemUpdateDto extends SizeSystemFields {
  @ApiProperty() @IsBoolean() isActive!: boolean
  @ApiProperty() @IsInt() @Min(1) version!: number
}
class SizeFields {
  @ApiProperty({ example: '۳ تا ۶ ماه' }) @Clean() @IsString() @Length(1, 40) label!: string
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @IsInt() @Min(0) @Max(216) minAgeMonths?: number | null
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @IsInt() @Min(1) @Max(216) maxAgeMonths?: number | null
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @IsInt() @Min(1) @Max(220) minHeightCm?: number | null
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @IsInt() @Min(1) @Max(220) maxHeightCm?: number | null
}
export class SizeCreateDto extends SizeFields { @ApiProperty({ example: '0306', description: 'Part of the SKU. Cannot be changed later' }) @Matches(/^[A-Z0-9]{1,8}$/) code!: string }
export class SizeUpdateDto extends SizeFields {
  @ApiProperty() @IsBoolean() isActive!: boolean
  @ApiProperty() @IsInt() @Min(1) version!: number
}
export class SizeDto extends SizeUpdateDto {
  @ApiProperty() id!: string; @ApiProperty() systemId!: string; @ApiProperty() code!: string; @ApiProperty() sortOrder!: number
  @ApiProperty({ type: Number, nullable: true }) declare minAgeMonths: number | null
  @ApiProperty({ type: Number, nullable: true }) declare maxAgeMonths: number | null
  @ApiProperty({ type: Number, nullable: true }) declare minHeightCm: number | null
  @ApiProperty({ type: Number, nullable: true }) declare maxHeightCm: number | null
}
export class SizeSystemDto extends SizeSystemUpdateDto {
  @ApiProperty() id!: string
  @ApiProperty({ enum: SIZE_KINDS }) kind!: string
  @ApiProperty({ type: String, nullable: true }) brandId!: string | null
  @ApiProperty({ type: String, nullable: true }) declare sizeGuideId: string | null
  @ApiProperty() sortOrder!: number
}
export class SizeSystemWithSizesDto extends SizeSystemDto { @ApiProperty({ type: [SizeDto] }) sizes!: SizeDto[] }

// attributes
export class AttributeCreateDto {
  @ApiProperty({ enum: ATTRIBUTE_GROUPS }) @IsIn(ATTRIBUTE_GROUPS) group!: AttributeGroup
  @ApiProperty({ example: 'waffle', description: 'Used in addresses of filtered lists. Cannot be changed later' }) @IsString() @MaxLength(40) @Matches(SLUG) code!: string
  @ApiProperty() @Clean() @IsString() @Length(1, 60) label!: string
}
export class AttributeUpdateDto extends ActiveDto { @ApiProperty() @Clean() @IsString() @Length(1, 60) label!: string }
export class AttributeDto extends AttributeUpdateDto {
  @ApiProperty() id!: string
  @ApiProperty({ enum: ATTRIBUTE_GROUPS }) group!: string
  @ApiProperty() code!: string
  @ApiProperty() sortOrder!: number
}
export class AttributeOrderDto extends OrderDto { @ApiProperty({ enum: ATTRIBUTE_GROUPS }) @IsIn(ATTRIBUTE_GROUPS) group!: AttributeGroup }

// categories
export class CategoryCreateDto {
  @ApiProperty({ example: 'rompers', description: 'Cannot be changed until old addresses can be redirected' }) @IsString() @MaxLength(60) @Matches(SLUG) slug!: string
  @ApiProperty() @Clean() @IsString() @Length(1, 80) name!: string
  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true, description: 'Empty: top level' }) @IsOptional() @Small() @IsUUID() parentId?: string | null
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @CleanOrNull() @IsString() @MaxLength(120) seoTitle?: string | null
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @CleanOrNull() @IsString() @MaxLength(300) seoDescription?: string | null
}
export class CategoryUpdateDto extends OmitType(CategoryCreateDto, ['slug']) {
  @ApiProperty() @IsBoolean() isVisible!: boolean
  @ApiProperty() @IsInt() @Min(1) version!: number
}
export class CategoryDto extends CategoryUpdateDto {
  @ApiProperty() id!: string; @ApiProperty() slug!: string; @ApiProperty() sortOrder!: number
  @ApiProperty({ type: String, nullable: true }) declare parentId: string | null
  @ApiProperty({ type: String, nullable: true }) declare seoTitle: string | null
  @ApiProperty({ type: String, nullable: true }) declare seoDescription: string | null
}
export class CategoryOrderDto extends OrderDto { @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true, description: 'Empty: the top level' }) @IsOptional() @Small() @IsUUID() parentId?: string | null }
