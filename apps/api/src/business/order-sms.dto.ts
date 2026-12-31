import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsBoolean, IsIn, IsInt, IsString, Length, Min } from 'class-validator'
import { Clean } from '../catalog/catalog.dto.js'

export const SMS_EVENTS = ['ORDER_PAID', 'ORDER_SHIPPED', 'ORDER_CANCELLED', 'RETURN_APPROVED'] as const
export type SmsEvent = (typeof SMS_EVENTS)[number]

export class SmsTemplateDto {
  @ApiProperty({ enum: SMS_EVENTS }) event!: SmsEvent
  @ApiProperty() body!: string
  @ApiProperty() isActive!: boolean
  @ApiProperty() version!: number
  @ApiProperty() updatedAt!: Date
}

export class SmsTemplateUpdateDto {
  @ApiProperty() @Clean() @IsString() @Length(5, 300) body!: string
  @ApiProperty() @IsBoolean() isActive!: boolean
  @ApiProperty() @IsInt() @Min(1) version!: number
}

export class SmsLogDto {
  @ApiProperty() id!: string
  @ApiProperty() orderId!: string
  @ApiProperty() orderNumber!: string
  @ApiProperty({ enum: SMS_EVENTS }) event!: SmsEvent
  @ApiProperty({ enum: ['QUEUED', 'SENT', 'FAILED', 'SKIPPED'] }) status!: string
  @ApiProperty() body!: string
  @ApiPropertyOptional({ type: String, nullable: true }) provider!: string | null
  @ApiPropertyOptional({ type: String, nullable: true }) error!: string | null
  @ApiProperty() createdAt!: Date
  @ApiPropertyOptional({ type: Date, nullable: true }) sentAt!: Date | null
}

export class SmsOverviewDto {
  @ApiProperty({ description: 'Current SMS provider configured on the server; real SMS is disabled until configured and approved by the owner' })
  provider!: string
  @ApiProperty({ type: [SmsTemplateDto] }) templates!: SmsTemplateDto[]
  @ApiProperty({ type: [SmsLogDto] }) logs!: SmsLogDto[]
}

export class SmsTestQueueDto {
  @ApiProperty({ enum: SMS_EVENTS }) @IsIn(SMS_EVENTS) event!: SmsEvent
  @ApiProperty() @IsString() orderNumber!: string
}
