import { ApiProperty } from '@nestjs/swagger'
import { Transform, Type } from 'class-transformer'
import { ArrayMaxSize, IsArray, IsEmail, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min } from 'class-validator'
import { ALL_PERMISSIONS, type Permission } from '../access/permissions.js'

const Email = () => Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
const CODE = /^[0-9۰-۹٠-٩]{6}$|^[A-Za-z2-7]{5}-?[A-Za-z2-7]{5}$/

export class LoginDto {
  @ApiProperty() @Email() @IsEmail() @MaxLength(254) email!: string
  @ApiProperty() @IsString() @Length(1, 128) password!: string
}
export class LoginResultDto {
  @ApiProperty({ required: false, description: 'Signed in. Absent if the account asks for a second factor' }) csrfToken?: string
  @ApiProperty({ required: false, description: 'Not a session. Only for accounts with a second factor, and only valid for /admin/auth/mfa' }) ticket?: string
  @ApiProperty({ required: false, example: 300 }) expiresInSeconds?: number
}
export class CodeDto {
  @ApiProperty({ description: 'Six digits from the authenticator app, or a recovery code' }) @Matches(CODE) code!: string
}
export class ReauthDto {
  @ApiProperty({ required: false, description: 'For accounts without a second factor' }) @IsOptional() @IsString() @Length(1, 128) password?: string
  @ApiProperty({ required: false, description: 'For accounts with a second factor: six digits, or a recovery code' }) @IsOptional() @Matches(CODE) code?: string
}
export class MfaDto extends CodeDto {
  @ApiProperty() @IsString() @MaxLength(64) ticket!: string
}
export class SetupTokenDto {
  @ApiProperty() @IsString() @MaxLength(64) token!: string
}
export class SetupInfoDto {
  @ApiProperty() email!: string
  @ApiProperty() fullName!: string
}
export class SecondFactorDto {
  @ApiProperty({ description: 'For typing by hand into the authenticator app' }) secret!: string
  @ApiProperty({ description: 'For a QR code made in the browser' }) otpauthUri!: string
}
export class SetupFinishDto extends SetupTokenDto {
  @ApiProperty({ minLength: 12, maxLength: 128 }) @IsString() @Length(1, 128) password!: string
}
export class RecoveryCodesDto { @ApiProperty({ type: [String], description: 'Shown once' }) recoveryCodes!: string[] }
export class PasswordChangeDto {
  @ApiProperty() @IsString() @Length(1, 128) currentPassword!: string
  @ApiProperty({ minLength: 12, maxLength: 128 }) @IsString() @Length(1, 128) newPassword!: string
}
export class StaffMeDto {
  @ApiProperty() id!: string
  @ApiProperty() email!: string
  @ApiProperty() fullName!: string
  @ApiProperty() role!: string
  @ApiProperty({ enum: ALL_PERMISSIONS, isArray: true, description: 'For the menu only. The API checks again on every request' }) permissions!: Permission[]
  @ApiProperty() csrfToken!: string
  @ApiProperty({ description: 'Whether this account asks for a code of the phone, too' }) mfaEnabled!: boolean
  @ApiProperty({ description: 'Until this time, sensitive actions need no new proof' }) mfaFreshUntil!: Date
}
export class StaffDto {
  @ApiProperty() id!: string
  @ApiProperty() email!: string
  @ApiProperty() fullName!: string
  @ApiProperty() roleCode!: string
  @ApiProperty({ enum: ['INVITED', 'ACTIVE', 'SUSPENDED'] }) status!: string
  @ApiProperty() version!: number
  @ApiProperty({ type: Date, nullable: true }) mfaEnrolledAt!: Date | null
  @ApiProperty() createdAt!: Date
}
export class InviteDto {
  @ApiProperty() @Email() @IsEmail() @MaxLength(254) email!: string
  @ApiProperty() @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @Length(2, 100) fullName!: string
  @ApiProperty({ example: 'support' }) @IsString() @MaxLength(31) role!: string
}
export class InvitedDto {
  @ApiProperty({ type: StaffDto }) staff!: StaffDto
  @ApiProperty({ description: 'Shown once. Hand it over in person or by a private channel' }) setupToken!: string
  @ApiProperty() setupExpiresAt!: Date
}
export class VersionDto { @ApiProperty() @IsInt() @Min(1) @Max(2_147_483_647) version!: number }
export class RoleChangeDto extends VersionDto { @ApiProperty() @IsString() @MaxLength(31) role!: string }
export class ReasonDto { @ApiProperty() @IsString() @Length(3, 300) reason!: string }
export class VersionReasonDto extends VersionDto { @ApiProperty() @IsString() @Length(3, 300) reason!: string }
export class RoleDto {
  @ApiProperty() code!: string
  @ApiProperty() name!: string
  @ApiProperty() staffCount!: number
  @ApiProperty({ enum: ALL_PERMISSIONS, isArray: true }) permissions!: Permission[]
}
export class PermissionsDto {
  @ApiProperty({ enum: ALL_PERMISSIONS, isArray: true, description: 'The list as it was when you opened it' }) @IsArray() @ArrayMaxSize(100) @IsIn(ALL_PERMISSIONS, { each: true }) expected!: Permission[]
  @ApiProperty({ enum: ALL_PERMISSIONS, isArray: true }) @IsArray() @ArrayMaxSize(100) @IsIn(ALL_PERMISSIONS, { each: true }) permissions!: Permission[]
}
export class LogQueryDto {
  @ApiProperty({ required: false, description: 'nextCursor of the previous page' }) @IsOptional() @Matches(/^[1-9]\d{0,17}$/) cursor?: string
  @ApiProperty({ required: false, default: 50 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number
}
export class AuditQueryDto extends LogQueryDto {
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() staffId?: string
  @ApiProperty({ required: false }) @IsOptional() @Matches(/^[a-z_.]{1,60}$/) action?: string
}
export class AuditEntryDto {
  @ApiProperty() id!: string
  @ApiProperty() at!: Date
  @ApiProperty({ type: String, nullable: true }) staffId!: string | null
  @ApiProperty({ type: String, nullable: true }) actorRole!: string | null
  @ApiProperty() action!: string
  @ApiProperty() entityType!: string
  @ApiProperty() entityId!: string
  @ApiProperty({ type: Object, nullable: true }) before!: unknown
  @ApiProperty({ type: Object, nullable: true }) after!: unknown
  @ApiProperty({ enum: ['SUCCESS', 'DENIED', 'FAILED'] }) result!: string
  @ApiProperty({ type: String, nullable: true }) reason!: string | null
  @ApiProperty({ type: String, nullable: true }) ip!: string | null
  @ApiProperty() requestId!: string
}
export class AuditPageDto {
  @ApiProperty({ type: AuditEntryDto, isArray: true }) items!: AuditEntryDto[]
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null
}
export class SecurityEventDto {
  @ApiProperty() id!: string
  @ApiProperty() at!: Date
  @ApiProperty() kind!: string
  @ApiProperty({ enum: ['INFO', 'WARNING', 'CRITICAL'] }) severity!: string
  @ApiProperty({ type: String, nullable: true }) subjectType!: string | null
  @ApiProperty({ type: String, nullable: true }) subjectId!: string | null
  @ApiProperty({ type: Object }) details!: unknown
  @ApiProperty({ type: String, nullable: true }) ip!: string | null
  @ApiProperty({ type: String, nullable: true }) requestId!: string | null
}
export class SecurityPageDto {
  @ApiProperty({ type: SecurityEventDto, isArray: true }) items!: SecurityEventDto[]
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null
}
