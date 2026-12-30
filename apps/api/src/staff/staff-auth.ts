import { Injectable, type OnModuleInit } from '@nestjs/common'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import { tooMany, unavailable } from '../auth/otp.service.js'
import { RECENT_PROOF_MS } from '../access/access.js'
import { dummyHash, hashPassword, PasswordBusyError, passwordProblem, verifyPassword } from '../auth/password.js'
import { base32, matchTotp, otpauthUri } from '../auth/totp.js'
import { isToken, newToken, sha256 } from '../common/tokens.js'
import { AppError } from '../common/problem.js'
import type { Prisma, StaffUser } from '../generated/prisma/client.js'
import { PrismaService } from '../infra/prisma.service.js'
import { RateLimiter } from '../rate-limit/rate-limiter.js'
import { LoginThrottle } from './login-throttle.js'
import { lockStaff, SecondFactor } from './second-factor.js'
import { type NewSession, StaffSessions } from './staff-sessions.js'

const TICKET_MS = 5 * 60_000
const hex = (token: string) => Buffer.from(sha256(token)).toString('hex')
const invalid = () => new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is wrong')
const wrongCode = () => new AppError(401, 'MFA_INVALID', 'The code is wrong or was used before')
const startAgain = () => new AppError(401, 'LOGIN_EXPIRED', 'Start again with your password')
const badLink = () => new AppError(404, 'SETUP_LINK_INVALID', 'This link is not valid any more')

/** Gives the id of the browser's mark if it belongs to this account and its present password. */
type KnownBrowser = (email: string, stamp: string) => string | null
type SignedIn = NewSession & { email: string; stamp: string }
const stampOf = (s: Pick<StaffUser, 'passwordChangedAt'> | null) => String(s?.passwordChangedAt?.getTime() ?? 0)

@Injectable()
export class StaffAuth implements OnModuleInit {
  constructor(
    private readonly db: PrismaService, private readonly throttle: LoginThrottle, private readonly factor: SecondFactor,
    private readonly sessions: StaffSessions, private readonly audit: AuditService, private readonly limiter: RateLimiter,
  ) {}

  /** Made before the first request, so that unknown accounts never answer differently. */
  async onModuleInit() { await dummyHash() }

  /**
   * The password. It opens the session, or gives a ticket for step 2 to those who have turned the second factor on.
   * Unknown, invited and suspended accounts give the same answer in the same time as a wrong password.
   */
  async password(email: string, password: string, known: KnownBrowser, info: RequestInfo, previousToken: string | undefined): Promise<SignedIn | { ticket: string; expiresInSeconds: number }> {
    const s = await this.db.staffUser.findUnique({ where: { email } })
    const subject = s ? { subject: { type: 'staff' as const, id: s.id } } : {}, browser = known(email, stampOf(s))
    const delay = await this.throttle.attempt(email, browser, info)
    if (delay !== 'none') await this.audit.security(this.db, info, { kind: 'staff_login_delayed', severity: delay === 'account' ? 'CRITICAL' : 'WARNING', ...subject, details: { scope: delay } })
    const usable = s?.status === 'ACTIVE' && s.passwordHash ? s : null
    const { ok, outdated } = await this.busy(async () => verifyPassword(usable?.passwordHash ?? (await dummyHash()), password))
    if (!ok || !usable) {
      await this.audit.security(this.db, info, { kind: 'staff_login_failed', severity: 'WARNING', ...subject, details: { step: 'password', status: s?.status ?? 'UNKNOWN', knownBrowser: browser !== null } })
      throw invalid()
    }
    if (outdated) await this.db.staffUser.updateMany({ where: { id: usable.id, passwordHash: usable.passwordHash }, data: { passwordHash: await this.busy(() => hashPassword(password)) } })
    if (!usable.mfaEnrolledAt) {
      const done = await this.db.$transaction(async (tx) => {
        const s = await lockStaff(tx, usable.id)
        // Suspended, given a new password or a second factor while the password was being checked: what was checked is worth nothing now.
        if (s?.status !== 'ACTIVE' || stampOf(s) !== stampOf(usable) || s.mfaEnrolledAt) return null
        return this.open(tx, s, 'password', info, previousToken)
      })
      if (!done) throw startAgain()
      await this.throttle.clear(done.email, browser, info)
      return done
    }
    const ticket = newToken()
    // The ticket remembers which password it was made for: a password change in between makes it worthless.
    await this.throttle.openTicket(hex(ticket), `${usable.id} ${stampOf(usable)}`, TICKET_MS)
    return { ticket, expiresInSeconds: TICKET_MS / 1000 }
  }

  /** The only place where a sign-in becomes a session. The row is locked and its state has just been checked by the caller. */
  private async open(tx: Prisma.TransactionClient, s: StaffUser, factor: 'password' | 'totp' | 'recovery', info: RequestInfo, previousToken: string | undefined): Promise<SignedIn> {
    if (!(await tx.staffSession.count({ where: { staffId: s.id, userAgent: info.userAgent } }))) await this.audit.security(tx, info, { kind: 'staff_new_device', severity: 'INFO', subject: { type: 'staff', id: s.id } })
    const session = await this.sessions.create(tx, s.id, info, previousToken)
    await this.audit.staff(tx, { id: s.id, role: s.roleCode }, info, { action: 'staff.login', entityType: 'staff_session', entityId: session.sessionId, after: { factor } })
    return { ...session, email: s.email, stamp: stampOf(s) }
  }

  /** Step 2, only for those who have turned it on. */
  async secondFactor(ticket: string, code: string, known: KnownBrowser, info: RequestInfo, previousToken: string | undefined): Promise<SignedIn> {
    const value = isToken(ticket) ? await this.throttle.useTicket(hex(ticket)) : null
    if (!value) throw startAgain()
    const [id, passwordAt] = value.split(' ') as [string, string]
    const who = await this.db.staffUser.findUnique({ where: { id }, select: { email: true, passwordChangedAt: true } })
    if (!who) throw startAgain()
    const browser = known(who.email, stampOf(who))
    await this.limitCodes(id, browser ? 'sign-in, known browser' : 'sign-in', info)
    const done = await this.db.$transaction(async (tx) => {
      const s = await lockStaff(tx, id)
      if (s?.status !== 'ACTIVE' || stampOf(s) !== passwordAt || !s.mfaEnrolledAt) return 'expired' as const
      const used = await this.factor.consume(tx, s, code)
      const subject = { type: 'staff' as const, id }
      if (!used) { await this.audit.security(tx, info, { kind: 'staff_login_failed', severity: 'WARNING', subject, details: { step: 'second factor' } }); return 'wrong' as const }
      if (!(await this.throttle.closeTicket(hex(ticket)))) return 'expired' as const
      if (used === 'recovery') await this.reportRecoveryCode(tx, id, s.recoveryCodeHashes.length - 1, info)
      return this.open(tx, s, used, info, previousToken)
    })
    if (done === 'expired') throw startAgain()
    if (done === 'wrong') throw wrongCode()
    await this.throttle.clear(done.email, browser, info)
    return done
  }

  async signOut(me: StaffActor, info: RequestInfo, sessionId = me.sessionId): Promise<boolean> {
    return this.db.$transaction(async (tx) => {
      await lockStaff(tx, me.id)
      if (!(await this.sessions.end(tx, me.id, sessionId))) return false
      await this.audit.staff(tx, me, info, { action: 'staff.logout', entityType: 'staff_session', entityId: sessionId })
      return true
    })
  }
  async signOutEverywhere(me: StaffActor, info: RequestInfo) {
    await this.db.$transaction(async (tx) => {
      await lockStaff(tx, me.id)
      const ended = await this.sessions.endAll(tx, me.id, 'LOGOUT_ALL')
      await this.audit.staff(tx, me, info, { action: 'staff.logout_all', entityType: 'staff', entityId: me.id, after: { ended } })
    })
  }

  /**
   * Who is it still? Asked before a sensitive action. The account decides which proof counts, not the request:
   * where the second factor is on, the password alone is refused.
   */
  async confirm(me: StaffActor, proof: { code?: string; password?: string }, info: RequestInfo) {
    await this.limitCodes(me.id, 'confirm', info)
    const seen = await this.db.staffUser.findUniqueOrThrow({ where: { id: me.id }, select: { passwordHash: true, mfaEnrolledAt: true } })
    const right = !seen.mfaEnrolledAt && (await this.busy(() => verifyPassword(seen.passwordHash ?? '', proof.password ?? ''))).ok
    const done = await this.db.$transaction(async (tx) => {
      const s = await lockStaff(tx, me.id)
      if (s?.status !== 'ACTIVE') return null
      const used = s.mfaEnrolledAt ? await this.factor.consume(tx, s, proof.code ?? '') : right && s.passwordHash === seen.passwordHash ? 'password' as const : null
      if (!used) { await this.audit.staff(tx, me, info, { action: 'staff.reauth', entityType: 'staff', entityId: me.id, result: 'FAILED', reason: s.mfaEnrolledAt ? 'wrong code' : 'wrong password' }); return s.mfaEnrolledAt ? 'code' as const : 'password' as const }
      const session = await this.sessions.rotate(tx, me, info)
      if (!session) throw new AppError(401, 'UNAUTHENTICATED', 'Sign in first') // rolled back: the code is not lost
      if (used === 'recovery') await this.reportRecoveryCode(tx, me.id, s.recoveryCodeHashes.length - 1, info)
      await this.audit.staff(tx, me, info, { action: 'staff.reauth', entityType: 'staff', entityId: me.id, after: { factor: used } })
      return session
    })
    if (done === 'password') throw new AppError(401, 'PASSWORD_WRONG', 'The password is wrong')
    if (!done || done === 'code') throw wrongCode()
    return done
  }

  /** Ends every session, this one included. The present password is the proof; where the second factor is on, that one must be recent as well. */
  async changePassword(me: StaffActor, current: string, next: string, info: RequestInfo) {
    if (me.mfaEnabled && Date.now() - me.mfaVerifiedAt.getTime() > RECENT_PROOF_MS) throw new AppError(403, 'REAUTH_REQUIRED', 'Confirm that it is you')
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
      const s = await this.lockMe(tx, me)
      if (s.mfaEnrolledAt && !me.mfaEnabled) throw new AppError(403, 'REAUTH_REQUIRED', 'Confirm that it is you') // turned on while the password was being checked
      const { count } = await tx.staffUser.updateMany({ where: { id: me.id, passwordHash: before.passwordHash }, data: { passwordHash, passwordChangedAt: new Date(), version: { increment: 1 } } })
      if (!count) throw new AppError(409, 'VERSION_CONFLICT', 'The account has changed meanwhile')
      await this.sessions.endAll(tx, me.id, 'PASSWORD_CHANGED')
      await this.audit.staff(tx, me, info, { action: 'staff.password_change', entityType: 'staff', entityId: me.id })
    })
  }

  /** For every change to one's own sign-in. The guard looked at the session before; it may have been ended since, for example by turning the second factor on. */
  private async lockMe(tx: Prisma.TransactionClient, me: StaffActor): Promise<StaffUser> {
    const s = await lockStaff(tx, me.id)
    if (s?.status !== 'ACTIVE' || !(await tx.staffSession.count({ where: { id: me.sessionId, revokedAt: null } }))) throw new AppError(401, 'UNAUTHENTICATED', 'Sign in first')
    return s
  }

  async renewRecoveryCodes(me: StaffActor, info: RequestInfo): Promise<string[]> {
    const { codes, hashes } = this.factor.newRecoveryCodes(me.id)
    await this.db.$transaction(async (tx) => {
      if (!(await this.lockMe(tx, me)).mfaEnrolledAt) throw new AppError(409, 'INVALID_STATE', 'The second factor is off')
      await tx.staffUser.update({ where: { id: me.id }, data: { recoveryCodeHashes: hashes }, select: { id: true } })
      await this.audit.staff(tx, me, info, { action: 'staff.recovery_codes_renewed', entityType: 'staff', entityId: me.id })
    })
    return codes
  }

  /** A new secret for the authenticator app. It opens and closes nothing until its first code has come back. */
  async beginSecondFactor(me: StaffActor, info: RequestInfo) {
    return this.db.$transaction(async (tx) => {
      if ((await this.lockMe(tx, me)).mfaEnrolledAt) throw new AppError(409, 'INVALID_STATE', 'The second factor is already on')
      const secret = this.factor.newSecret(me.id)
      await tx.staffUser.update({ where: { id: me.id }, data: { totpSecretEnc: secret, totpLastStep: 0, recoveryCodeHashes: [] }, select: { id: true } })
      await this.audit.staff(tx, me, info, { action: 'staff.mfa_begin', entityType: 'staff', entityId: me.id })
      const plain = this.factor.secretOf({ id: me.id, totpSecretEnc: secret })
      return { secret: base32(plain), otpauthUri: otpauthUri(plain, me.email) }
    })
  }
  /** Other devices were let in without it, so they are signed out. */
  async enableSecondFactor(me: StaffActor, code: string, info: RequestInfo): Promise<string[]> {
    await this.limitCodes(me.id, 'confirm', info)
    const codes = await this.db.$transaction(async (tx) => {
      const s = await this.lockMe(tx, me)
      if (s.mfaEnrolledAt || !s.totpSecretEnc) throw new AppError(409, 'INVALID_STATE', 'Start again')
      const step = matchTotp(this.factor.secretOf(s), code, Date.now())
      if (step === null) { await this.audit.staff(tx, me, info, { action: 'staff.mfa_enable', entityType: 'staff', entityId: me.id, result: 'FAILED', reason: 'wrong code' }); return null }
      const made = this.factor.newRecoveryCodes(me.id)
      await tx.staffUser.update({ where: { id: me.id }, data: { mfaEnrolledAt: new Date(), totpLastStep: step, recoveryCodeHashes: made.hashes, version: { increment: 1 } }, select: { id: true } })
      const ended = await this.sessions.endOthers(tx, me.id, me.sessionId)
      await this.audit.staff(tx, me, info, { action: 'staff.mfa_enable', entityType: 'staff', entityId: me.id, after: { ended } })
      await this.audit.security(tx, info, { kind: 'staff_mfa_enabled', severity: 'WARNING', subject: { type: 'staff', id: me.id } })
      return made.codes
    })
    if (!codes) throw wrongCode()
    return codes
  }
  /** Needs a code in the same request: a session that was opened long ago is not enough to take the lock off. */
  async disableSecondFactor(me: StaffActor, code: string, info: RequestInfo) {
    await this.limitCodes(me.id, 'confirm', info)
    const done = await this.db.$transaction(async (tx) => {
      const s = await this.lockMe(tx, me)
      if (!s.mfaEnrolledAt) throw new AppError(409, 'INVALID_STATE', 'The second factor is off')
      if (!(await this.factor.consume(tx, s, code))) { await this.audit.staff(tx, me, info, { action: 'staff.mfa_disable', entityType: 'staff', entityId: me.id, result: 'FAILED', reason: 'wrong code' }); return false }
      await tx.staffUser.update({ where: { id: me.id }, data: { mfaEnrolledAt: null, totpSecretEnc: null, totpLastStep: 0, recoveryCodeHashes: [], version: { increment: 1 } }, select: { id: true } })
      await this.audit.staff(tx, me, info, { action: 'staff.mfa_disable', entityType: 'staff', entityId: me.id })
      await this.audit.security(tx, info, { kind: 'staff_mfa_disabled', severity: 'WARNING', subject: { type: 'staff', id: me.id } })
      return true
    })
    if (!done) throw wrongCode()
  }

  /**
   * Shows whose account the link is for. The first browser that opens it owns it ("browser" is the value of its cookie); it can come back.
   * Another one gets nothing, and the owners can see it: whoever holds the link could set the password.
   */
  async openSetup(token: string, browser: string, info: RequestInfo) {
    return this.db.$transaction(async (tx) => {
      const s = await this.lockInvited(tx, token)
      if (!s) return null
      const subject = { type: 'staff' as const, id: s.id }
      if (s.setupBrowserHash && !Buffer.from(sha256(browser)).equals(s.setupBrowserHash)) { await this.audit.security(tx, info, { kind: 'staff_setup_opened_elsewhere', severity: 'CRITICAL', subject }); return null }
      if (!s.setupBrowserHash) {
        await tx.staffUser.update({ where: { id: s.id }, data: { setupBrowserHash: sha256(browser) }, select: { id: true } })
        await this.audit.security(tx, info, { kind: 'staff_setup_opened', severity: 'INFO', subject })
      }
      return { email: s.email, fullName: s.fullName }
    }).then((r) => { if (!r) throw badLink(); return r }) // outside, so that the event is kept
  }

  /** The password makes the account active. No session: the person signs in normally afterwards. */
  async finishSetup(token: string, browser: string | undefined, password: string, info: RequestInfo): Promise<void> {
    if (!isToken(browser)) throw badLink()
    const { email, fullName } = await this.openSetup(token, browser, info)
    this.assertPassword(password, [email, fullName])
    const passwordHash = await this.busy(() => hashPassword(password))
    await this.db.$transaction(async (tx) => {
      const s = await this.lockInvited(tx, token)
      if (!s?.setupBrowserHash || !Buffer.from(sha256(browser)).equals(s.setupBrowserHash)) throw badLink()
      await tx.staffUser.update({ where: { id: s.id }, data: { status: 'ACTIVE', passwordHash, passwordChangedAt: new Date(), setupTokenHash: null, setupBrowserHash: null, setupExpiresAt: null, version: { increment: 1 } }, select: { id: true } })
      await this.audit.staff(tx, { id: s.id, role: s.roleCode }, info, { action: 'staff.setup_finished', entityType: 'staff', entityId: s.id, before: { status: 'INVITED' }, after: { status: 'ACTIVE' } })
    })
  }

  private async lockInvited(tx: Prisma.TransactionClient, token: string): Promise<StaffUser | null> {
    if (!isToken(token)) return null
    const [row] = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM staff_users WHERE setup_token_hash = ${sha256(token)} AND status = 'INVITED' AND setup_expires_at > now() FOR NO KEY UPDATE`
    return row ? tx.staffUser.findUniqueOrThrow({ where: { id: row.id } }) : null
  }
  private reportRecoveryCode(tx: Prisma.TransactionClient, id: string, left: number, info: RequestInfo) {
    return this.audit.security(tx, info, { kind: 'staff_recovery_code_used', severity: 'WARNING', subject: { type: 'staff', id }, details: { left } })
  }
  private assertPassword(password: string, personal: string[]) {
    const code = passwordProblem(password, personal)
    if (code) throw new AppError(422, 'VALIDATION_FAILED', 'Some fields are not valid', [{ field: 'password', code }])
  }
  /** Separate counters: a stranger who knows the password cannot use up the attempts of the person who is already inside. */
  private async limitCodes(staffId: string, use: 'sign-in' | 'sign-in, known browser' | 'confirm', info: RequestInfo) {
    const v = await this.limiter.consume('mfa-code', `${staffId}:${use}`, 10, 900_000).catch(() => { throw unavailable() })
    if (v.allowed) { if (v.remaining === 0) await this.audit.security(this.db, info, { kind: 'staff_code_attempts_exceeded', severity: 'CRITICAL', subject: { type: 'staff', id: staffId }, details: { use } }); return }
    throw tooMany(v.resetMs)
  }
  private async busy<T>(fn: () => Promise<T>): Promise<T> {
    try { return await fn() } catch (e) { throw e instanceof PasswordBusyError ? unavailable() : e }
  }
}
