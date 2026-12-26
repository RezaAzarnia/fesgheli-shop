import { Injectable } from '@nestjs/common'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import { tooMany, unavailable } from '../auth/otp.service.js'
import { dummyHash, hashPassword, PasswordBusyError, passwordProblem, verifyPassword } from '../auth/password.js'
import { base32, matchTotp, otpauthUri } from '../auth/totp.js'
import { isToken, newToken, sha256 } from '../auth/tokens.js'
import { AppError } from '../common/problem.js'
import { PrismaService } from '../infra/prisma.service.js'
import { RateLimiter } from '../rate-limit/rate-limiter.js'
import { LoginThrottle } from './login-throttle.js'
import { lockStaff, SecondFactor } from './second-factor.js'
import { StaffSessions } from './staff-sessions.js'

const TICKET_MS = 5 * 60_000
const hex = (token: string) => Buffer.from(sha256(token)).toString('hex')
const invalid = () => new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is wrong')
const wrongCode = () => new AppError(401, 'MFA_INVALID', 'The code is wrong or was used before')
const badLink = () => new AppError(404, 'SETUP_LINK_INVALID', 'This link is not valid any more')

@Injectable()
export class StaffAuth {
  constructor(
    private readonly db: PrismaService, private readonly throttle: LoginThrottle, private readonly factor: SecondFactor,
    private readonly sessions: StaffSessions, private readonly audit: AuditService, private readonly limiter: RateLimiter,
  ) {}

  /** Step 1. Unknown, invited and suspended accounts give the same answer in the same time as a wrong password. */
  async password(email: string, password: string, info: RequestInfo) {
    await this.throttle.attempt(email, info)
    const s = await this.db.staffUser.findUnique({ where: { email } })
    const usable = s?.status === 'ACTIVE' && s.passwordHash ? s : null
    const { ok, outdated } = await this.busy(async () => verifyPassword(usable?.passwordHash ?? (await dummyHash()), password))
    if (!ok || !usable) {
      await this.audit.security(this.db, info, { kind: 'staff_login_failed', severity: 'WARNING', ...(s ? { subject: { type: 'staff', id: s.id } } : {}), details: { step: 'password', status: s?.status ?? 'UNKNOWN' } })
      throw invalid()
    }
    if (outdated) await this.db.staffUser.updateMany({ where: { id: usable.id, passwordHash: usable.passwordHash }, data: { passwordHash: await this.busy(() => hashPassword(password)) } })
    const ticket = newToken()
    // The ticket remembers which password it was made for: a password change in between makes it worthless.
    await this.throttle.openTicket(hex(ticket), `${usable.id} ${usable.passwordChangedAt?.getTime() ?? 0}`, TICKET_MS)
    return { ticket, expiresInSeconds: TICKET_MS / 1000 }
  }

  /** Step 2. The session is created here and nowhere else. */
  async secondFactor(ticket: string, code: string, info: RequestInfo, previousToken: string | undefined) {
    const expired = () => new AppError(401, 'LOGIN_EXPIRED', 'Start again with your password')
    const value = isToken(ticket) ? await this.throttle.useTicket(hex(ticket)) : null
    if (!value) throw expired()
    const [id, passwordAt] = value.split(' ') as [string, string]
    await this.limitCodes(id)
    const done = await this.db.$transaction(async (tx) => {
      const s = await lockStaff(tx, id)
      if (s?.status !== 'ACTIVE' || String(s.passwordChangedAt?.getTime() ?? 0) !== passwordAt) return 'expired' as const
      const used = await this.factor.consume(tx, s, code)
      const subject = { type: 'staff' as const, id }
      if (!used) { await this.audit.security(tx, info, { kind: 'staff_login_failed', severity: 'WARNING', subject, details: { step: 'second factor' } }); return 'wrong' as const }
      if (!(await this.throttle.closeTicket(hex(ticket)))) return 'expired' as const
      if (used === 'recovery') await this.audit.security(tx, info, { kind: 'staff_recovery_code_used', severity: 'WARNING', subject, details: { left: s.recoveryCodeHashes.length - 1 } })
      if (!(await tx.staffSession.count({ where: { staffId: id, userAgent: info.userAgent } }))) await this.audit.security(tx, info, { kind: 'staff_new_device', severity: 'INFO', subject })
      const session = await this.sessions.create(tx, id, info, previousToken)
      await this.audit.staff(tx, { id, role: s.roleCode }, info, { action: 'staff.login', entityType: 'staff_session', entityId: session.sessionId, after: { factor: used } })
      return { ...session, email: s.email }
    })
    if (done === 'expired') throw expired()
    if (done === 'wrong') throw wrongCode()
    await this.throttle.clear(done.email, info)
    return done
  }

  async signOut(me: StaffActor, info: RequestInfo, sessionId = me.sessionId): Promise<boolean> {
    return this.db.$transaction(async (tx) => {
      if (!(await this.sessions.end(tx, me.id, sessionId))) return false
      await this.audit.staff(tx, me, info, { action: 'staff.logout', entityType: 'staff_session', entityId: sessionId })
      return true
    })
  }
  async signOutEverywhere(me: StaffActor, info: RequestInfo) {
    await this.db.$transaction(async (tx) => {
      const ended = await this.sessions.endAll(tx, me.id, 'LOGOUT_ALL')
      await this.audit.staff(tx, me, info, { action: 'staff.logout_all', entityType: 'staff', entityId: me.id, after: { ended } })
    })
  }

  /** Fresh second factor before a sensitive action. */
  async confirm(me: StaffActor, code: string, info: RequestInfo) {
    await this.limitCodes(me.id)
    const done = await this.db.$transaction(async (tx) => {
      const s = await lockStaff(tx, me.id)
      if (s?.status !== 'ACTIVE') return null
      const used = await this.factor.consume(tx, s, code)
      if (!used) { await this.audit.staff(tx, me, info, { action: 'staff.reauth', entityType: 'staff', entityId: me.id, result: 'FAILED', reason: 'wrong code' }); return null }
      const session = await this.sessions.rotate(tx, me, info)
      if (!session) throw new AppError(401, 'UNAUTHENTICATED', 'Sign in first') // rolled back: the code is not lost
      await this.audit.staff(tx, me, info, { action: 'staff.reauth', entityType: 'staff', entityId: me.id })
      return session
    })
    if (!done) throw wrongCode()
    return done
  }

  /** Ends every session, this one included. */
  async changePassword(me: StaffActor, current: string, next: string, info: RequestInfo) {
    const v = await this.limiter.consume('password-change', me.id, 5, 900_000).catch(() => { throw unavailable() })
    if (!v.allowed) throw tooMany(v.resetMs)
    this.assertPassword(next, [me.email, me.fullName])
    const before = await this.db.staffUser.findUniqueOrThrow({ where: { id: me.id }, select: { passwordHash: true } })
    if (!(await this.busy(() => verifyPassword(before.passwordHash ?? '', current))).ok) {
      await this.audit.staff(this.db, me, info, { action: 'staff.password_change', entityType: 'staff', entityId: me.id, result: 'FAILED', reason: 'wrong current password' })
      throw new AppError(422, 'VALIDATION_FAILED', 'Some fields are not valid', [{ field: 'currentPassword', code: 'WRONG' }])
    }
    const passwordHash = await this.busy(() => hashPassword(next))
    await this.db.$transaction(async (tx) => {
      const { count } = await tx.staffUser.updateMany({ where: { id: me.id, status: 'ACTIVE', passwordHash: before.passwordHash }, data: { passwordHash, passwordChangedAt: new Date(), version: { increment: 1 } } })
      if (!count) throw new AppError(409, 'VERSION_CONFLICT', 'The account has changed meanwhile')
      await this.sessions.endAll(tx, me.id, 'PASSWORD_CHANGED')
      await this.audit.staff(tx, me, info, { action: 'staff.password_change', entityType: 'staff', entityId: me.id })
    })
  }

  async renewRecoveryCodes(me: StaffActor, info: RequestInfo): Promise<string[]> {
    const { codes, hashes } = this.factor.newRecoveryCodes(me.id)
    await this.db.$transaction(async (tx) => {
      await tx.staffUser.update({ where: { id: me.id }, data: { recoveryCodeHashes: hashes }, select: { id: true } })
      await this.audit.staff(tx, me, info, { action: 'staff.recovery_codes_renewed', entityType: 'staff', entityId: me.id })
    })
    return codes
  }

  /** What the invited person needs to add the account to an authenticator app. Repeating it changes nothing. */
  async setupInfo(token: string) {
    const s = isToken(token) ? await this.db.staffUser.findUnique({ where: { setupTokenHash: sha256(token) } }) : null
    if (!s || s.status !== 'INVITED' || !s.totpSecretEnc || s.setupExpiresAt! <= new Date()) throw badLink()
    const secret = this.factor.secretOf(s)
    return { email: s.email, fullName: s.fullName, secret: base32(secret), otpauthUri: otpauthUri(secret, s.email) }
  }

  /** Password and authenticator together make the account active. No session: the person signs in normally afterwards. */
  async finishSetup(token: string, password: string, code: string, info: RequestInfo): Promise<string[]> {
    const { email, fullName } = await this.setupInfo(token)
    this.assertPassword(password, [email, fullName])
    const passwordHash = await this.busy(() => hashPassword(password))
    return this.db.$transaction(async (tx) => {
      const [row] = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM staff_users WHERE setup_token_hash = ${sha256(token)} AND status = 'INVITED' AND setup_expires_at > now() FOR UPDATE`
      if (!row) throw badLink()
      const s = await tx.staffUser.findUniqueOrThrow({ where: { id: row.id } })
      const step = matchTotp(this.factor.secretOf(s), code, Date.now())
      if (step === null) throw wrongCode()
      const { codes, hashes } = this.factor.newRecoveryCodes(s.id)
      const now = new Date()
      await tx.staffUser.update({ where: { id: s.id }, data: { status: 'ACTIVE', passwordHash, passwordChangedAt: now, mfaEnrolledAt: now, totpLastStep: step, recoveryCodeHashes: hashes, setupTokenHash: null, setupExpiresAt: null, version: { increment: 1 } }, select: { id: true } })
      await this.audit.staff(tx, { id: s.id, role: s.roleCode }, info, { action: 'staff.setup_finished', entityType: 'staff', entityId: s.id, before: { status: 'INVITED' }, after: { status: 'ACTIVE' } })
      return codes
    })
  }

  private assertPassword(password: string, personal: string[]) {
    const code = passwordProblem(password, personal)
    if (code) throw new AppError(422, 'VALIDATION_FAILED', 'Some fields are not valid', [{ field: 'password', code }])
  }
  private async limitCodes(staffId: string) {
    const v = await this.limiter.consume('mfa-code', staffId, 10, 900_000).catch(() => { throw unavailable() })
    if (!v.allowed) throw tooMany(v.resetMs)
  }
  private async busy<T>(fn: () => Promise<T>): Promise<T> {
    try { return await fn() } catch (e) { throw e instanceof PasswordBusyError ? unavailable() : e }
  }
}
