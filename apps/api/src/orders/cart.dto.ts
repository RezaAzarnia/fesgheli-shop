import { ApiProperty } from '@nestjs/swagger'
import { IsInt, Max, Min } from 'class-validator'
import { PictureDto } from '../shop/shop.dto.js'

export const LINE_STATES = ['OK', 'FEWER', 'OUT', 'GONE'] as const
export type LineState = (typeof LINE_STATES)[number]
const RIALS = { type: String, example: '4500000', description: 'Rials' } as const

export class QtyDto { @ApiProperty({ minimum: 1, maximum: 10, description: 'The new quantity of the line, not a difference' }) @IsInt() @Min(1) @Max(10) qty!: number }

export class CartLineDto {
  @ApiProperty() variantId!: string
  @ApiProperty() slug!: string
  @ApiProperty() name!: string
  @ApiProperty() colorName!: string
  @ApiProperty() sizeLabel!: string
  @ApiProperty() qty!: number
  @ApiProperty({ enum: LINE_STATES, description: 'FEWER: there are fewer than wanted. OUT: sold out. GONE: no longer for sale. OUT and GONE do not count in the totals' }) state!: LineState
  @ApiProperty({ description: 'The largest quantity possible now, never more than 10' }) most!: number
  @ApiProperty(RIALS) priceIrr!: string
  @ApiProperty({ ...RIALS, nullable: true }) compareAtIrr!: string | null
  @ApiProperty({ ...RIALS, nullable: true, description: 'The price when the customer last changed this line, if it is another one now' }) earlierPriceIrr!: string | null
  @ApiProperty({ type: PictureDto, nullable: true }) picture!: PictureDto | null
}
export class CartDto {
  @ApiProperty({ type: [CartLineDto] }) lines!: CartLineDto[]
  @ApiProperty({ description: 'Pieces in all lines' }) count!: number
  @ApiProperty({ ...RIALS, description: 'Before the discounts of the goods' }) grossIrr!: string
  @ApiProperty(RIALS) discountIrr!: string
  @ApiProperty(RIALS) totalIrr!: string
  @ApiProperty({ description: 'Every line can be ordered as it is' }) ready!: boolean
}
