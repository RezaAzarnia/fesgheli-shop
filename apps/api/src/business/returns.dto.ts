import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, Min, ValidateNested } from 'class-validator'
import { Clean, CleanOrNull, Small } from '../catalog/catalog.dto.js'
import { PageQueryDto } from '../products/products.dto.js'
import { RIALS } from './purchases.dto.js'

export const RETURN_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const
export type ReturnStatus = (typeof RETURN_STATUSES)[number]
export const REFUND_METHODS = ['CARD_TO_CARD', 'CASH', 'GATEWAY', 'EXCHANGE'] as const
export type RefundMethod = (typeof REFUND_METHODS)[number]

export class ReturnLineInputDto {
  @ApiProperty({ format: 'uuid' }) @Small() @IsUUID() variantId!: string
  @ApiProperty() @IsInt() @Min(1) @Max(100) qty!: number
  @ApiProperty({ description: 'true: back into sellable stock; false: damaged, stays out of stock' }) @IsBoolean() sellable!: boolean
}

export class ReturnInputDto {
  @ApiProperty({ format: 'uuid' }) @Small() @IsUUID() orderId!: string
  @ApiProperty() @Clean() @IsString() @Length(3, 300) reason!: string
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @CleanOrNull() @IsString() @Length(1, 300) note?: string | null
  @ApiProperty({ type: [ReturnLineInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ArrayUnique((i: { variantId?: string }) => i?.variantId)
  @ValidateNested({ each: true })
  @Type(() => ReturnLineInputDto)
  items!: ReturnLineInputDto[]
}

export class ReturnDecisionDto {
  @ApiProperty({ enum: ['APPROVED', 'REJECTED'] }) @IsIn(['APPROVED', 'REJECTED']) decision!: 'APPROVED' | 'REJECTED'
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @CleanOrNull() @IsString() @Length(1, 300) note?: string | null
}

export class RefundInputDto {
  @ApiProperty({ format: 'uuid' }) @Small() @IsUUID() orderId!: string
  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: String }) @IsOptional() @Small() @IsUUID() returnId?: string | null
  @ApiProperty(RIALS) @Matches(/^[1-9]\d{0,10}0$/) amountIrr!: string
  @ApiProperty({ enum: REFUND_METHODS }) @IsIn(REFUND_METHODS) method!: RefundMethod
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @CleanOrNull() @IsString() @Length(1, 100) reference?: string | null
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @CleanOrNull() @IsString() @Length(1, 300) note?: string | null
}

export class ReturnsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: RETURN_STATUSES }) @IsOptional() @IsIn(RETURN_STATUSES) status?: ReturnStatus
}

export class ReturnItemDto {
  @ApiProperty() variantId!: string
  @ApiProperty() productName!: string
  @ApiProperty() colorName!: string
  @ApiProperty() sizeLabel!: string
  @ApiProperty() qty!: number
  @ApiProperty() sellable!: boolean
  @ApiProperty(RIALS) refundIrr!: string
}

export class ReturnDto {
  @ApiProperty() id!: string
  @ApiProperty() number!: string
  @ApiProperty() orderId!: string
  @ApiProperty() orderNumber!: string
  @ApiProperty({ enum: RETURN_STATUSES }) status!: ReturnStatus
  @ApiProperty() reason!: string
  @ApiProperty({ type: String, nullable: true }) note!: string | null
  @ApiProperty(RIALS) refundIrr!: string
  @ApiProperty() requestedByName!: string
  @ApiProperty({ type: String, nullable: true }) decidedByName!: string | null
  @ApiProperty({ type: String, nullable: true }) decisionNote!: string | null
  @ApiProperty() createdAt!: Date
  @ApiProperty({ type: Date, nullable: true }) decidedAt!: Date | null
  @ApiPropertyOptional({ type: String, nullable: true }) exchangeOrderId?: string | null
  @ApiProperty({ type: [ReturnItemDto] }) items!: ReturnItemDto[]
}

export class ExchangeLineInputDto {
  @ApiProperty({ format: 'uuid' }) @Small() @IsUUID() variantId!: string
  @ApiProperty() @IsInt() @Min(1) @Max(100) qty!: number
}

export class ExchangeInputDto {
  @ApiProperty({ enum: ['CASH', 'CARD_TERMINAL'], description: 'How any extra balance above the return credit is paid' }) @IsIn(['CASH', 'CARD_TERMINAL']) method!: 'CASH' | 'CARD_TERMINAL'
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @CleanOrNull() @IsString() @Length(1, 300) note?: string | null
  @ApiProperty({ type: [ExchangeLineInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ArrayUnique((i: { variantId?: string }) => i?.variantId)
  @ValidateNested({ each: true })
  @Type(() => ExchangeLineInputDto)
  items!: ExchangeLineInputDto[]
}

export class ExchangeResultDto {
  @ApiProperty({ type: ReturnDto }) ret!: ReturnDto
  @ApiProperty() exchangeOrderId!: string
  @ApiProperty() exchangeOrderNumber!: string
  @ApiProperty(RIALS) exchangeTotalIrr!: string
  @ApiProperty(RIALS) creditAppliedIrr!: string
  @ApiProperty(RIALS) differenceToCollectIrr!: string
  @ApiProperty(RIALS) remainingRefundDueIrr!: string
}

export class ReturnPageDto {
  @ApiProperty({ type: [ReturnDto] }) items!: ReturnDto[]
  @ApiProperty() total!: number
}

export class RefundDto {
  @ApiProperty() id!: string
  @ApiProperty() orderId!: string
  @ApiProperty() orderNumber!: string
  @ApiProperty(RIALS) amountIrr!: string
  @ApiProperty({ enum: REFUND_METHODS }) method!: RefundMethod
  @ApiProperty({ type: String, nullable: true }) reference!: string | null
  @ApiProperty({ type: String, nullable: true }) note!: string | null
  @ApiProperty() approvedByName!: string
  @ApiProperty() createdAt!: Date
}
