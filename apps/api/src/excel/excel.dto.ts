import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsOptional, IsUUID } from 'class-validator'
import { Small } from '../catalog/catalog.dto.js'

export const FIELDS = ['price', 'former', 'cost', 'barcode', 'stock'] as const
export type Field = (typeof FIELDS)[number]
const COLUMNS = ['sku', ...FIELDS, 'stockAtExport'] as const
export const FAULTS = ['NO_SKU', 'UNKNOWN', 'DUPLICATE', 'ARCHIVED', 'NOT_A_NUMBER', 'RANGE', 'FORMER_NOT_HIGHER', 'BARCODE', 'BARCODE_TAKEN', 'NOT_ALLOWED', 'NO_STOCK_AT_EXPORT', 'MOVED', 'RESERVED', 'FORMULA_WITHOUT_RESULT'] as const
export type Fault = (typeof FAULTS)[number]

export class ExcelQueryDto { @ApiPropertyOptional({ format: 'uuid', description: 'With its subcategories' }) @IsOptional() @Small() @IsUUID() categoryId?: string }
export class ExcelApplyDto { @ApiProperty({ format: 'uuid', description: 'From the check' }) @Small() @IsUUID() mark!: string }

export class RowChangeDto {
  @ApiProperty({ enum: FIELDS }) field!: Field
  @ApiProperty({ type: String, nullable: true, description: 'Prices in rials' }) before!: string | null
  @ApiProperty({ type: String, nullable: true }) after!: string | null
  @ApiProperty({ description: 'Five times as much or a fifth, or a former or buying price of five times the price: perhaps rials instead of tomans' }) jump!: boolean
}
export class RowFaultDto {
  @ApiProperty({ enum: COLUMNS }) column!: (typeof COLUMNS)[number]
  @ApiProperty({ enum: FAULTS }) code!: Fault
}
export class ExcelRowDto {
  @ApiProperty({ description: 'As Excel shows it' }) row!: number
  @ApiProperty() sku!: string
  @ApiProperty({ type: String, nullable: true }) productName!: string | null
  @ApiProperty({ type: [RowChangeDto] }) changes!: RowChangeDto[]
  @ApiProperty({ type: [RowFaultDto], description: 'With one of them, nothing of this row is changed' }) faults!: RowFaultDto[]
}
export class ExcelReportDto {
  @ApiProperty({ description: 'Send it with the same file to apply exactly this' }) mark!: string
  @ApiProperty({ description: 'The changes are written' }) applied!: boolean
  @ApiProperty({ description: 'They had been written before, by the same request' }) repeated!: boolean
  @ApiProperty() rows!: number
  @ApiProperty() changed!: number
  @ApiProperty() faulty!: number
  @ApiProperty({ type: [String], description: 'Columns that this program does not know' }) ignoredColumns!: string[]
  @ApiProperty({ type: [ExcelRowDto], description: 'Only rows with a change or a fault' }) lines!: ExcelRowDto[]
}
