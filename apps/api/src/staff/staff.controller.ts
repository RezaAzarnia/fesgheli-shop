import { Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Put, Query, Req, Res } from '@nestjs/common'
import { ApiCookieAuth, ApiCreatedResponse, ApiDefaultResponse, ApiNoContentResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger'
import type { Response } from 'express'
import { AnyStaff, type AppRequest, Info, MeStaff, Public, type RequestInfo, Staff, type StaffActor, RECENT_PROOF_MS } from '../access/access.js'
import { clearSessionCookie, csrfToken, KNOWN_DAYS, knownBrowser, knownBrowserId, readExtraCookie, readSessionCookie, setExtraCookie, setSessionCookie } from '../access/cookies.js'
import { DeviceDto, toDevice } from '../auth/auth.dto.js'
import { ProblemDto } from '../common/problem.dto.js'
import { isToken, newToken } from '../common/tokens.js'
import { CustomerAuth } from '../auth/customer-auth.js'
import { AppError } from '../common/problem.js'
import { ENV, type Env } from '../config/env.js'
import { PrismaService } from '../infra/prisma.service.js'
import { RateLimit } from '../rate-limit/rate-limit.guard.js'
import { StaffAdmin } from './staff-admin.js'
import { StaffAuth } from './staff-auth.js'
import { StaffSessions } from './staff-sessions.js'
import {
  AuditPageDto, AuditQueryDto, CodeDto, InvitedDto, InviteDto, LoginDto, LoginResultDto, LogQueryDto, MfaDto, PasswordChangeDto, PermissionsDto, ReasonDto, ReauthDto, RecoveryCodesDto, RoleChangeDto, RoleDto,
  SecondFactorDto, SecurityPageDto, SetupFinishDto, SetupInfoDto, SetupTokenDto, StaffDto, StaffMeDto, VersionReasonDto,
} from './staff.dto.js'

const QUARTER = 900_000
const notFound = () => new AppError(404, 'NOT_FOUND', 'Not found')

@ApiTags('staff sign-in')
@ApiDefaultResponse({ type: ProblemDto })
@Controller({ path: 'admin/auth', version: '1' })
export class StaffAuthController {
  constructor(private readonly auth: StaffAuth, @Inject(ENV) private readonly env: Env) {}

  @Post('login') @HttpCode(200) @Public() @RateLimit({ name: 'staff-login', limit: 10, windowMs: QUARTER }) @ApiOkResponse({ type: LoginResultDto })
  async login(@Body() b: LoginDto, @Info() info: RequestInfo, @Req() req: AppRequest, @Res({ passthrough: true }) res: Response): Promise<LoginResultDto> {
    const r = await this.auth.password(b.email, b.password, this.known(req), info, readSessionCookie(req, 'admin'))
    return 'ticket' in r ? r : this.signedIn(res, r)
  }

  @Post('mfa') @HttpCode(200) @Public() @RateLimit({ name: 'staff-mfa', limit: 30, windowMs: QUARTER }) @ApiOkResponse({ schema: { properties: { csrfToken: { type: 'string' } } } })
  async mfa(@Body() b: MfaDto, @Info() info: RequestInfo, @Req() req: AppRequest, @Res({ passthrough: true }) res: Response) {
    return this.signedIn(res, await this.auth.secondFactor(b.ticket, b.code, this.known(req), info, readSessionCookie(req, 'admin')))
  }

  @Post('setup/info') @HttpCode(200) @Public() @RateLimit({ name: 'staff-setup', limit: 20, windowMs: QUARTER }) @ApiOkResponse({ type: SetupInfoDto })
  async setupInfo(@Body() b: SetupTokenDto, @Info() info: RequestInfo, @Req() req: AppRequest, @Res({ passthrough: true }) res: Response): Promise<SetupInfoDto> {
    const browser = readExtraCookie(req, 'setup')
    if (!isToken(browser)) {
      // The link is given to a browser only after it has shown that it keeps the cookie. Otherwise a lost answer would lock the right person out.
      setExtraCookie(res, 'setup', newToken(), 2)
      throw new AppError(409, 'SETUP_RETRY', 'Send the same request again')
    }
    return this.auth.openSetup(b.token, browser, info)
  }

  @Post('setup/finish') @HttpCode(204) @Public() @RateLimit({ name: 'staff-setup', limit: 20, windowMs: QUARTER }) @ApiNoContentResponse()
  setupFinish(@Body() b: SetupFinishDto, @Info() info: RequestInfo, @Req() req: AppRequest) { return this.auth.finishSetup(b.token, readExtraCookie(req, 'setup'), b.password, info) }

  @Post('reauth') @HttpCode(200) @AnyStaff() @ApiCookieAuth() @ApiOkResponse({ schema: { properties: { csrfToken: { type: 'string' } } } })
  async reauth(@MeStaff() me: StaffActor, @Body() b: ReauthDto, @Info() info: RequestInfo, @Res({ passthrough: true }) res: Response) { return this.open(res, await this.auth.confirm(me, b, info)) }

  @Post('logout') @HttpCode(204) @AnyStaff() @ApiCookieAuth() @ApiNoContentResponse()
  async logout(@MeStaff() me: StaffActor, @Info() info: RequestInfo, @Res({ passthrough: true }) res: Response) { await this.auth.signOut(me, info); clearSessionCookie(res, 'admin') }

  @Post('logout-all') @HttpCode(204) @AnyStaff() @ApiCookieAuth() @ApiNoContentResponse()
  async logoutAll(@MeStaff() me: StaffActor, @Info() info: RequestInfo, @Res({ passthrough: true }) res: Response) { await this.auth.signOutEverywhere(me, info); clearSessionCookie(res, 'admin') }

  /** Ends every session; the person signs in again with the new password. */
  @Post('password') @HttpCode(204) @AnyStaff() @ApiCookieAuth() @ApiNoContentResponse()
  async password(@MeStaff() me: StaffActor, @Body() b: PasswordChangeDto, @Info() info: RequestInfo, @Res({ passthrough: true }) res: Response) {
    await this.auth.changePassword(me, b.currentPassword, b.newPassword, info)
    clearSessionCookie(res, 'admin')
  }

  @Post('second-factor') @HttpCode(200) @AnyStaff({ recentProof: true }) @ApiCookieAuth() @ApiOkResponse({ type: SecondFactorDto })
  beginSecondFactor(@MeStaff() me: StaffActor, @Info() info: RequestInfo): Promise<SecondFactorDto> { return this.auth.beginSecondFactor(me, info) }
  @Post('second-factor/enable') @HttpCode(200) @AnyStaff({ recentProof: true }) @ApiCookieAuth() @ApiOkResponse({ type: RecoveryCodesDto })
  async enableSecondFactor(@MeStaff() me: StaffActor, @Body() b: CodeDto, @Info() info: RequestInfo): Promise<RecoveryCodesDto> { return { recoveryCodes: await this.auth.enableSecondFactor(me, b.code, info) } }
  @Post('second-factor/disable') @HttpCode(204) @AnyStaff() @ApiCookieAuth() @ApiNoContentResponse()
  disableSecondFactor(@MeStaff() me: StaffActor, @Body() b: CodeDto, @Info() info: RequestInfo) { return this.auth.disableSecondFactor(me, b.code, info) }

  @Post('recovery-codes') @HttpCode(200) @AnyStaff({ recentProof: true }) @ApiCookieAuth() @ApiOkResponse({ type: RecoveryCodesDto })
  async recoveryCodes(@MeStaff() me: StaffActor, @Info() info: RequestInfo): Promise<RecoveryCodesDto> { return { recoveryCodes: await this.auth.renewRecoveryCodes(me, info) } }

  private known = (req: AppRequest) => (email: string, stamp: string) => knownBrowserId(readExtraCookie(req, 'admin'), this.env.AUTH_SECRET, 'admin', email, stamp)
  private signedIn(res: Response, s: { token: string; sessionId: string; expiresAt: Date; email: string; stamp: string }) {
    setExtraCookie(res, 'admin', knownBrowser(this.env.AUTH_SECRET, 'admin', s.email, s.stamp), KNOWN_DAYS)
    return this.open(res, s)
  }
  private open(res: Response, s: { token: string; sessionId: string; expiresAt: Date }) {
    setSessionCookie(res, 'admin', s.token, s.expiresAt)
    return { csrfToken: csrfToken(this.env.AUTH_SECRET, 'admin', s.sessionId) }
  }
}

@ApiTags('staff')
@ApiCookieAuth()
@ApiDefaultResponse({ type: ProblemDto })
@Controller({ path: 'admin', version: '1' })
export class StaffController {
  constructor(private readonly admin: StaffAdmin, private readonly auth: StaffAuth, private readonly sessions: StaffSessions, private readonly customers: CustomerAuth, private readonly db: PrismaService, @Inject(ENV) private readonly env: Env) {}

  @Get('me') @AnyStaff() @ApiOkResponse({ type: StaffMeDto })
  me(@MeStaff() me: StaffActor): StaffMeDto {
    const { id, email, fullName, role } = me
    return { id, email, fullName, role, permissions: [...me.permissions], csrfToken: csrfToken(this.env.AUTH_SECRET, 'admin', me.sessionId), mfaEnabled: me.mfaEnabled, mfaFreshUntil: new Date(me.mfaVerifiedAt.getTime() + RECENT_PROOF_MS) }
  }
  @Get('me/sessions') @AnyStaff() @ApiOkResponse({ type: DeviceDto, isArray: true })
  async devices(@MeStaff() me: StaffActor): Promise<DeviceDto[]> { return (await this.sessions.list(me.id)).map(toDevice(me.sessionId)) }
  @Delete('me/sessions/:id') @HttpCode(204) @AnyStaff() @ApiNoContentResponse()
  async endDevice(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe) id: string, @Info() info: RequestInfo) { if (!(await this.auth.signOut(me, info, id))) throw notFound() }

  @Get('staff') @Staff('staff.manage', { plainRead: true }) @ApiOkResponse({ type: StaffDto, isArray: true })
  list(): Promise<StaffDto[]> { return this.admin.list() }
  @Post('staff') @Staff('staff.manage') @ApiCreatedResponse({ type: InvitedDto })
  invite(@MeStaff() me: StaffActor, @Body() b: InviteDto, @Info() info: RequestInfo): Promise<InvitedDto> { return this.admin.invite(me, b, info) }
  @Put('staff/:id/role') @Staff('staff.manage') @ApiOkResponse({ type: StaffDto })
  role(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe) id: string, @Body() b: RoleChangeDto, @Info() info: RequestInfo): Promise<StaffDto> { return this.admin.changeRole(me, id, b.role, b.version, info) }
  @Post('staff/:id/suspend') @HttpCode(200) @Staff('staff.manage') @ApiOkResponse({ type: StaffDto })
  suspend(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe) id: string, @Body() b: VersionReasonDto, @Info() info: RequestInfo): Promise<StaffDto> { return this.admin.suspend(me, id, b.version, b.reason, info) }
  /** Lost phone, forgotten password, expired invitation, or return after suspension. */
  @Post('staff/:id/reset-access') @HttpCode(200) @Staff('staff.manage') @ApiOkResponse({ type: InvitedDto })
  reset(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe) id: string, @Body() b: VersionReasonDto, @Info() info: RequestInfo): Promise<InvitedDto> { return this.admin.resetAccess(me, id, b.version, b.reason, info) }

  @Get('roles') @Staff('roles.manage', { plainRead: true }) @ApiOkResponse({ type: RoleDto, isArray: true })
  roles(): Promise<RoleDto[]> { return this.admin.roles() }
  @Put('roles/:code/permissions') @HttpCode(204) @Staff('roles.manage') @ApiNoContentResponse()
  permissions(@MeStaff() me: StaffActor, @Param('code') code: string, @Body() b: PermissionsDto, @Info() info: RequestInfo) { return this.admin.setPermissions(me, code, b.expected, b.permissions, info) }

  @Post('customers/:id/block') @HttpCode(204) @Staff('customers.manage') @ApiNoContentResponse()
  block(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe) id: string, @Body() b: ReasonDto, @Info() info: RequestInfo) { return this.customers.setBlocked(me, id, true, b.reason, info) }
  @Post('customers/:id/unblock') @HttpCode(204) @Staff('customers.manage') @ApiNoContentResponse()
  unblock(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe) id: string, @Body() b: ReasonDto, @Info() info: RequestInfo) { return this.customers.setBlocked(me, id, false, b.reason, info) }

  @Get('audit') @Staff('audit.read') @ApiOkResponse({ type: AuditPageDto })
  async audit(@Query() q: AuditQueryDto): Promise<AuditPageDto> {
    const take = q.limit ?? 50
    const rows = await this.db.auditLog.findMany({ where: { ...(q.cursor ? { id: { lt: BigInt(q.cursor) } } : {}), ...(q.staffId ? { staffId: q.staffId } : {}), ...(q.action ? { action: q.action } : {}) }, orderBy: { id: 'desc' }, take })
    return { items: rows.map((r) => ({ id: String(r.id), at: r.createdAt, staffId: r.staffId, actorRole: r.actorRole, action: r.action, entityType: r.entityType, entityId: r.entityId, before: r.before, after: r.after, result: r.result, reason: r.reason, ip: r.ip, requestId: r.requestId })), nextCursor: rows.length === take ? String(rows.at(-1)!.id) : null }
  }
  @Get('security-events') @Staff('audit.read') @ApiOkResponse({ type: SecurityPageDto })
  async events(@Query() q: LogQueryDto): Promise<SecurityPageDto> {
    const take = q.limit ?? 50
    const rows = await this.db.securityEvent.findMany({ where: q.cursor ? { id: { lt: BigInt(q.cursor) } } : {}, orderBy: { id: 'desc' }, take })
    return { items: rows.map((r) => ({ id: String(r.id), at: r.createdAt, kind: r.kind, severity: r.severity, subjectType: r.subjectType, subjectId: r.subjectId, details: r.details, ip: r.ip, requestId: r.requestId })), nextCursor: rows.length === take ? String(rows.at(-1)!.id) : null }
  }
}
