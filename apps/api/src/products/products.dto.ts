import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform, Type } from 'class-transformer'
import { ValidateIf, ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator'
import { Clean, CleanOrNull, SLUG, Small } from '../catalog/catalog.dto.js'
import { latinDigits } from '../common/digits.js'
import { cleanName } from '../common/persian.js'
import { MAX_QUESTION } from '../search/fold.js'
import { MediaDto } from '../media/media.dto.js'

export const GENDERS = ['GIRLS', 'BOYS', 'UNISEX'] as const
export type Gender = (typeof GENDERS)[number]
const STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const
/** Codes are typed or scanned: Persian digits, small letters and spaces at the ends are not mistakes. */
const Code = () => Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? latinDigits(value).trim().toUpperCase() || null : value))
const Ids = (max: number, description: string) => (t: object, k: string) => {
  for (const d of [ApiProperty({ type: [String], format: 'uuid', description, maxItems: max }), Small(), IsArray(), ArrayMaxSize(max), ArrayUnique(), IsUUID(undefined, { each: true })]) (d as PropertyDecorator)(t, k)
}
/** A forgotten field must not erase a price. */
const NullOnlyIfSaid = (field: string) => ValidateIf((o: Record<string, unknown>) => o[field] !== null)
const MONEY = /^\d{1,12}$/, MONEY_API = { type: String, example: '3900000', description: 'Rials, as text. Whole tomans only' }

export class SpecDto {
  @ApiProperty({ example: 'شست‌وشو' }) @Clean() @IsString() @Length(1, 60) label!: string
  @ApiProperty({ example: 'با آب سرد' }) @Clean() @IsString() @Length(1, 200) value!: string
}
export class ProductCreateDto {
  @ApiProperty() @Clean() @IsString() @Length(1, 120) name!: string
  @ApiProperty({ example: 'caramel-waffle-romper', description: 'After the first publication the old address leads to the new one' }) @IsString() @MaxLength(100) @Matches(SLUG) slug!: string
}
export class ProductUpdateDto extends ProductCreateDto {
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @CleanOrNull() @IsString() @MaxLength(160) subtitle?: string | null
  @ApiPropertyOptional({ type: String, nullable: true, description: 'Plain text; an empty line starts a paragraph' }) @IsOptional() @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? paragraphs(value) || null : value)) @IsString() @MaxLength(5000) description?: string | null
  @ApiPropertyOptional({ enum: GENDERS, nullable: true }) @IsOptional() @IsIn(GENDERS) gender?: Gender | null
  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true }) @IsOptional() @Small() @IsUUID() brandId?: string | null
  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true, description: 'Fixed once there are variants' }) @IsOptional() @Small() @IsUUID() sizeSystemId?: string | null
  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true }) @IsOptional() @Small() @IsUUID() sizeGuideId?: string | null
  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true, description: 'One of categoryIds' }) @IsOptional() @Small() @IsUUID() primaryCategoryId?: string | null
  @Ids(20, 'All categories of the product') categoryIds!: string[]
  @Ids(40, 'Fabric, season, occasion') attributeIds!: string[]
  @ApiProperty({ type: [SpecDto] }) @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => SpecDto) specs!: SpecDto[]
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @CleanOrNull() @IsString() @MaxLength(120) seoTitle?: string | null
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @CleanOrNull() @IsString() @MaxLength(300) seoDescription?: string | null
  @ApiPropertyOptional({ type: String, nullable: true, description: 'Other words customers use for it, for the search only' }) @IsOptional() @CleanOrNull() @IsString() @MaxLength(300) searchExtra?: string | null
  @ApiPropertyOptional({ description: 'Someone has compared the sizes with the garment. Left out: stays as it is' }) @IsOptional() @IsBoolean() sizeChecked?: boolean
  @ApiProperty() @IsInt() @Min(1) version!: number
}
export class SizePairDto {
  @ApiProperty({ format: 'uuid', description: 'A size the product has now' }) @Small() @IsUUID() from!: string
  @ApiProperty({ format: 'uuid', description: 'Its size in the new system' }) @Small() @IsUUID() to!: string
}
export class SizeSystemChangeDto {
  @ApiProperty({ format: 'uuid' }) @Small() @IsUUID() sizeSystemId!: string
  @ApiProperty({ type: [SizePairDto], description: 'Every size of the product once. Two old sizes cannot become one' }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(60) @ArrayUnique((s: SizePairDto) => s?.from) @ArrayUnique((s: SizePairDto) => s?.to) @ValidateNested({ each: true }) @Type(() => SizePairDto) sizes!: SizePairDto[]
  @ApiProperty() @IsInt() @Min(1) version!: number
}
export class ProductPictureDto {
  @ApiProperty({ format: 'uuid' }) @Small() @IsUUID() mediaId!: string
  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true, description: 'The colour it shows' }) @IsOptional() @Small() @IsUUID() colorId?: string | null
  @ApiPropertyOptional({ type: String, nullable: true, description: 'For people who cannot see it' }) @IsOptional() @CleanOrNull() @IsString() @MaxLength(160) altText?: string | null
}
export class ProductMediaUpdateDto {
  @ApiProperty({ type: [ProductPictureDto] }) @IsArray() @ArrayMaxSize(20) @ArrayUnique((i: ProductPictureDto) => i?.mediaId) @ValidateNested({ each: true }) @Type(() => ProductPictureDto) items!: ProductPictureDto[]
  @ApiProperty() @IsInt() @Min(1) version!: number
}
export class ProductStatusDto {
  @ApiProperty({ enum: STATUSES }) @IsIn(STATUSES) status!: (typeof STATUSES)[number]
  @ApiProperty() @IsInt() @Min(1) version!: number
}
const Page = (max: number) => (t: object, k: string) => { for (const d of [ApiPropertyOptional({ minimum: 1, maximum: max }), IsOptional(), Type(() => Number), IsInt(), Min(1), Max(max)]) (d as PropertyDecorator)(t, k) }
export class PageQueryDto {
  @Page(10_000) page?: number
  @Page(100) pageSize?: number
}
export const Question = () => (t: object, k: string) => { for (const d of [ApiPropertyOptional({ maxLength: MAX_QUESTION, description: 'Every word must be found: name, brand, category, colour, attribute, SKU, barcode' }), IsOptional(), IsString(), MaxLength(MAX_QUESTION)]) (d as PropertyDecorator)(t, k) }
export const PRODUCT_SORTS = ['newest', 'oldest', 'name', 'updated'] as const
export class ProductQueryDto extends PageQueryDto {
  @Question() q?: string
  @ApiPropertyOptional({ enum: PRODUCT_SORTS, description: '"updated": the product itself, not its prices. Left out: with q the goods that have it in their name first, then the newest' }) @IsOptional() @IsIn(PRODUCT_SORTS) sort?: (typeof PRODUCT_SORTS)[number]
  @ApiPropertyOptional({ enum: STATUSES }) @IsOptional() @IsIn(STATUSES) status?: (typeof STATUSES)[number]
  @ApiPropertyOptional({ enum: GENDERS }) @IsOptional() @IsIn(GENDERS) gender?: Gender
  @ApiPropertyOptional({ format: 'uuid', description: 'With its subcategories' }) @IsOptional() @Small() @IsUUID() categoryId?: string
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @Small() @IsUUID() brandId?: string
}

// variants
export class VariantsCreateDto {
  @Ids(30, 'Every colour is made in every size; pairs that exist are left alone') @ArrayMinSize(1) colorIds!: string[]
  @Ids(30, 'Sizes of the product\'s size system') @ArrayMinSize(1) sizeIds!: string[]
  @ApiProperty(MONEY_API) @Matches(MONEY) priceIrr!: string
  @ApiPropertyOptional({ ...MONEY_API, nullable: true }) @IsOptional() @Matches(MONEY) compareAtIrr?: string | null
}
export class VariantUpdateDto {
  @ApiProperty({ example: 'FES-113-CRM-0306' }) @Code() @Matches(/^[A-Z0-9][A-Z0-9._/-]{1,39}$/) sku!: string
  @ApiPropertyOptional({ type: String, nullable: true }) @Code() @IsOptional() @Matches(/^[0-9A-Z-]{4,32}$/) barcode?: string | null
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @IsInt() @Min(1) @Max(50_000) weightG?: number | null
  @ApiProperty() @IsBoolean() isActive!: boolean
  @ApiProperty() @IsInt() @Min(1) version!: number
}
class VariantRefDto {
  @ApiProperty({ format: 'uuid' }) @Small() @IsUUID() id!: string
  @ApiProperty() @IsInt() @Min(1) version!: number
}
export class PriceItemDto extends VariantRefDto {
  @ApiProperty(MONEY_API) @Matches(MONEY) priceIrr!: string
  @ApiProperty({ ...MONEY_API, nullable: true, description: 'Former price, higher than the price. null takes it away; leaving it out is an error' }) @NullOnlyIfSaid('compareAtIrr') @Matches(MONEY) compareAtIrr!: string | null
}
export class PricesDto { @ApiProperty({ type: [PriceItemDto] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @ArrayUnique((i: PriceItemDto) => i?.id) @ValidateNested({ each: true }) @Type(() => PriceItemDto) items!: PriceItemDto[] }
export class CostItemDto extends VariantRefDto { @ApiProperty({ ...MONEY_API, nullable: true, description: 'Rials, as text. null: unknown; leaving it out is an error' }) @NullOnlyIfSaid('costIrr') @Matches(MONEY) costIrr!: string | null }
export class CostsDto { @ApiProperty({ type: [CostItemDto] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @ArrayUnique((i: CostItemDto) => i?.id) @ValidateNested({ each: true }) @Type(() => CostItemDto) items!: CostItemDto[] }

// answers
export class VariantDto {
  @ApiProperty() id!: string
  @ApiProperty() colorId!: string
  @ApiProperty() colorName!: string
  @ApiProperty() sizeId!: string
  @ApiProperty() sizeLabel!: string
  @ApiProperty() sku!: string
  @ApiProperty({ type: String, nullable: true }) barcode!: string | null
  @ApiProperty({ description: 'Thirteen digits, but the last one does not fit the others' }) barcodeSuspicious!: boolean
  @ApiProperty(MONEY_API) priceIrr!: string
  @ApiProperty({ ...MONEY_API, nullable: true }) compareAtIrr!: string | null
  @ApiPropertyOptional({ ...MONEY_API, nullable: true, description: 'Only with costs.read. Empty: unknown' }) costIrr?: string | null
  @ApiProperty({ type: Number, nullable: true }) weightG!: number | null
  @ApiProperty() isActive!: boolean
  @ApiProperty() version!: number
}
export class ProductSummaryDto {
  @ApiProperty() id!: string
  @ApiProperty() number!: number
  @ApiProperty() slug!: string
  @ApiProperty() name!: string
  @ApiProperty({ enum: STATUSES }) status!: string
  @ApiProperty({ enum: GENDERS, nullable: true }) gender!: string | null
  @ApiProperty({ type: String, nullable: true }) brandId!: string | null
  @ApiProperty({ type: String, nullable: true }) primaryCategoryId!: string | null
  @ApiProperty({ type: String, nullable: true, description: 'The main picture, small' }) imageUrl!: string | null
  @ApiProperty({ description: 'Active ones' }) variantCount!: number
  @ApiProperty({ ...MONEY_API, nullable: true }) minPriceIrr!: string | null
  @ApiProperty({ ...MONEY_API, nullable: true }) maxPriceIrr!: string | null
  @ApiPropertyOptional({ description: 'In the store room, all variants together. Only in the list of products, and with inventory.read' }) onHand?: number
  @ApiProperty() updatedAt!: Date
  @ApiProperty() version!: number
}
export class ProductPageDto {
  @ApiProperty({ type: [ProductSummaryDto] }) items!: ProductSummaryDto[]
  @ApiProperty() total!: number
}
export class ProductMediaDto extends MediaDto {
  @ApiProperty({ type: String, nullable: true }) colorId!: string | null
  @ApiProperty({ type: String, nullable: true }) altText!: string | null
}
export class ProductDto {
  @ApiProperty() id!: string
  @ApiProperty() number!: number
  @ApiProperty() slug!: string
  @ApiProperty() name!: string
  @ApiProperty({ type: String, nullable: true }) subtitle!: string | null
  @ApiProperty({ type: String, nullable: true }) description!: string | null
  @ApiProperty({ enum: STATUSES }) status!: string
  @ApiProperty({ type: Date, nullable: true }) publishedAt!: Date | null
  @ApiProperty({ enum: GENDERS, nullable: true }) gender!: string | null
  @ApiProperty({ type: String, nullable: true }) brandId!: string | null
  @ApiProperty({ type: String, nullable: true }) sizeSystemId!: string | null
  @ApiProperty({ type: String, nullable: true }) sizeGuideId!: string | null
  @ApiProperty({ type: String, nullable: true }) primaryCategoryId!: string | null
  @ApiProperty({ type: [String] }) categoryIds!: string[]
  @ApiProperty({ type: [String] }) attributeIds!: string[]
  @ApiProperty({ type: [SpecDto] }) specs!: SpecDto[]
  @ApiProperty({ type: String, nullable: true }) seoTitle!: string | null
  @ApiProperty({ type: String, nullable: true }) seoDescription!: string | null
  @ApiProperty({ type: String, nullable: true }) searchExtra!: string | null
  @ApiProperty() createdAt!: Date
  @ApiProperty() updatedAt!: Date
  @ApiProperty() version!: number
  @ApiProperty({ type: [VariantDto] }) variants!: VariantDto[]
  @ApiProperty({ type: [ProductMediaDto] }) media!: ProductMediaDto[]
  @ApiProperty() sizeChecked!: boolean
  @ApiProperty({ type: [String], description: 'What it still needs before it can be published' }) missing!: string[]
}
export class PriceChangeDto {
  @ApiProperty() at!: Date
  @ApiProperty({ type: String, nullable: true }) staffName!: string | null
  @ApiProperty({ enum: ['MANUAL', 'BULK', 'IMPORT', 'PURCHASE'] }) reason!: string
  @ApiProperty(MONEY_API) priceIrr!: string
  @ApiProperty({ ...MONEY_API, nullable: true }) compareAtIrr!: string | null
  @ApiPropertyOptional({ ...MONEY_API, nullable: true, description: 'Only with costs.read' }) costIrr?: string | null
}

function paragraphs(s: string) { return s.replace(/\r\n?/g, '\n').split('\n').map(cleanName).join('\n').replace(/\n{3,}/g, '\n\n').trim() }
