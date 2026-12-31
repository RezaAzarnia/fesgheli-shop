import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import { IsBoolean, IsIn, IsInt, IsISO8601, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator'
import { Clean, CleanOrNull } from '../catalog/catalog.dto.js'
import { latinDigits } from '../common/digits.js'
import { RIALS, WHOLE_TOMANS } from './purchases.dto.js'

export const COUPON_KINDS = ['PERCENT', 'FIXED'] as const
export type CouponKind = (typeof COUPON_KINDS)[number]

export const normaliseCouponCode = (v: unknown) => (typeof v === 'string' ? latinDigits(v).trim().toUpperCase() : v)

export class CouponInputDto {
  @ApiProperty({ example: 'YAS10' })
  @Transform(({ value }: { value: unknown }) => normaliseCouponCode(value))
  @IsString()
  @Matches(/^[A-Z0-9_-]{3,32}$/)
  code!: string

  @ApiProperty({ enum: COUPON_KINDS })
  @IsIn(COUPON_KINDS)
  kind!: CouponKind

  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 1, maximum: 90 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(90)
  percent?: number | null

  @ApiPropertyOptional({ ...RIALS, nullable: true })
  @IsOptional()
  @Matches(/^[1-9]\d{0,10}0$/)
  amountIrr?: string | null

  @ApiPropertyOptional(RIALS)
  @IsOptional()
  @Matches(WHOLE_TOMANS)
  minGoodsIrr?: string

  @ApiPropertyOptional({ ...RIALS, nullable: true })
  @IsOptional()
  @Matches(/^[1-9]\d{0,10}0$/)
  maxDiscountIrr?: string | null

  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 1, maximum: 1_000_000 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  maxUses?: number | null

  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 1, maximum: 1_000 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1_000)
  maxUsesPerCustomer?: number | null

  @ApiProperty({ example: '2026-12-30T00:00:00.000Z' })
  @IsISO8601()
  startsAt!: string

  @ApiProperty({ example: '2027-01-30T23:59:59.000Z' })
  @IsISO8601()
  endsAt!: string

  @ApiProperty()
  @IsBoolean()
  isActive!: boolean

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @CleanOrNull()
  @IsString()
  @Length(1, 300)
  note?: string | null
}

export class CouponUpdateDto extends CouponInputDto {
  @ApiProperty() @IsInt() @Min(1) version!: number
}

export class CouponDto {
  @ApiProperty() id!: string
  @ApiProperty() code!: string
  @ApiProperty({ enum: COUPON_KINDS }) kind!: CouponKind
  @ApiProperty({ type: Number, nullable: true }) percent!: number | null
  @ApiProperty({ ...RIALS, nullable: true }) amountIrr!: string | null
  @ApiProperty(RIALS) minGoodsIrr!: string
  @ApiProperty({ ...RIALS, nullable: true }) maxDiscountIrr!: string | null
  @ApiProperty({ type: Number, nullable: true }) maxUses!: number | null
  @ApiProperty({ type: Number, nullable: true }) maxUsesPerCustomer!: number | null
  @ApiProperty() startsAt!: Date
  @ApiProperty() endsAt!: Date
  @ApiProperty() isActive!: boolean
  @ApiProperty({ type: String, nullable: true }) note!: string | null
  @ApiProperty({ description: 'Active orders using this coupon (excluding cancelled and expired)' }) usedCount!: number
  @ApiProperty() version!: number
}

export class ApplyCouponDto {
  @ApiProperty({ example: 'YAS10' })
  @Clean()
  @Transform(({ value }: { value: unknown }) => normaliseCouponCode(value))
  @IsString()
  @Matches(/^[A-Z0-9_-]{3,32}$/)
  code!: string
}
