import { ApiProperty } from '@nestjs/swagger'

export class FieldErrorDto { @ApiProperty() field!: string; @ApiProperty({ example: 'DUPLICATE' }) code!: string }
export class ProblemDto {
  @ApiProperty({ example: 401 }) status!: number
  @ApiProperty({ example: 'UNAUTHENTICATED', description: 'Stable; the frontend maps it to Persian text' }) code!: string
  @ApiProperty() title!: string
  @ApiProperty() requestId!: string
  @ApiProperty({ required: false, type: [FieldErrorDto], description: 'Which fields, and the broken rule' }) errors?: FieldErrorDto[]
  @ApiProperty({ required: false, description: 'With PUZZLE_REQUIRED' }) puzzle?: string
  @ApiProperty({ required: false, description: 'With PUZZLE_REQUIRED' }) bits?: number
}
