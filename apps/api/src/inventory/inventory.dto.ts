import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform, Type } from 'class-transformer'
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min, NotEquals, ValidateNested } from 'class-validator'
import { CleanOrNull, Small } from '../catalog/catalog.dto.js'
import { latinDigits } from '../common/digits.js'
import { PageQueryDto, Question } from '../products/products.dto.js'

/** Those a person may use. Sales, returns and stocktakes write their own. */
export const REASONS = ['INITIAL', 'RECEIPT', 'ADJUSTMENT', 'DAMAGE'] as const
const ALL_REASONS = [...REASONS, 'SALE', 'RETURN', 'COUNT'] as const, STATES = ['IN_STOCK', 'LOW', 'OUT'] as const
const items = (t: object, k: string) => { for (const d of [IsArray(), ArrayMinSize(1), ArrayMaxSize(500), ArrayUnique((i: { variantId?: string }) => i?.variantId), ValidateNested({ each: true })]) (d as PropertyDecorator)(t, k) }

export class AdjustmentItemDto {
  @ApiProperty({ format: 'uuid' }) @Small() @IsUUID() variantId!: string
  @ApiProperty({ description: 'How many more (positive) or fewer (negative), never the new number', example: -2 }) @IsInt() @Min(-100_000) @Max(100_000) @NotEquals(0) delta!: number
  @ApiPropertyOptional({ description: 'The number the person saw. If it has changed since, nothing is written' }) @IsOptional() @IsInt() @Min(0) expectedOnHand?: number
}
export class AdjustmentDto {
  @ApiProperty({ enum: REASONS }) @IsIn(REASONS) reason!: (typeof REASONS)[number]
  @ApiPropertyOptional({ type: String, nullable: true, description: 'Needed for ADJUSTMENT and DAMAGE' }) @IsOptional() @CleanOrNull() @IsString() @Length(3, 300) note?: string | null
  @ApiProperty({ type: [AdjustmentItemDto] }) @items @Type(() => AdjustmentItemDto) items!: AdjustmentItemDto[]
}
export class CountItemDto {
  @ApiProperty({ format: 'uuid' }) @Small() @IsUUID() variantId!: string
  @ApiProperty({ description: 'What lies in the store room' }) @IsInt() @Min(0) @Max(1_000_000) counted!: number
  @ApiProperty({ description: 'The number that was shown when counting began' }) @IsInt() @Min(0) @Max(1_000_000) expectedOnHand!: number
}
export class CountDto {
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @CleanOrNull() @IsString() @Length(3, 300) note?: string | null
  @ApiProperty({ type: [CountItemDto] }) @items @Type(() => CountItemDto) items!: CountItemDto[]
}
export class ThresholdItemDto {
  @ApiProperty({ format: 'uuid' }) @Small() @IsUUID() variantId!: string
  @ApiProperty({ description: '0: only "out" is reported' }) @IsInt() @Min(0) @Max(10_000) lowStockThreshold!: number
}
export class ThresholdsDto { @ApiProperty({ type: [ThresholdItemDto] }) @items @Type(() => ThresholdItemDto) items!: ThresholdItemDto[] }

export class StockQueryDto extends PageQueryDto {
  @Question() q?: string
  @ApiPropertyOptional({ enum: STATES }) @IsOptional() @IsIn(STATES) state?: (typeof STATES)[number]
  @ApiPropertyOptional({ enum: ['true'], description: 'Only what customers can see: a published product, an offered variant' }) @IsOptional() @IsIn(['true']) forSale?: 'true'
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @Small() @IsUUID() productId?: string
  @ApiPropertyOptional({ format: 'uuid', description: 'With its subcategories' }) @IsOptional() @Small() @IsUUID() categoryId?: string
  @ApiPropertyOptional({ description: 'A whole SKU or barcode, as a scanner sends it' }) @IsOptional() @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? latinDigits(value).trim().toUpperCase() : value)) @IsString() @MaxLength(40) code?: string
}
export class MovementQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @Small() @IsUUID() variantId?: string
  @ApiPropertyOptional({ enum: ALL_REASONS }) @IsOptional() @IsIn(ALL_REASONS) reason?: (typeof ALL_REASONS)[number]
}

export class StockDto {
  @ApiProperty() variantId!: string
  @ApiProperty() productId!: string
  @ApiProperty() productName!: string
  @ApiProperty() productStatus!: string
  @ApiProperty() colorName!: string
  @ApiProperty() sizeLabel!: string
  @ApiProperty() sku!: string
  @ApiProperty({ type: String, nullable: true }) barcode!: string | null
  @ApiProperty({ description: 'The variant is offered' }) isActive!: boolean
  @ApiProperty({ description: 'In the store room' }) onHand!: number
  @ApiProperty({ description: 'Promised to orders' }) reserved!: number
  @ApiProperty() available!: number
  @ApiProperty() lowStockThreshold!: number
  @ApiProperty({ enum: STATES }) state!: string
  @ApiProperty({ description: 'false: nobody has entered a number yet' }) counted!: boolean
  @ApiProperty() updatedAt!: Date
}
export class StockPageDto {
  @ApiProperty({ type: [StockDto] }) items!: StockDto[]
  @ApiProperty() total!: number
}
export class MovementDto {
  @ApiProperty({ description: 'Grows with every movement' }) id!: string
  @ApiProperty() variantId!: string
  @ApiProperty() sku!: string
  @ApiProperty() productName!: string
  @ApiProperty() delta!: number
  @ApiProperty({ enum: ALL_REASONS }) reason!: string
  @ApiProperty({ description: 'In the store room afterwards' }) balanceAfter!: number
  @ApiProperty({ type: String, nullable: true }) note!: string | null
  @ApiProperty({ type: String, nullable: true }) staffName!: string | null
  @ApiProperty({ description: 'All rows of one request or stocktake have the same' }) operationId!: string
  @ApiProperty() createdAt!: Date
}
export class MovementPageDto {
  @ApiProperty({ type: [MovementDto] }) items!: MovementDto[]
  @ApiProperty() total!: number
}
const COUNT_RESULTS = ['COUNTED', 'MOVED', 'RESERVED', 'UNKNOWN'] as const
export class CountedLineDto {
  @ApiProperty() variantId!: string
  @ApiProperty({ enum: COUNT_RESULTS, description: 'Only COUNTED was written. MOVED: the stock has changed since it was shown. RESERVED: fewer than are promised to orders' }) result!: (typeof COUNT_RESULTS)[number]
  @ApiProperty({ type: Number, nullable: true, description: 'In the store room now' }) onHand!: number | null
}
export class CountedDto {
  @ApiProperty({ description: 'This request had been carried out before; nothing was changed now' }) repeated!: boolean
  @ApiProperty({ type: [CountedLineDto], description: 'In the order of the request' }) items!: CountedLineDto[]
}
export class AdjustedDto {
  @ApiProperty({ description: 'This request had been carried out before; nothing was changed now' }) repeated!: boolean
  @ApiProperty({ type: [MovementDto] }) movements!: MovementDto[]
}
