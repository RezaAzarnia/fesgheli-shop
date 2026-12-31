import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform, Type } from 'class-transformer'
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator'
import { Clean, CleanOrNull, Small } from '../catalog/catalog.dto.js'
import { latinDigits } from '../common/digits.js'
import { PageQueryDto, Question } from '../products/products.dto.js'
import { IsDay } from './days.js'

export const RIALS = { type: String, example: '450000', description: 'Rials, as text. Whole tomans only' } as const
/** From nothing up to just under a hundred billion tomans, in whole tomans. */
export const WHOLE_TOMANS = /^(0|[1-9]\d{0,10}0)$/
export const EXPENSE_KINDS = ['RENT', 'SALARY', 'PACKAGING', 'SHIPPING', 'ADVERTISING', 'BILLS', 'OTHER'] as const
export type ExpenseKind = (typeof EXPENSE_KINDS)[number]

export class SupplierInputDto {
  @ApiProperty() @Clean() @IsString() @Length(2, 80) name!: string
  @ApiPropertyOptional({ type: String, nullable: true, description: 'As it is dialled; a landline too' }) @IsOptional() @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? latinDigits(value).trim() || null : value)) @IsString() @Matches(/^[0-9+() -]{3,40}$/) phone?: string | null
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @CleanOrNull() @IsString() @Length(1, 300) note?: string | null
  @ApiProperty() @IsBoolean() isActive!: boolean
}
export class SupplierUpdateDto extends SupplierInputDto { @ApiProperty({ description: 'The version that was being looked at' }) @IsInt() @Min(1) version!: number }
export class SupplierDto {
  @ApiProperty() id!: string
  @ApiProperty() name!: string
  @ApiProperty({ type: String, nullable: true }) phone!: string | null
  @ApiProperty({ type: String, nullable: true }) note!: string | null
  @ApiProperty() isActive!: boolean
  @ApiProperty() version!: number
}

export class PurchaseLineInputDto {
  @ApiProperty({ format: 'uuid' }) @Small() @IsUUID() variantId!: string
  @ApiProperty() @IsInt() @Min(1) @Max(100_000) qty!: number
  @ApiPropertyOptional({ ...RIALS, nullable: true, description: 'Of one piece. For all lines or for none; only with costs.write' }) @IsOptional() @Matches(WHOLE_TOMANS) unitIrr?: string | null
}
export class PurchaseInputDto {
  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: String }) @IsOptional() @Small() @IsUUID() supplierId?: string | null
  @ApiPropertyOptional({ type: String, nullable: true, description: 'The number on the paper of the supplier' }) @IsOptional() @CleanOrNull() @IsString() @Length(1, 60) invoiceNo?: string | null
  @ApiProperty({ example: '2026-12-30', description: 'A day in Tehran, not in the future' }) @IsDay() boughtOn!: string
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @CleanOrNull() @IsString() @Length(1, 300) note?: string | null
  @ApiPropertyOptional({ ...RIALS, nullable: true, description: 'Transport and the like, spread over the lines by value. Only together with prices' }) @IsOptional() @Matches(WHOLE_TOMANS) extraIrr?: string | null
  @ApiProperty({ type: [PurchaseLineInputDto] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(200) @ArrayUnique((i: { variantId?: string }) => i?.variantId) @ValidateNested({ each: true }) @Type(() => PurchaseLineInputDto) items!: PurchaseLineInputDto[]
}
export class ReasonDto { @ApiProperty() @Clean() @IsString() @Length(3, 300) reason!: string }
export class PurchasesQueryDto extends PageQueryDto { @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @Small() @IsUUID() supplierId?: string }

export class PurchaseCardDto {
  @ApiProperty() id!: string
  @ApiProperty({ example: 'BUY-1001' }) number!: string
  @ApiProperty({ example: '2026-12-30' }) boughtOn!: string
  @ApiProperty({ type: String, nullable: true }) supplierName!: string | null
  @ApiProperty({ type: String, nullable: true }) invoiceNo!: string | null
  @ApiProperty({ description: 'Pieces of all lines' }) count!: number
  @ApiProperty() voided!: boolean
  @ApiProperty({ description: 'Whether it was recorded with prices' }) priced!: boolean
  @ApiPropertyOptional({ ...RIALS, nullable: true, description: 'Goods and extra costs. Only with costs.read; null: without prices' }) totalIrr?: string | null
}
export class PurchasePageDto { @ApiProperty({ type: [PurchaseCardDto] }) items!: PurchaseCardDto[]; @ApiProperty() total!: number }
export class PurchaseLineDto {
  @ApiProperty() variantId!: string
  @ApiProperty() productId!: string
  @ApiProperty() productName!: string
  @ApiProperty() colorName!: string
  @ApiProperty() sizeLabel!: string
  @ApiProperty() sku!: string
  @ApiProperty() qty!: number
  @ApiPropertyOptional({ ...RIALS, nullable: true, description: 'Only with costs.read' }) unitIrr?: string | null
  @ApiPropertyOptional({ ...RIALS, nullable: true, description: 'With its share of the extra costs. Only with costs.read' }) landedIrr?: string | null
}
export class PurchaseDto extends PurchaseCardDto {
  @ApiProperty({ type: [PurchaseLineDto] }) items!: PurchaseLineDto[]
  @ApiProperty({ type: String, nullable: true }) note!: string | null
  @ApiPropertyOptional({ ...RIALS, nullable: true, description: 'Only with costs.read' }) extraIrr?: string | null
  @ApiProperty() staffName!: string
  @ApiProperty() createdAt!: Date
  @ApiProperty({ type: Date, nullable: true }) voidedAt!: Date | null
  @ApiProperty({ type: String, nullable: true }) voidedBy!: string | null
  @ApiProperty({ type: String, nullable: true }) voidReason!: string | null
}

export class ExpenseInputDto {
  @ApiProperty({ example: '2026-12-30' }) @IsDay() spentOn!: string
  @ApiProperty({ enum: EXPENSE_KINDS }) @IsIn(EXPENSE_KINDS) kind!: ExpenseKind
  @ApiProperty() @Clean() @IsString() @Length(2, 120) title!: string
  @ApiProperty(RIALS) @Matches(/^[1-9]\d{0,10}0$/) amountIrr!: string
}
export class ExpenseUpdateDto extends ExpenseInputDto { @ApiProperty() @IsInt() @Min(1) version!: number }
export class ExpenseVoidDto extends ReasonDto { @ApiProperty() @IsInt() @Min(1) version!: number }
export class ExpensesQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: EXPENSE_KINDS }) @IsOptional() @IsIn(EXPENSE_KINDS) kind?: ExpenseKind
  @ApiPropertyOptional({ example: '2026-12-01' }) @IsOptional() @IsDay({ future: true }) from?: string
  @ApiPropertyOptional({ example: '2026-12-30', description: 'This day included' }) @IsOptional() @IsDay({ future: true }) to?: string
}
export class ExpenseDto {
  @ApiProperty() id!: string
  @ApiProperty() spentOn!: string
  @ApiProperty({ enum: EXPENSE_KINDS }) kind!: ExpenseKind
  @ApiProperty() title!: string
  @ApiProperty(RIALS) amountIrr!: string
  @ApiProperty() staffName!: string
  @ApiProperty() version!: number
  @ApiProperty({ type: String, nullable: true, description: 'Taken back: it does not count' }) voidReason!: string | null
}
export class ExpensePageDto {
  @ApiProperty({ type: [ExpenseDto] }) items!: ExpenseDto[]
  @ApiProperty() total!: number
  @ApiProperty({ ...RIALS, description: 'The sum of everything that was asked for, not only of this page; without what was taken back' }) sumIrr!: string
}

export class GoodsQueryDto { @Question() q?: string; @ApiPropertyOptional({ description: 'A whole SKU or barcode, as a scanner sends it' }) @IsOptional() @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? latinDigits(value).trim().toUpperCase() : value)) @IsString() @MaxLength(40) code?: string }
export class GoodsItemDto {
  @ApiProperty() variantId!: string
  @ApiProperty() productId!: string
  @ApiProperty() productName!: string
  @ApiProperty() colorName!: string
  @ApiProperty() sizeLabel!: string
  @ApiProperty() sku!: string
  @ApiProperty({ type: String, nullable: true }) barcode!: string | null
  @ApiProperty(RIALS) priceIrr!: string
  @ApiProperty({ description: 'A published product and an offered variant' }) forSale!: boolean
  @ApiProperty({ type: Number, nullable: true, description: 'Only with inventory.read' }) available!: number | null
}
