import { ApiProperty } from '@nestjs/swagger'
import { IsString, Matches, MaxLength } from 'class-validator'

export class OtpRequestDto {
  @ApiProperty({ example: '09120000000', description: 'Iranian mobile in any usual form, Persian digits too' }) @IsString() @MaxLength(40) phone!: string
}
export class OtpVerifyDto extends OtpRequestDto {
  @ApiProperty({ description: 'From the answer to /auth/otp/request' }) @Matches(/^[A-Za-z0-9_-]{43}$/) challenge!: string
  @ApiProperty({ example: '123456' }) @Matches(/^[0-9۰-۹٠-٩]{6}$/) code!: string
}
export class OtpSentDto {
  @ApiProperty({ description: 'Send it back with the code. Not secret by itself' }) challenge!: string
  @ApiProperty({ example: 60 }) resendAfterSeconds!: number
  @ApiProperty({ example: 120 }) expiresInSeconds!: number
}
export class CustomerDto {
  @ApiProperty() id!: string
  @ApiProperty({ example: '+989120000000' }) phone!: string
  @ApiProperty({ type: String, nullable: true }) firstName!: string | null
  @ApiProperty({ type: String, nullable: true }) lastName!: string | null
}
export class CustomerSessionDto {
  @ApiProperty() authenticated!: boolean
  @ApiProperty({ type: CustomerDto, nullable: true }) customer!: CustomerDto | null
  @ApiProperty({ type: String, nullable: true, description: 'Send it as X-CSRF-Token with every change' }) csrfToken!: string | null
}
export class DeviceDto {
  @ApiProperty() id!: string
  @ApiProperty() current!: boolean
  @ApiProperty({ type: String, nullable: true }) userAgent!: string | null
  @ApiProperty({ type: String, nullable: true, description: 'Shortened' }) ip!: string | null
  @ApiProperty() createdAt!: Date
  @ApiProperty() lastSeenAt!: Date
}
export class ProblemDto {
  @ApiProperty({ example: 401 }) status!: number
  @ApiProperty({ example: 'UNAUTHENTICATED', description: 'Stable; the frontend maps it to Persian text' }) code!: string
  @ApiProperty() title!: string
  @ApiProperty() requestId!: string
}

export const toDevice = (current: string) => (s: { id: string; userAgent: string | null; ip: string | null; createdAt: Date; lastSeenAt: Date }): DeviceDto =>
  ({ id: s.id, current: s.id === current, userAgent: s.userAgent, ip: s.ip && shortIp(s.ip), createdAt: s.createdAt, lastSeenAt: s.lastSeenAt })
const shortIp = (ip: string) => { const v = ip.replace(/^::ffff:/i, '').replace(/\/\d+$/, ''); return v.includes('.') ? v.replace(/\.\d+\.\d+$/, '.x.x') : `${v.split(':').slice(0, 2).join(':')}:…` }
