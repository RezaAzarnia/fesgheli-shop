import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, Min, ValidateNested } from 'class-validator'
import { Clean, CleanOrNull, Small } from '../catalog/catalog.dto.js'
import { PageQueryDto } from '../products/products.dto.js'
import { RIALS, WHOLE_TOMANS } from './purchases.dto.js'

export const IN_STORE_METHODS = ['CASH', 'CARD_TERMINAL'] as const
export type InStoreMethod = (typeof IN_STORE_METHODS)[number]

export class InStoreLineInputDto {
  @ApiProperty({ format: 'uuid' }) @Small() @IsUUID() variantId!: string
  @ApiProperty() @IsInt() @Min(1) @Max(100) qty!: number
  @ApiPropertyOptional({ ...RIALS, nullable: true, description: 'Optional override price per piece; defaults to current selling price' })
  @IsOptional()
  @Matches(/^[1-9]\d{0,10}0$/)
  unitPriceIrr?: string | null
}

export class InStoreSaleInputDto {
  @ApiProperty({ enum: IN_STORE_METHODS }) @IsIn(IN_STORE_METHODS) method!: InStoreMethod
  @ApiPropertyOptional({ ...RIALS, description: 'Whole-order discount in rials (whole tomans)' })
  @IsOptional()
  @Matches(WHOLE_TOMANS)
  discountIrr?: string
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @CleanOrNull() @IsString() @Length(1, 300) note?: string | null
  @ApiProperty({ type: [InStoreLineInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ArrayUnique((i: { variantId?: string }) => i?.variantId)
  @ValidateNested({ each: true })
  @Type(() => InStoreLineInputDto)
  items!: InStoreLineInputDto[]
}

export class InStoreVoidDto {
  @ApiProperty() @Clean() @IsString() @Length(3, 300) reason!: string
  @ApiProperty() @IsInt() @Min(1) version!: number
}

export class InStoreQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: IN_STORE_METHODS }) @IsOptional() @IsIn(IN_STORE_METHODS) method?: InStoreMethod
}

export class InStoreSaleDto {
  @ApiProperty() id!: string
  @ApiProperty() number!: string
  @ApiProperty() status!: string
  @ApiProperty({ enum: IN_STORE_METHODS }) method!: InStoreMethod
  @ApiProperty() count!: number
  @ApiProperty(RIALS) itemsGrossIrr!: string
  @ApiProperty(RIALS) discountIrr!: string
  @ApiProperty(RIALS) totalIrr!: string
  @ApiProperty() placedAt!: Date
  @ApiProperty() recordedByName!: string
  @ApiProperty() version!: number
}

export class InStoreSalePageDto {
  @ApiProperty({ type: [InStoreSaleDto] }) items!: InStoreSaleDto[]
  @ApiProperty() total!: number
}
