import { Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Put, Req, Res } from '@nestjs/common'
import { ApiAcceptedResponse, ApiCookieAuth, ApiDefaultResponse, ApiNoContentResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger'
import type { Response } from 'express'
import { type AppRequest, type CustomerActor, CustomerOnly, Info, MaybeCustomer, Me, Public, type RequestInfo } from '../access/access.js'
import { clearSessionCookie, csrfToken, KNOWN_DAYS, knownBrowser, knownBrowserId, readExtraCookie, readSessionCookie, setExtraCookie, setSessionCookie } from '../access/cookies.js'
import { ProblemDto } from '../common/problem.dto.js'
import { AppError } from '../common/problem.js'
import { ENV, type Env } from '../config/env.js'
import { RateLimit } from '../rate-limit/rate-limit.guard.js'
import { CustomerDto, CustomerSessionDto, DeviceDto, MeDto, OtpRequestDto, OtpSentDto, OtpVerifyDto, ProfileDto, toDevice } from './auth.dto.js'
import { CustomerAuth } from './customer-auth.js'
import { CustomerSessions } from './customer-sessions.js'
import { OTP, OtpService } from './otp.service.js'
import { latinDigits } from '../common/digits.js'
import { normalisePhone } from './phone.js'

const view = ({ id, phone, firstName, lastName }: CustomerDto): CustomerDto => ({ id, phone, firstName, lastName })
function phoneOf(input: string): string {
  const phone = normalisePhone(input)
  if (!phone) throw new AppError(422, 'VALIDATION_FAILED', 'Some fields are not valid', [{ field: 'phone', code: 'NOT_A_MOBILE' }])
  return phone
}

@ApiTags('customer sign-in')
@ApiDefaultResponse({ type: ProblemDto })
@Controller({ path: 'auth', version: '1' })
export class AuthController {
  constructor(private readonly otp: OtpService, private readonly auth: CustomerAuth, @Inject(ENV) private readonly env: Env) {}

  /** The answer is the same for every number, known or not. */
  @Post('otp/request') @HttpCode(202) @Public() @ApiAcceptedResponse({ type: OtpSentDto })
  async request(@Body() body: OtpRequestDto, @Info() info: RequestInfo, @Req() req: AppRequest): Promise<OtpSentDto> {
    const phone = phoneOf(body.phone)
    const challenge = await this.otp.request(phone, knownBrowserId(readExtraCookie(req, 'shop'), this.env.AUTH_SECRET, 'shop', phone) !== null, info, body)
    return { challenge, resendAfterSeconds: OTP.gapMs / 1000, expiresInSeconds: OTP.ttlMs / 1000 }
  }

  @Post('otp/verify') @HttpCode(200) @Public() @RateLimit({ name: 'otp-verify', limit: 60, windowMs: 600_000 }) @ApiOkResponse({ type: CustomerSessionDto })
  async verify(@Body() body: OtpVerifyDto, @Info() info: RequestInfo, @Req() req: AppRequest, @Res({ passthrough: true }) res: Response): Promise<CustomerSessionDto> {
    const phone = phoneOf(body.phone)
    const s = await this.auth.signIn(phone, body.challenge, latinDigits(body.code), info, readSessionCookie(req, 'shop'))
    setSessionCookie(res, 'shop', s.token, s.expiresAt)
    setExtraCookie(res, 'shop', knownBrowser(this.env.AUTH_SECRET, 'shop', phone), KNOWN_DAYS)
    return { authenticated: true, customer: view(s.customer), csrfToken: csrfToken(this.env.AUTH_SECRET, 'shop', s.sessionId) }
  }

  @Get('session') @MaybeCustomer() @ApiOkResponse({ type: CustomerSessionDto })
  session(@Req() req: AppRequest): CustomerSessionDto {
    const c = req.customer
    return c ? { authenticated: true, customer: view(c), csrfToken: csrfToken(this.env.AUTH_SECRET, 'shop', c.sessionId) } : { authenticated: false, customer: null, csrfToken: null }
  }

  @Post('logout') @HttpCode(204) @CustomerOnly() @ApiCookieAuth() @ApiNoContentResponse()
  async logout(@Me() me: CustomerActor, @Info() info: RequestInfo, @Res({ passthrough: true }) res: Response) {
    await this.auth.signOut(me, info)
    clearSessionCookie(res, 'shop')
  }

  @Post('logout-all') @HttpCode(204) @CustomerOnly() @ApiCookieAuth() @ApiNoContentResponse()
  async logoutAll(@Me() me: CustomerActor, @Info() info: RequestInfo, @Res({ passthrough: true }) res: Response) {
    await this.auth.signOutEverywhere(me, info)
    clearSessionCookie(res, 'shop')
  }
}

@ApiTags('customer account')
@ApiCookieAuth()
@ApiDefaultResponse({ type: ProblemDto })
@CustomerOnly()
@Controller({ path: 'me', version: '1' })
export class MeController {
  constructor(private readonly sessions: CustomerSessions, private readonly auth: CustomerAuth) {}

  @Get() @ApiOkResponse({ type: MeDto })
  get(@Me() me: CustomerActor): Promise<MeDto> { return this.auth.profile(me.id) }

  /** The number is not changed here: it is how the customer signs in. */
  @Put() @ApiOkResponse({ type: MeDto })
  put(@Me() me: CustomerActor, @Body() b: ProfileDto): Promise<MeDto> { return this.auth.profile(me.id, b) }

  @Get('sessions') @ApiOkResponse({ type: DeviceDto, isArray: true })
  async devices(@Me() me: CustomerActor): Promise<DeviceDto[]> { return (await this.sessions.list(me.id)).map(toDevice(me.sessionId)) }

  @Delete('sessions/:id') @HttpCode(204) @ApiNoContentResponse()
  async end(@Me() me: CustomerActor, @Param('id', ParseUUIDPipe) id: string, @Info() info: RequestInfo) {
    if (!(await this.sessions.end(me.id, id, info))) throw new AppError(404, 'NOT_FOUND', 'Not found')
  }
}
