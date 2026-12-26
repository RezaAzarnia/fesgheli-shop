import { Injectable } from '@nestjs/common'
import type { RequestInfo } from '../access/access.js'
import type { Prisma } from '../generated/prisma/client.js'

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
 */
@Injectable()
export class AuditService {
  async staff(db: Db, actor: { id: string; role: string } | null, info: RequestInfo, e: AuditEntry): Promise<void> {
    await db.auditLog.create({ data: { ...e, staffId: actor?.id ?? null, actorRole: actor?.role ?? null, ...info }, select: { id: true } })
  }

  async security(db: Db, info: RequestInfo, e: SecurityEntry): Promise<void> {
    await db.securityEvent.create({
      data: { kind: e.kind, severity: e.severity, subjectType: e.subject?.type ?? null, subjectId: e.subject?.id ?? null, ip: info.ip, requestId: info.requestId, details: e.details ?? {} }, select: { id: true },
    })
  }
}
