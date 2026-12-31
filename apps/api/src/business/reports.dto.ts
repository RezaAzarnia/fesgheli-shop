import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsOptional } from 'class-validator'
import { IsDay } from './days.js'
import { RIALS } from './purchases.dto.js'

export class ReportQueryDto {
  @ApiPropertyOptional({ example: '2026-12-01' }) @IsOptional() @IsDay({ future: true }) from?: string
  @ApiPropertyOptional({ example: '2026-12-31' }) @IsOptional() @IsDay({ future: true }) to?: string
}

export class ChannelSummaryDto {
  @ApiProperty() orders!: number
  @ApiProperty() pieces!: number
  @ApiProperty(RIALS) goodsIrr!: string
  @ApiProperty(RIALS) shippingIrr!: string
  @ApiProperty(RIALS) discountsIrr!: string
  @ApiProperty(RIALS) refundsIrr!: string
  @ApiProperty(RIALS) netSalesIrr!: string
}

export class BestSellerDto {
  @ApiProperty() variantId!: string
  @ApiProperty() productName!: string
  @ApiProperty() colorName!: string
  @ApiProperty() sizeLabel!: string
  @ApiProperty() sku!: string
  @ApiProperty() pieces!: number
  @ApiProperty(RIALS) revenueIrr!: string
}

export class DailySalesDto {
  @ApiProperty({ example: '2026-12-30' }) day!: string
  @ApiProperty() orders!: number
  @ApiProperty(RIALS) netSalesIrr!: string
}

export class SalesReportDto {
  @ApiProperty() from!: string
  @ApiProperty() to!: string
  @ApiProperty() orders!: number
  @ApiProperty() pieces!: number
  @ApiProperty(RIALS) goodsGrossIrr!: string
  @ApiProperty(RIALS) discountsIrr!: string
  @ApiProperty(RIALS) shippingIrr!: string
  @ApiProperty(RIALS) refundsIrr!: string
  @ApiProperty(RIALS) netSalesIrr!: string
  @ApiProperty(RIALS) expensesIrr!: string
  @ApiPropertyOptional({ ...RIALS, nullable: true, description: 'Only with costs.read' }) cogsIrr?: string | null
  @ApiPropertyOptional({ description: 'Lines sold without a known buying price; never treated as zero. Only with costs.read' }) unknownCostLines?: number
  @ApiPropertyOptional({ ...RIALS, nullable: true, description: 'Only with costs.read' }) grossProfitIrr?: string | null
  @ApiPropertyOptional({ ...RIALS, nullable: true, description: 'Only with costs.read' }) netProfitIrr?: string | null
  @ApiProperty({ type: ChannelSummaryDto }) online!: ChannelSummaryDto
  @ApiProperty({ type: ChannelSummaryDto }) inStore!: ChannelSummaryDto
  @ApiProperty({ type: [DailySalesDto] }) byDay!: DailySalesDto[]
  @ApiProperty({ type: [BestSellerDto] }) bestSellers!: BestSellerDto[]
}
