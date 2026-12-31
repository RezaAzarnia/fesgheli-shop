import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { ArrayMaxSize, IsArray, IsEmail, IsIn, IsInt, IsObject, IsOptional, IsString, Length, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator'
import { Clean, CleanOrNull } from '../catalog/catalog.dto.js'

/** Pictures the storefront can draw beside a sentence. */
export const TEXT_ICONS = ['leaf', 'sewing', 'colour', 'exchange', 'delivery', 'shield', 'support', 'gift'] as const

export class ShopPointDto {
  @ApiProperty({ enum: TEXT_ICONS }) @IsIn(TEXT_ICONS) icon!: (typeof TEXT_ICONS)[number]
  @ApiProperty() @Clean() @IsString() @Length(1, 60) title!: string
  @ApiProperty() @Clean() @IsString() @Length(1, 160) text!: string
}

export class ShopFaqDto {
  @ApiProperty() @Clean() @IsString() @Length(3, 180) question!: string
  @ApiProperty() @Clean() @IsString() @Length(3, 1000) answer!: string
}

export class ShopBannerDto {
  @ApiProperty() @Clean() @IsString() @Length(2, 80) title!: string
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @CleanOrNull() @IsString() @MaxLength(160) subtitle?: string | null
  @ApiProperty({ description: 'Relative /assets/... path or https:// URL' }) @Clean() @IsString() @Matches(/^(?:\/[A-Za-z0-9/_.-]+|https:\/\/[^\s"'<>]+)$/) @MaxLength(300) imageUrl!: string
  @ApiProperty({ description: 'Internal relative storefront link starting with /' }) @Clean() @IsString() @Matches(/^\/[A-Za-z0-9/_?=&%-]*$/) @MaxLength(160) linkTo!: string
}

const Line = (max: number, description: string): PropertyDecorator => (target, key) => {
  for (const d of [ApiPropertyOptional({ type: String, nullable: true, maxLength: max, description }), IsOptional(), CleanOrNull(), IsString(), MaxLength(max)]) d(target, key as string)
}
const Points = (description: string): PropertyDecorator => (target, key) => {
  for (const d of [ApiProperty({ type: [ShopPointDto], maxItems: 4, description }), IsArray(), ArrayMaxSize(4), IsObject({ each: true }), ValidateNested({ each: true }), Type(() => ShopPointDto)]) d(target, key as string)
}

export class ShopTextsUpdateDto {
  @Line(120, 'The bar above every page') announcement?: string | null
  @Line(60, 'The small label above the title of the home page') heroBadge?: string | null
  @Line(240, 'The sentence under the title of the home page') heroText?: string | null
  @Points('Why this shop: home page') benefits!: ShopPointDto[]
  @Points('Services: above the footer of every page') services!: ShopPointDto[]
  @Line(120, 'Under the buy button of every product') productNote?: string | null
  @Line(300, 'About the shop, in the footer') footerAbout?: string | null
  @Line(20, 'Telephone of the shop') @Matches(/^\+?[0-9۰-۹][0-9۰-۹ -]{3,18}$/) phone?: string | null
  @Line(80, 'When the telephone is answered') phoneHours?: string | null
  @Line(100, 'E-mail of the shop') @IsEmail() email?: string | null
  @Line(30, 'Instagram name, without @') @Matches(/^[A-Za-z0-9._]+$/) instagram?: string | null
  @Line(32, 'Telegram username, without @') @Matches(/^[A-Za-z0-9_]{5,32}$/) telegram?: string | null
  @Line(2000, 'Shipping terms shown on the FAQ/info page') shippingTerms?: string | null
  @Line(2000, 'Return and exchange rules shown on the FAQ/info page') returnTerms?: string | null
  @Line(80, 'Default SEO meta title') seoTitle?: string | null
  @Line(200, 'Default SEO meta description') seoDescription?: string | null
  @ApiPropertyOptional({ type: [ShopFaqDto], maxItems: 15, description: 'Frequently asked questions' }) @IsOptional() @IsArray() @ArrayMaxSize(15) @IsObject({ each: true }) @ValidateNested({ each: true }) @Type(() => ShopFaqDto) faqs?: ShopFaqDto[]
  @ApiPropertyOptional({ type: [ShopBannerDto], maxItems: 4, description: 'Optional homepage banners' }) @IsOptional() @IsArray() @ArrayMaxSize(4) @IsObject({ each: true }) @ValidateNested({ each: true }) @Type(() => ShopBannerDto) banners?: ShopBannerDto[]
  @ApiProperty({ description: 'The version that was being looked at; 0 when nothing was recorded yet' }) @IsInt() @Min(0) @Max(2_147_483_647) version!: number
}
export class AdminShopTextsDto extends ShopTextsUpdateDto {
  @ApiProperty({ type: String, nullable: true }) declare announcement: string | null
  @ApiProperty({ type: String, nullable: true }) declare heroBadge: string | null
  @ApiProperty({ type: String, nullable: true }) declare heroText: string | null
  @ApiProperty({ type: String, nullable: true }) declare productNote: string | null
  @ApiProperty({ type: String, nullable: true }) declare footerAbout: string | null
  @ApiProperty({ type: String, nullable: true }) declare phone: string | null
  @ApiProperty({ type: String, nullable: true }) declare phoneHours: string | null
  @ApiProperty({ type: String, nullable: true }) declare email: string | null
  @ApiProperty({ type: String, nullable: true }) declare instagram: string | null
  @ApiProperty({ type: String, nullable: true }) declare telegram: string | null
  @ApiProperty({ type: String, nullable: true }) declare shippingTerms: string | null
  @ApiProperty({ type: String, nullable: true }) declare returnTerms: string | null
  @ApiProperty({ type: String, nullable: true }) declare seoTitle: string | null
  @ApiProperty({ type: String, nullable: true }) declare seoDescription: string | null
  @ApiProperty({ type: [ShopFaqDto] }) declare faqs: ShopFaqDto[]
  @ApiProperty({ type: [ShopBannerDto] }) declare banners: ShopBannerDto[]
}
export class ShopTextsDto extends OmitType(AdminShopTextsDto, ['version']) {}
