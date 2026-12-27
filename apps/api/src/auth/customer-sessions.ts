import { Injectable } from '@nestjs/common'
import type { CustomerActor, RequestInfo } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import type { Prisma } from '../generated/prisma/client.js'
import { PrismaService } from '../infra/prisma.service.js'
import { CUSTOMER_LIMITS as LIMITS, sessionState, TOUCH_EVERY_MS } from './session-rules.js'
import { isToken, newToken, sha256 } from '../common/tokens.js'

type Reason = 'LOGOUT' | 'LOGOUT_ALL' | 'LIMIT' | 'REUSE' | 'BLOCKED'

@Injectable()
export class CustomerSessions {
  constructor(private readonly db: PrismaService, private readonly audit: AuditService) {}

  /** The customer row must be locked by the caller: that keeps the limit true for sign-ins at the same moment. */
  async create(tx: Prisma.TransactionClient, customerId: string, info: RequestInfo, previousToken: string | undefined) {
    // The browser's earlier session ends, whoever it belonged to: a planted cookie is worth nothing after sign-in.
    if (isToken(previousToken)) await tx.customerSession.updateMany({ where: { tokenHash: sha256(previousToken), revokedAt: null }, data: { revokedAt: new Date(), revokedReason: 'LOGOUT' } })
    const extra = await tx.customerSession.findMany({ where: { customerId, revokedAt: null, expiresAt: { gt: new Date() } }, orderBy: { lastSeenAt: 'desc' }, skip: LIMITS.max - 1, select: { id: true } })
    if (extra.length) await tx.customerSession.updateMany({ where: { id: { in: extra.map((s) => s.id) }, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: 'LIMIT' } })
    const token = newToken()
    const s = await tx.customerSession.create({ data: { customerId, tokenHash: sha256(token), ip: info.ip, userAgent: info.userAgent, expiresAt: new Date(Date.now() + LIMITS.absoluteMs) }, select: { id: true, expiresAt: true } })
    return { token, sessionId: s.id, expiresAt: s.expiresAt }
  }

  async check(token: string, _info: RequestInfo, changes: boolean): Promise<CustomerActor | null> {
    if (!isToken(token)) return null
    const s = await this.db.customerSession.findUnique({ where: { tokenHash: sha256(token) }, include: { customer: true } })
    if (!s || s.customer.status !== 'ACTIVE' || sessionState(s, LIMITS, Date.now(), changes) !== 'ACTIVE') return null
    await this.db.customerSession.updateMany({ where: { id: s.id, revokedAt: null, lastSeenAt: { lt: new Date(Date.now() - TOUCH_EVERY_MS) } }, data: { lastSeenAt: new Date() } })
    const { id, phone, firstName, lastName } = s.customer
    return phone === null ? null : { kind: 'customer', id, phone, firstName, lastName, sessionId: s.id }
  }

  list(customerId: string) {
    const now = Date.now()
    return this.db.customerSession.findMany({ where: { customerId, revokedAt: null, expiresAt: { gt: new Date(now) }, lastSeenAt: { gt: new Date(now - LIMITS.idleMs) } }, orderBy: { lastSeenAt: 'desc' }, select: { id: true, userAgent: true, ip: true, createdAt: true, lastSeenAt: true } })
  }

  /** The owner is part of the condition, so another customer's id simply matches nothing. */
  async end(customerId: string, sessionId: string, info: RequestInfo): Promise<boolean> {
    return this.db.$transaction(async (tx) => {
      const { count } = await tx.customerSession.updateMany({ where: { id: sessionId, customerId, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: 'LOGOUT' } })
      if (count) await this.audit.security(tx, info, { kind: 'customer_logout', severity: 'INFO', subject: { type: 'customer', id: customerId }, details: { sessionId } })
      return count === 1
    })
  }

  /** Locks the customer first: a sign-in at the same moment either finishes before and is ended, or starts after. */
  async endAll(tx: Prisma.TransactionClient, customerId: string, reason: Reason, info: RequestInfo): Promise<number> {
    await tx.$queryRaw`SELECT 1 FROM customers WHERE id = ${customerId}::uuid FOR NO KEY UPDATE`
    const { count } = await tx.customerSession.updateMany({ where: { customerId, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: reason } })
    await this.audit.security(tx, info, { kind: 'customer_sessions_ended', severity: 'INFO', subject: { type: 'customer', id: customerId }, details: { reason, count } })
    return count
  }
}
