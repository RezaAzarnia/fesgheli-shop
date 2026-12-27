import { Injectable } from '@nestjs/common'
import type { RequestInfo } from '../access/access.js'
import { latinDigits } from '../common/digits.js'
import { redactText } from '../common/redact.js'
import type { Prisma } from '../generated/prisma/client.js'

/** redactText also turns Persian digits into Latin ones to find numbers; a text without anything to hide stays exactly as it was. */
const cleanText = (v: string) => { const r = redactText(v); return r === latinDigits(v) ? v : r }
/** Values only: names such as "sessionId" are chosen by us and must stay readable. */
const clean = <T extends Prisma.InputJsonObject>(o: T): T => JSON.parse(JSON.stringify(o), (_k, v: unknown) => (typeof v === 'string' ? cleanText(v) : v)) as T

type Db = Pick<Prisma.TransactionClient, 'auditLog' | 'securityEvent'>
export interface AuditEntry {
  action: string
  entityType: string
  entityId: string
  before?: Prisma.InputJsonObject
  after?: Prisma.InputJsonObject
  result?: 'SUCCESS' | 'DENIED' | 'FAILED'
  reason?: string
}
export interface SecurityEntry { kind: string; severity: 'INFO' | 'WARNING' | 'CRITICAL'; subject?: { type: 'customer' | 'staff'; id: string }; details?: Prisma.InputJsonObject }

/**
 * Audit trail: what staff did. Security events: signs of attack, for customers and staff.
 * Callers pass their transaction, so a change and its record exist together or not at all.
 * Never put a password, code, token or phone number in an entry: rows cannot be deleted.
 * People do type them into a reason, so every text is cleaned here once more.
 */
@Injectable()
export class AuditService {
  async staff(db: Db, actor: { id: string; role: string } | null, info: RequestInfo, e: AuditEntry): Promise<void> {
    await db.auditLog.create({ data: { ...e, ...(e.reason === undefined ? {} : { reason: redactText(e.reason) }), ...(e.before && { before: clean(e.before) }), ...(e.after && { after: clean(e.after) }), staffId: actor?.id ?? null, actorRole: actor?.role ?? null, ...info }, select: { id: true } })
  }

  async security(db: Db, info: RequestInfo, e: SecurityEntry): Promise<void> {
    await db.securityEvent.create({
      data: { kind: e.kind, severity: e.severity, subjectType: e.subject?.type ?? null, subjectId: e.subject?.id ?? null, ip: info.ip, requestId: info.requestId, details: clean(e.details ?? {}) }, select: { id: true },
    })
  }
}
