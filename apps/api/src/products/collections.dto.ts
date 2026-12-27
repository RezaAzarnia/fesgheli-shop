import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform, Type } from 'class-transformer'
import { ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsDate, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator'
import { Clean, CleanOrNull, SLUG, Small } from '../catalog/catalog.dto.js'
import { type Gender, GENDERS } from './products.dto.js'

export const COLLECTION_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const
export type CollectionStatus = (typeof COLLECTION_STATUSES)[number]

/** Every rule that is given must hold. */
export class RulesDto {
  @ApiPropertyOptional({ enum: GENDERS, nullable: true, description: 'Girls and boys include unisex' }) @IsOptional() @IsIn(GENDERS) gender?: Gender | null
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @IsInt() @Min(0) @Max(216) minAgeMonths?: number | null
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @IsInt() @Min(1) @Max(216) maxAgeMonths?: number | null
  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true, description: 'With its subcategories' }) @IsOptional() @Small() @IsUUID() categoryId?: string | null
  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true }) @IsOptional() @Small() @IsUUID() brandId?: string | null
  @ApiProperty({ type: [String], format: 'uuid', description: 'Of several values in one group one is enough' }) @Small() @IsArray() @ArrayMaxSize(40) @ArrayUnique() @IsUUID(undefined, { each: true }) attributeIds!: string[]
}
const Moment = () => Transform(({ value }: { value: unknown }) => (typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d{1,3})?)?Z$/.test(value) ? new Date(value) : value))
class CollectionFields {
  @ApiProperty() @Clean() @IsString() @Length(1, 80) name!: string
  @ApiPropertyOptional({ type: Date, nullable: true }) @IsOptional() @Moment() @IsDate() startsAt?: Date | null
  @ApiPropertyOptional({ type: Date, nullable: true }) @IsOptional() @Moment() @IsDate() endsAt?: Date | null
  @ApiPropertyOptional({ type: RulesDto, nullable: true, description: 'Only and always for an automatic collection' }) @IsOptional() @ValidateNested() @Type(() => RulesDto) rules?: RulesDto | null
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @CleanOrNull() @IsString() @MaxLength(120) seoTitle?: string | null
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @CleanOrNull() @IsString() @MaxLength(300) seoDescription?: string | null
}
export class CollectionCreateDto extends CollectionFields {
  @ApiProperty({ example: 'newborn', description: 'Cannot be changed later' }) @IsString() @MaxLength(60) @Matches(SLUG) slug!: string
  @ApiProperty({ description: 'Fills itself by rules. Cannot be changed later' }) @IsBoolean() isAutomatic!: boolean
}
export class CollectionUpdateDto extends CollectionFields { @ApiProperty() @IsInt() @Min(1) version!: number }
export class CollectionStatusDto {
  @ApiProperty({ enum: COLLECTION_STATUSES }) @IsIn(COLLECTION_STATUSES) status!: CollectionStatus
  @ApiProperty() @IsInt() @Min(1) version!: number
}
export class CollectionProductsDto {
  @ApiProperty({ type: [String], format: 'uuid', description: 'All goods of a hand-made collection, in order' }) @Small() @IsArray() @ArrayMaxSize(500) @ArrayUnique() @IsUUID(undefined, { each: true }) productIds!: string[]
  @ApiProperty() @IsInt() @Min(1) version!: number
}
export class CollectionDto {
  @ApiProperty() id!: string
  @ApiProperty() slug!: string
  @ApiProperty() name!: string
  @ApiProperty({ enum: COLLECTION_STATUSES }) status!: string
  @ApiProperty() isAutomatic!: boolean
  @ApiProperty({ type: Date, nullable: true }) startsAt!: Date | null
  @ApiProperty({ type: Date, nullable: true }) endsAt!: Date | null
  @ApiProperty({ type: RulesDto, nullable: true }) rules!: RulesDto | null
  @ApiProperty({ type: String, nullable: true }) seoTitle!: string | null
  @ApiProperty({ type: String, nullable: true }) seoDescription!: string | null
  @ApiProperty() version!: number
}
