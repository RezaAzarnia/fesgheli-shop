import { ApiProperty } from '@nestjs/swagger'
import { IsBoolean, IsIn, IsInt, IsLatitude, IsLongitude, IsNumber, IsOptional, IsString, Length, Matches, Max, MaxLength, Min } from 'class-validator'
import { Clean, CleanOrNull } from '../catalog/catalog.dto.js'

/** As in the table "provinces"; a test compares them. */
export const PROVINCES = ['آذربایجان شرقی', 'آذربایجان غربی', 'اردبیل', 'اصفهان', 'البرز', 'ایلام', 'بوشهر', 'تهران', 'چهارمحال و بختیاری', 'خراسان جنوبی', 'خراسان رضوی', 'خراسان شمالی', 'خوزستان', 'زنجان', 'سمنان', 'سیستان و بلوچستان', 'فارس', 'قزوین', 'قم', 'کردستان', 'کرمان', 'کرمانشاه', 'کهگیلویه و بویراحمد', 'گلستان', 'گیلان', 'لرستان', 'مازندران', 'مرکزی', 'هرمزگان', 'همدان', 'یزد']
const TOMANS = /^(0|\d{1,11}0)$/, MONEY = { type: String, example: '450000', description: 'Rials, as text. Whole tomans only' } as const

export class AddressInputDto {
  @ApiProperty({ example: 'خانه' }) @Clean() @IsString() @Length(1, 40) title!: string
  @ApiProperty() @Clean() @IsString() @Length(3, 80) recipient!: string
  @ApiProperty({ example: '09120000000' }) @IsString() @MaxLength(40) phone!: string
  @ApiProperty({ enum: PROVINCES }) @Clean() @IsIn(PROVINCES) province!: string
  @ApiProperty() @Clean() @IsString() @Length(2, 60) city!: string
  @ApiProperty() @Clean() @IsString() @Length(8, 300) street!: string
  @ApiProperty({ example: '1234567890' }) @IsString() @Matches(/^[0-9۰-۹٠-٩]{10}$/) postalCode!: string
  @ApiProperty({ required: false, type: String, nullable: true, description: 'For the courier' }) @IsOptional() @CleanOrNull() @IsString() @Length(1, 200) note?: string | null
  @ApiProperty({ required: false, type: Number, nullable: true }) @IsOptional() @IsNumber() @IsLatitude() @Min(24) @Max(40.5) lat?: number | null
  @ApiProperty({ required: false, type: Number, nullable: true }) @IsOptional() @IsNumber() @IsLongitude() @Min(43.5) @Max(64) lng?: number | null
  @ApiProperty({ required: false, description: 'true makes it the default one. The only address always is' }) @IsOptional() @IsBoolean() isDefault?: boolean
}
export class AddressDto {
  @ApiProperty() id!: string
  @ApiProperty() title!: string
  @ApiProperty() recipient!: string
  @ApiProperty({ example: '+989120000000' }) phone!: string
  @ApiProperty() province!: string
  @ApiProperty() city!: string
  @ApiProperty() street!: string
  @ApiProperty() postalCode!: string
  @ApiProperty({ type: String, nullable: true }) note!: string | null
  @ApiProperty({ type: Number, nullable: true }) lat!: number | null
  @ApiProperty({ type: Number, nullable: true }) lng!: number | null
  @ApiProperty() isDefault!: boolean
}

export class ShippingInputDto {
  @ApiProperty({ example: 'پست پیشتاز' }) @Clean() @IsString() @Length(2, 60) name!: string
  @ApiProperty({ required: false, type: String, nullable: true, description: 'Shown below the name, such as the usual time' }) @IsOptional() @CleanOrNull() @IsString() @Length(1, 150) note?: string | null
  @ApiProperty(MONEY) @Matches(TOMANS) priceIrr!: string
  @ApiProperty({ ...MONEY, required: false, nullable: true, description: 'Free when the goods cost at least this. null: never' }) @IsOptional() @Matches(/^[1-9]\d{0,10}0$/) freeOverIrr?: string | null
  @ApiProperty({ required: false, type: String, nullable: true, description: 'Only for this province' }) @IsOptional() @CleanOrNull() @IsIn(PROVINCES) province?: string | null
  @ApiProperty({ required: false, type: String, nullable: true, description: 'Only for this city of the province' }) @IsOptional() @CleanOrNull() @IsString() @Length(2, 60) city?: string | null
  @ApiProperty() @IsInt() @Min(0) @Max(1000) sortOrder!: number
  @ApiProperty() @IsBoolean() isActive!: boolean
}
export class ShippingUpdateDto extends ShippingInputDto { @ApiProperty({ description: 'The version that was being looked at' }) @IsInt() @Min(1) version!: number }
export class ShippingDto {
  @ApiProperty() id!: string
  @ApiProperty() name!: string
  @ApiProperty({ type: String, nullable: true }) note!: string | null
  @ApiProperty(MONEY) priceIrr!: string
  @ApiProperty({ ...MONEY, nullable: true }) freeOverIrr!: string | null
  @ApiProperty({ type: String, nullable: true }) province!: string | null
  @ApiProperty({ type: String, nullable: true }) city!: string | null
  @ApiProperty() sortOrder!: number
  @ApiProperty() isActive!: boolean
  @ApiProperty() version!: number
}
