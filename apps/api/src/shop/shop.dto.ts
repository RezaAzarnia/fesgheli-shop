import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform, Type } from 'class-transformer'
import { ArrayMaxSize, ArrayUnique, IsArray, IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, MaxLength, Min } from 'class-validator'
import { ATTRIBUTE_GROUPS, SLUG } from '../catalog/catalog.dto.js'
import { cleanName } from '../common/persian.js'
import { MediaSourceDto } from '../media/media.dto.js'
import { GENDERS, type Gender, Question, SpecDto } from '../products/products.dto.js'

export const SORTS = ['relevance', 'newest', 'cheap', 'expensive', 'discount'] as const
export const STOCK = ['IN_STOCK', 'LOW', 'OUT'] as const
export type Stock = (typeof STOCK)[number]
const RIALS = { type: String, example: '3900000', description: 'Rials, as text' }, MONEY = /^\d{1,12}$/
/** May be given several times: ?size=40&size=45. One of them has to be true. */
const Several = (o: { description: string; example?: string }, max = 20, ...rules: PropertyDecorator[]) => (t: object, k: string) => {
  for (const d of [ApiPropertyOptional({ type: [String], maxItems: max, ...o }), IsOptional(), Transform(({ value }: { value: unknown }) => (Array.isArray(value) ? value : [value]).map((v: unknown) => (typeof v === 'string' && v.length <= 120 ? cleanName(v) : v))), IsArray(), ArrayMaxSize(max), ArrayUnique(), IsString({ each: true }), Length(1, 120, { each: true }), ...rules]) (d as PropertyDecorator)(t, k)
}
const Yes = (description: string) => (t: object, k: string) => { for (const d of [ApiPropertyOptional({ enum: ['true'], description }), IsOptional(), IsIn(['true'])]) (d as PropertyDecorator)(t, k) }
const OfPage = (max: number) => (t: object, k: string) => { for (const d of [ApiPropertyOptional({ type: Number, minimum: 1, maximum: max }), IsOptional(), Type(() => Number), IsInt(), Min(1), Max(max)]) (d as PropertyDecorator)(t, k) }

export class ShopQueryDto {
  @Question() q?: string
  @Several({ description: 'Address of a category, with its subcategories' }, 20, Matches(SLUG, { each: true })) category?: string[]
  @ApiPropertyOptional({ description: 'Address of a collection' }) @IsOptional() @IsString() @MaxLength(100) @Matches(SLUG) collection?: string
  @Several({ description: 'Address of a brand' }, 20, Matches(SLUG, { each: true })) brand?: string[]
  @ApiPropertyOptional({ enum: GENDERS, description: 'GIRLS and BOYS include UNISEX' }) @IsOptional() @IsIn(GENDERS) gender?: Gender
  @Several({ description: 'From and to, in months', example: '3-6' }, 10, Matches(/^\d{1,3}-\d{1,3}$/, { each: true })) age?: string[]
  @Several({ description: 'Label of a size', example: '40' }) size?: string[]
  @Several({ description: 'Family of colours' }) color?: string[]
  @Several({ description: 'Group and code. One of each named group has to be true', example: 'FABRIC:organic' }, 20, Matches(new RegExp(`^(${ATTRIBUTE_GROUPS.join('|')}):[a-z0-9-]{1,40}$`), { each: true })) attribute?: string[]
  @ApiPropertyOptional(RIALS) @IsOptional() @Matches(MONEY) minPriceIrr?: string
  @ApiPropertyOptional(RIALS) @IsOptional() @Matches(MONEY) maxPriceIrr?: string
  @Yes('Only goods that can be bought now') inStock?: 'true'
  @Yes('Only goods with a former price') discount?: 'true'
  @ApiPropertyOptional({ enum: SORTS, description: 'Left out: relevance with q, the order of the collection in a hand-made one, otherwise newest' }) @IsOptional() @IsIn(SORTS) sort?: (typeof SORTS)[number]
  @OfPage(1000) page?: number
  @OfPage(48) pageSize?: number
  @Yes('Also count what each filter would give. Asked for once, not with every next page') facets?: 'true'
}
export class RedirectQueryDto { @ApiProperty({ example: '/product/old-name' }) @IsString() @MaxLength(200) @Matches(/^\/[a-z0-9/-]*$/) path!: string }

export class PictureDto {
  @ApiProperty({ type: String, nullable: true }) altText!: string | null
  @ApiProperty({ type: String, nullable: true, description: 'Code of the colour it shows' }) color!: string | null
  @ApiProperty() width!: number
  @ApiProperty() height!: number
  @ApiProperty({ type: [MediaSourceDto], description: 'From small to large' }) sources!: MediaSourceDto[]
}
export class NamedDto {
  @ApiProperty() slug!: string
  @ApiProperty() name!: string
}
export class ShopColorDto {
  @ApiProperty() code!: string
  @ApiProperty() name!: string
  @ApiProperty() hex!: string
}
export class CardDto extends NamedDto {
  @ApiProperty({ type: String, nullable: true }) subtitle!: string | null
  @ApiProperty({ type: String, nullable: true }) brand!: string | null
  @ApiProperty({ enum: GENDERS, nullable: true, type: String }) gender!: string | null
  @ApiProperty({ ...RIALS, description: 'The lowest price among the variants that fit the filters' }) priceIrr!: string
  @ApiProperty({ ...RIALS, nullable: true, description: 'Former price of that same variant' }) compareAtIrr!: string | null
  @ApiProperty({ description: 'Other variants cost more: show "from"' }) severalPrices!: boolean
  @ApiProperty({ enum: STOCK, description: 'The best of the variants that fit the filters. The exact number is never given' }) stock!: Stock
  @ApiProperty({ type: [ShopColorDto] }) colors!: ShopColorDto[]
  @ApiProperty({ type: [PictureDto], description: 'The first two' }) pictures!: PictureDto[]
  @ApiProperty() publishedAt!: Date
}
class CountDto { @ApiProperty({ description: 'Goods that this choice would show, with the other filters as they are' }) count!: number }
export class SlugCountDto extends CountDto {
  @ApiProperty() slug!: string
  @ApiProperty() name!: string
}
export class GenderCountDto extends CountDto { @ApiProperty({ enum: GENDERS }) gender!: string }
export class AgeCountDto extends CountDto { @ApiProperty({ example: '3-6' }) age!: string }
export class SizeCountDto extends CountDto { @ApiProperty() label!: string }
export class ColorCountDto extends CountDto {
  @ApiProperty() family!: string
  @ApiProperty({ description: 'The first colour of the family' }) hex!: string
}
export class AttributeCountDto extends CountDto {
  @ApiProperty({ enum: ATTRIBUTE_GROUPS }) group!: string
  @ApiProperty() code!: string
  @ApiProperty() label!: string
}
export class FacetsDto {
  @ApiProperty({ type: [SlugCountDto] }) categories!: SlugCountDto[]
  @ApiProperty({ type: [SlugCountDto] }) brands!: SlugCountDto[]
  @ApiProperty({ type: [GenderCountDto] }) genders!: GenderCountDto[]
  @ApiProperty({ type: [AgeCountDto] }) ages!: AgeCountDto[]
  @ApiProperty({ type: [SizeCountDto] }) sizes!: SizeCountDto[]
  @ApiProperty({ type: [ColorCountDto] }) colors!: ColorCountDto[]
  @ApiProperty({ type: [AttributeCountDto] }) attributes!: AttributeCountDto[]
  @ApiProperty() inStock!: number
  @ApiProperty() discount!: number
  @ApiProperty({ ...RIALS, nullable: true }) minPriceIrr!: string | null
  @ApiProperty({ ...RIALS, nullable: true }) maxPriceIrr!: string | null
}
export class ShopPageDto {
  @ApiProperty({ type: [CardDto] }) items!: CardDto[]
  @ApiProperty() total!: number
  @ApiProperty({ type: FacetsDto, nullable: true, description: 'Only with facets=true. The counts may be up to 30 seconds old, and are left out while they cannot be had' }) facets!: FacetsDto | null
}
export class ShopCategoryDto extends NamedDto {
  @ApiProperty({ type: String, nullable: true }) seoTitle!: string | null
  @ApiProperty({ type: String, nullable: true }) seoDescription!: string | null
  @ApiProperty({ description: 'Published goods, those of the subcategories included' }) productCount!: number
}
export class ShopTopCategoryDto extends ShopCategoryDto { @ApiProperty({ type: [ShopCategoryDto] }) children!: ShopCategoryDto[] }
export class ShopCollectionDto extends NamedDto {
  @ApiProperty({ type: String, nullable: true }) seoTitle!: string | null
  @ApiProperty({ type: String, nullable: true }) seoDescription!: string | null
}
export class ShopVariantDto {
  @ApiProperty({ description: 'Goes into the cart' }) id!: string
  @ApiProperty({ description: 'Code of the colour' }) color!: string
  @ApiProperty({ description: 'Label of the size' }) size!: string
  @ApiProperty(RIALS) priceIrr!: string
  @ApiProperty({ ...RIALS, nullable: true }) compareAtIrr!: string | null
  @ApiProperty({ enum: STOCK }) stock!: Stock
}
export class ShopSizeDto {
  @ApiProperty() label!: string
  @ApiProperty({ type: Number, nullable: true }) minAgeMonths!: number | null
  @ApiProperty({ type: Number, nullable: true }) maxAgeMonths!: number | null
  @ApiProperty({ type: Number, nullable: true }) minHeightCm!: number | null
  @ApiProperty({ type: Number, nullable: true }) maxHeightCm!: number | null
}
export class ShopGuideDto {
  @ApiProperty() name!: string
  @ApiProperty({ type: [String] }) columns!: string[]
  @ApiProperty({ type: 'array', items: { type: 'array', items: { type: 'string' } } }) rows!: string[][]
  @ApiProperty({ type: String, nullable: true }) note!: string | null
}
export class ShopAttributeDto {
  @ApiProperty({ enum: ATTRIBUTE_GROUPS }) group!: string
  @ApiProperty() code!: string
  @ApiProperty() label!: string
}
export class ShopProductDto extends NamedDto {
  @ApiProperty({ type: String, nullable: true }) subtitle!: string | null
  @ApiProperty({ type: String, nullable: true, description: 'Plain text; an empty line starts a paragraph' }) description!: string | null
  @ApiProperty({ enum: GENDERS, nullable: true, type: String }) gender!: string | null
  @ApiProperty({ type: NamedDto, nullable: true }) brand!: NamedDto | null
  @ApiProperty({ type: [NamedDto], description: 'The way to the product: the main category, after its parent' }) path!: NamedDto[]
  @ApiProperty({ type: [ShopAttributeDto] }) attributes!: ShopAttributeDto[]
  @ApiProperty({ type: [SpecDto] }) specs!: SpecDto[]
  @ApiProperty({ type: [ShopColorDto] }) colors!: ShopColorDto[]
  @ApiProperty({ type: [ShopSizeDto] }) sizes!: ShopSizeDto[]
  @ApiProperty({ type: [ShopVariantDto], description: 'Only those for sale. A pair of colour and size that is not here does not exist' }) variants!: ShopVariantDto[]
  @ApiProperty({ type: [PictureDto] }) pictures!: PictureDto[]
  @ApiProperty({ type: ShopGuideDto, nullable: true }) sizeGuide!: ShopGuideDto | null
  @ApiProperty({ type: String, nullable: true }) seoTitle!: string | null
  @ApiProperty({ type: String, nullable: true }) seoDescription!: string | null
  @ApiProperty() publishedAt!: Date
}
export class RedirectDto { @ApiProperty({ example: '/product/new-name' }) toPath!: string }
