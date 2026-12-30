import { Injectable } from '@nestjs/common'
import type { CustomerActor, RequestInfo, StaffActor } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import { AppError } from '../common/problem.js'
import type { Customer } from '../generated/prisma/client.js'
import { PrismaService } from '../infra/prisma.service.js'
import { CustomerSessions } from './customer-sessions.js'
import { OtpService } from './otp.service.js'

type Locked = Pick<Customer, 'id' | 'firstName' | 'lastName' | 'status'> & { phone: string }

@Injectable()
export class CustomerAuth {
  constructor(private readonly db: PrismaService, private readonly otp: OtpService, private readonly sessions: CustomerSessions, private readonly audit: AuditService) {}

  /**
   * The code is used up before anything is written. If the database fails after that, the customer asks for a new code:
   * the other order would let one code open two sessions.
   */
  async signIn(phone: string, challenge: string, code: string, info: RequestInfo, previousToken: string | undefined) {
    if (!(await this.otp.consume(phone, challenge, code, info))) throw new AppError(401, 'OTP_INVALID', 'The code is wrong or has expired')
    const result = await this.db.$transaction(async (tx) => {
      const [c] = await tx.$queryRaw<Locked[]>`
        INSERT INTO customers (phone) VALUES (${phone}) ON CONFLICT (phone) DO UPDATE SET status = customers.status
        RETURNING id, phone, first_name AS "firstName", last_name AS "lastName", status`
      const subject = { type: 'customer' as const, id: c!.id }
      if (c!.status !== 'ACTIVE') { await this.audit.security(tx, info, { kind: 'customer_login_blocked', severity: 'WARNING', subject }); return null }
      const session = await this.sessions.create(tx, c!.id, info, previousToken)
      await this.audit.security(tx, info, { kind: 'customer_login', severity: 'INFO', subject, details: { sessionId: session.sessionId } })
      return { ...session, customer: c! }
    })
    // Only the owner of the phone gets this far, so this answer reveals nothing to others.
    if (!result) throw new AppError(403, 'ACCOUNT_BLOCKED', 'This account is blocked')
    return result
  }

  /** Reads the profile, or writes the names first. Only ever the row of the one who asks. */
  async profile(id: string, names?: { firstName: string; lastName: string }) {
    const select = { id: true, phone: true, firstName: true, lastName: true, createdAt: true } as const, where = { id }
    const { phone, createdAt, ...rest } = names ? await this.db.customer.update({ where, data: { firstName: names.firstName, lastName: names.lastName }, select }) : await this.db.customer.findUniqueOrThrow({ where, select })
    return { ...rest, phone: phone!, memberSince: createdAt }
  }

  async signOut(me: CustomerActor, info: RequestInfo) {
    await this.sessions.end(me.id, me.sessionId, info)
  }

  async signOutEverywhere(me: CustomerActor, info: RequestInfo) {
    await this.db.$transaction((tx) => this.sessions.endAll(tx, me.id, 'LOGOUT_ALL', info))
  }

  /** Blocking also ends every session, in the same transaction. */
  async setBlocked(actor: StaffActor, id: string, blocked: boolean, reason: string, info: RequestInfo) {
    const [from, to] = blocked ? ['ACTIVE', 'BLOCKED'] : ['BLOCKED', 'ACTIVE']
    await this.db.$transaction(async (tx) => {
      const { count } = await tx.customer.updateMany({ where: { id, status: from! }, data: { status: to! } })
      if (!count) {
        if (!(await tx.customer.count({ where: { id } }))) throw new AppError(404, 'NOT_FOUND', 'Not found')
        throw new AppError(409, 'INVALID_STATE', 'The account is not in the right state')
      }
      if (blocked) await this.sessions.endAll(tx, id, 'BLOCKED', info)
      await this.audit.staff(tx, actor, info, { action: blocked ? 'customer.block' : 'customer.unblock', entityType: 'customer', entityId: id, before: { status: from! }, after: { status: to! }, reason })
    })
  }
}
