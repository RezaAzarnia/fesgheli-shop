import { Injectable } from '@nestjs/common'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { ALL_PERMISSIONS, isPermission, OWNER_ONLY } from '../access/permissions.js'
import { AuditService } from '../audit/audit.service.js'
import { STAFF_LIMITS as LIMITS, sessionState, TOUCH_EVERY_MS } from '../auth/session-rules.js'
import { isToken, newToken, sha256 } from '../common/tokens.js'
import type { Prisma } from '../generated/prisma/client.js'
import { PrismaService } from '../infra/prisma.service.js'
import { lockStaff } from './second-factor.js'

type Reason = 'LOGOUT' | 'LOGOUT_ALL' | 'REUSE' | 'SUSPENDED' | 'ROLE_CHANGED' | 'PASSWORD_CHANGED' | 'ACCESS_RESET'
export interface NewSession { token: string; sessionId: string; expiresAt: Date }

@Injectable()
export class StaffSessions {
  constructor(private readonly db: PrismaService, private readonly audit: AuditService) {}

  /** Call only after the whole sign-in, with the staff row locked. */
  async create(tx: Prisma.TransactionClient, staffId: string, info: RequestInfo, previousToken: string | undefined): Promise<NewSession> {
    if (isToken(previousToken)) await tx.staffSession.updateMany({ where: { tokenHash: sha256(previousToken), revokedAt: null }, data: { revokedAt: new Date(), revokedReason: 'LOGOUT' } })
    const live = { staffId, revokedAt: null, expiresAt: { gt: new Date() }, lastSeenAt: { gt: new Date(Date.now() - LIMITS.idleMs) } }
    const extra = await tx.staffSession.findMany({ where: live, orderBy: { lastSeenAt: 'desc' }, skip: LIMITS.max - 1, select: { id: true } })
    if (extra.length) {
      await tx.staffSession.updateMany({ where: { id: { in: extra.map((s) => s.id) }, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: 'LIMIT' } })
      await this.audit.security(tx, info, { kind: 'staff_session_limit', severity: 'WARNING', subject: { type: 'staff', id: staffId }, details: { ended: extra.length } })
    }
    return this.insert(tx, staffId, info, new Date(Date.now() + LIMITS.absoluteMs))
  }

  /** After a fresh proof of identity: new token, same end time, old token dead. */
  async rotate(tx: Prisma.TransactionClient, me: StaffActor, info: RequestInfo): Promise<NewSession | null> {
    const old = await tx.staffSession.findUnique({ where: { id: me.sessionId }, select: { expiresAt: true } })
    const { count } = await tx.staffSession.updateMany({ where: { id: me.sessionId, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: 'ROTATED' } })
    return old && count ? this.insert(tx, me.id, info, old.expiresAt) : null
  }

  private async insert(tx: Prisma.TransactionClient, staffId: string, info: RequestInfo, expiresAt: Date): Promise<NewSession> {
    const token = newToken()
    const { id } = await tx.staffSession.create({ data: { staffId, tokenHash: sha256(token), mfaVerifiedAt: new Date(), ip: info.ip, userAgent: info.userAgent, expiresAt }, select: { id: true } })
    return { token, sessionId: id, expiresAt }
  }

  /** Reads role and permissions from the database each time: a change counts from the next request. */
  async check(token: string, info: RequestInfo, changes: boolean): Promise<StaffActor | null> {
    if (!isToken(token)) return null
    const s = await this.db.staffSession.findUnique({ where: { tokenHash: sha256(token) }, include: { staff: { include: { role: { include: { permissions: true } } } } } })
    if (!s) return null
    const state = sessionState(s, LIMITS, Date.now(), changes)
    if (state === 'REUSED') {
      // Whoever sent it has a copy of a token that was replaced. We cannot tell which side is the thief, so both are signed out.
      await this.db.$transaction(async (tx) => {
        await lockStaff(tx, s.staffId)
        // Once per token. Otherwise whoever holds an old, worthless token could sign the person out again and again.
        const { count } = await tx.staffSession.updateMany({ where: { id: s.id, revokedReason: 'ROTATED' }, data: { revokedReason: 'REUSE' } })
        if (!count) return
        await this.endAll(tx, s.staffId, 'REUSE')
        await this.audit.security(tx, info, { kind: 'staff_token_reuse', severity: 'CRITICAL', subject: { type: 'staff', id: s.staffId }, details: { sessionId: s.id } })
      })
    }
    if (state !== 'ACTIVE' || s.staff.status !== 'ACTIVE') return null
    await this.db.staffSession.updateMany({ where: { id: s.id, revokedAt: null, lastSeenAt: { lt: new Date(Date.now() - TOUCH_EVERY_MS) } }, data: { lastSeenAt: new Date() } })
    const { id, email, fullName, roleCode, role } = s.staff
    const permissions = new Set(roleCode === 'owner' ? ALL_PERMISSIONS : role.permissions.map((p) => p.permissionCode).filter(isPermission).filter((p) => !OWNER_ONLY.has(p)))
    return { kind: 'staff', id, email, fullName, role: roleCode, permissions, sessionId: s.id, mfaVerifiedAt: s.mfaVerifiedAt, mfaEnabled: s.staff.mfaEnrolledAt !== null }
  }

  list(staffId: string) {
    const now = Date.now()
    return this.db.staffSession.findMany({ where: { staffId, revokedAt: null, expiresAt: { gt: new Date(now) }, lastSeenAt: { gt: new Date(now - LIMITS.idleMs) } }, orderBy: { lastSeenAt: 'desc' }, select: { id: true, userAgent: true, ip: true, createdAt: true, lastSeenAt: true } })
  }

  async end(tx: Prisma.TransactionClient, staffId: string, sessionId: string): Promise<boolean> {
    return (await tx.staffSession.updateMany({ where: { id: sessionId, staffId, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: 'LOGOUT' } })).count === 1
  }

  async endOthers(tx: Prisma.TransactionClient, staffId: string, keep: string): Promise<number> {
    return (await tx.staffSession.updateMany({ where: { staffId, revokedAt: null, id: { not: keep } }, data: { revokedAt: new Date(), revokedReason: 'LOGOUT_ALL' } })).count
  }

  async endAll(tx: Prisma.TransactionClient, staffId: string, reason: Reason): Promise<number> {
    return (await tx.staffSession.updateMany({ where: { staffId, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: reason } })).count
  }
}
