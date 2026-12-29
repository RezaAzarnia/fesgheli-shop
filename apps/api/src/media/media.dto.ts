import { ApiProperty } from '@nestjs/swagger'

export class MediaSourceDto {
  @ApiProperty() width!: number
  @ApiProperty() url!: string
}
export class MediaDto {
  @ApiProperty() id!: string
  @ApiProperty({ enum: ['PENDING', 'READY', 'FAILED'] }) status!: string
  @ApiProperty({ enum: ['NOT_AN_IMAGE', 'TOO_LARGE', 'NOT_PROCESSED'], nullable: true }) failure!: string | null
  @ApiProperty({ type: Number, nullable: true }) width!: number | null
  @ApiProperty({ type: Number, nullable: true }) height!: number | null
  @ApiProperty({ type: [MediaSourceDto], description: 'From small to large; empty until it is ready' }) sources!: MediaSourceDto[]
}
