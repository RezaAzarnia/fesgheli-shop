import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsOptional, IsString, MaxLength } from 'class-validator'
import { Clean } from '../catalog/catalog.dto.js'
import { PageQueryDto } from '../products/products.dto.js'
import { RIALS } from './purchases.dto.js'

export class CustomersQueryDto extends PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @Clean() @IsString() @MaxLength(60) q?: string
}

export class CustomerRowDto {
  @ApiProperty() id!: string
  @ApiProperty({ description: 'Masked unless caller has customers.pii' }) phone!: string
  @ApiProperty({ type: String, nullable: true }) fullName!: string | null
  @ApiProperty() status!: string
  @ApiProperty() orderCount!: number
  @ApiProperty(RIALS) totalSpentIrr!: string
  @ApiProperty() createdAt!: Date
}

export class CustomerPageDto {
  @ApiProperty({ type: [CustomerRowDto] }) items!: CustomerRowDto[]
  @ApiProperty() total!: number
}
