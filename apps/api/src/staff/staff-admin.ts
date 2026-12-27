import { Injectable } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { isPermission, OWNER_ONLY, type Permission } from '../access/permissions.js'
import { AuditService } from '../audit/audit.service.js'
import { newToken, sha256 } from '../common/tokens.js'
import { AppError } from '../common/problem.js'
import type { Prisma, StaffUser } from '../generated/prisma/client.js'
import { PrismaService } from '../infra/prisma.service.js'
import { lockStaff, SecondFactor } from './second-factor.js'
import { StaffSessions } from './staff-sessions.js'

const SETUP_MS = 48 * 3_600_000
const SAFE = { id: true, email: true, fullName: true, roleCode: true, status: true, version: true, mfaEnrolledAt: true, createdAt: true } as const
const conflict = (code: string, title: string) => new AppError(409, code, title)

@Injectable()
export class StaffAdmin {
  constructor(private readonly db: PrismaService, private readonly factor: SecondFactor, private readonly sessions: StaffSessions, private readonly audit: AuditService) {}

  list() { return this.db.staffUser.findMany({ select: SAFE, orderBy: { createdAt: 'asc' }, take: 200 }) }

  async invite(actor: StaffActor, input: { email: string; fullName: string; role: string }, info: RequestInfo) {
    try {
      return await this.db.$transaction(async (tx) => {
        await this.lockOwners(tx, actor)
        return this.insertInvited(tx, actor, input, info)
      })
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') throw conflict('EMAIL_IN_USE', 'This email already has an account')
      throw e
    }
  }

  /** Used by the invitation and by the first-owner command. */
  async insertInvited(tx: Prisma.TransactionClient, actor: StaffActor | null, input: { email: string; fullName: string; role: string }, info: RequestInfo) {
    if (!(await tx.role.count({ where: { code: input.role } }))) throw new AppError(422, 'VALIDATION_FAILED', 'Some fields are not valid', [{ field: 'role', code: 'UNKNOWN' }])
    const id = randomUUID(), link = this.newLink()
    const staff = await tx.staffUser.create({ data: { id, email: input.email, fullName: input.fullName, roleCode: input.role, totpSecretEnc: this.factor.newSecret(id), ...link.data }, select: SAFE })
    await this.audit.staff(tx, actor, info, { action: 'staff.invite', entityType: 'staff', entityId: id, after: { role: input.role } })
    return { staff, setupToken: link.token, setupExpiresAt: link.data.setupExpiresAt }
  }

  changeRole(actor: StaffActor, id: string, role: string, version: number, info: RequestInfo) {
    return this.change(actor, id, version, async (tx, s) => {
      if (!(await tx.role.count({ where: { code: role } }))) throw new AppError(422, 'VALIDATION_FAILED', 'Some fields are not valid', [{ field: 'role', code: 'UNKNOWN' }])
      if (s.roleCode === role) throw conflict('INVALID_STATE', 'The person already has this role')
      await this.sessions.endAll(tx, id, 'ROLE_CHANGED')
      await this.audit.staff(tx, actor, info, { action: 'staff.role_change', entityType: 'staff', entityId: id, before: { role: s.roleCode }, after: { role } })
      return { roleCode: role }
    })
  }

  suspend(actor: StaffActor, id: string, version: number, reason: string, info: RequestInfo) {
    return this.change(actor, id, version, async (tx, s) => {
      if (s.status === 'SUSPENDED') throw conflict('INVALID_STATE', 'The account is already suspended')
      await this.sessions.endAll(tx, id, 'SUSPENDED')
      await this.audit.staff(tx, actor, info, { action: 'staff.suspend', entityType: 'staff', entityId: id, before: { status: s.status }, after: { status: 'SUSPENDED' }, reason })
      return { status: 'SUSPENDED', setupTokenHash: null, setupBrowserHash: null, setupExpiresAt: null }
    })
  }

  /**
   * For a lost phone, a forgotten password, an expired invitation and the return of a suspended person.
   * Everything secret is made new, so nothing from before works.
   */
  async resetAccess(actor: StaffActor, id: string, version: number, reason: string, info: RequestInfo) {
    const link = this.newLink()
    const staff = await this.change(actor, id, version, async (tx, s) => {
      await this.sessions.endAll(tx, id, 'ACCESS_RESET')
      await this.audit.staff(tx, actor, info, { action: 'staff.access_reset', entityType: 'staff', entityId: id, before: { status: s.status }, after: { status: 'INVITED' }, reason })
      return this.resetData(id, link.data)
    })
    return { staff, setupToken: link.token, setupExpiresAt: link.data.setupExpiresAt }
  }
  private resetData(id: string, link: { setupTokenHash: Uint8Array<ArrayBuffer>; setupExpiresAt: Date }) {
    return { status: 'INVITED', passwordHash: null, passwordChangedAt: null, mfaEnrolledAt: null, totpLastStep: 0, recoveryCodeHashes: [], totpSecretEnc: this.factor.newSecret(id), setupBrowserHash: null, ...link }
  }

  /** The command on the server, for the day no owner can sign in. */
  async bootstrapOwner(input: { email: string; fullName: string }, reset: boolean, info: RequestInfo) {
    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('staff-owners'))`
      const existing = await tx.staffUser.findUnique({ where: { email: input.email } })
      if (reset) {
        if (existing?.roleCode !== 'owner') throw new Error('no owner has this email')
        const link = this.newLink()
        await lockStaff(tx, existing.id)
        await this.sessions.endAll(tx, existing.id, 'ACCESS_RESET')
        await tx.staffUser.update({ where: { id: existing.id }, data: { ...this.resetData(existing.id, link.data), version: { increment: 1 } }, select: { id: true } })
        await this.audit.staff(tx, null, info, { action: 'staff.access_reset', entityType: 'staff', entityId: existing.id, reason: 'server command' })
        await this.audit.security(tx, info, { kind: 'owner_reset_by_command', severity: 'CRITICAL', subject: { type: 'staff', id: existing.id } })
        return { setupToken: link.token, setupExpiresAt: link.data.setupExpiresAt }
      }
      if (await tx.staffUser.count({ where: { roleCode: 'owner' } })) throw new Error('an owner already exists. More owners are invited in the admin panel; a lost access needs --reset')
      return this.insertInvited(tx, null, { ...input, role: 'owner' }, info)
    })
  }

  async roles() {
    return (await this.db.role.findMany({ include: { permissions: true, _count: { select: { staff: true } } }, orderBy: { code: 'asc' } })).map((r) => ({ code: r.code, name: r.name, staffCount: r._count.staff, permissions: r.permissions.map((p) => p.permissionCode).filter(isPermission).sort() }))
  }

  /** "expected" is the list the owner was looking at. If someone changed it meanwhile, nothing is overwritten. */
  async setPermissions(actor: StaffActor, code: string, expected: Permission[], wanted: Permission[], info: RequestInfo) {
    if (code === 'owner') throw conflict('INVALID_STATE', 'The owner has every permission')
    if (wanted.some((p) => OWNER_ONLY.has(p))) throw new AppError(422, 'VALIDATION_FAILED', 'Some fields are not valid', [{ field: 'permissions', code: 'OWNER_ONLY' }])
    await this.db.$transaction(async (tx) => {
      await this.lockOwners(tx, actor)
      const role = await tx.role.findUnique({ where: { code }, include: { permissions: true } })
      if (!role) throw new AppError(404, 'NOT_FOUND', 'Not found')
      const before = role.permissions.map((p) => p.permissionCode).filter(isPermission).sort(), after = [...new Set(wanted)].sort()
      if (before.join() !== [...new Set(expected)].sort().join()) throw conflict('VERSION_CONFLICT', 'The role has changed meanwhile')
      await tx.rolePermission.deleteMany({ where: { roleCode: code, permissionCode: { notIn: after } } })
      await tx.rolePermission.createMany({ data: after.map((permissionCode) => ({ roleCode: code, permissionCode })), skipDuplicates: true })
      await this.audit.staff(tx, actor, info, { action: 'role.permissions_change', entityType: 'role', entityId: code, before: { permissions: before }, after: { permissions: after } })
    })
  }

  /** Common rules of every change to a person: not yourself, not a stale version, and one working owner must remain. */
  private change(actor: StaffActor, id: string, version: number, decide: (tx: Prisma.TransactionClient, s: StaffUser) => Promise<Prisma.StaffUserUncheckedUpdateInput>) {
    if (id === actor.id) throw conflict('NOT_YOURSELF', 'Another owner must do this')
    return this.db.$transaction(async (tx) => {
      await this.lockOwners(tx, actor) // the actor is an active owner and stays one until the end, so one always remains
      const s = await lockStaff(tx, id)
      if (!s) throw new AppError(404, 'NOT_FOUND', 'Not found')
      if (s.version !== version) throw conflict('VERSION_CONFLICT', 'The account has changed meanwhile')
      const data = await decide(tx, s)
      return tx.staffUser.update({ where: { id }, data: { ...data, version: { increment: 1 } }, select: SAFE })
    })
  }

  /** One change at a time, and the actor is checked again inside: two owners cannot remove each other at the same moment. */
  private async lockOwners(tx: Prisma.TransactionClient, actor: StaffActor) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('staff-owners'))`
    const s = await lockStaff(tx, actor.id)
    if (s?.status !== 'ACTIVE' || s.roleCode !== 'owner') throw new AppError(403, 'FORBIDDEN', 'Not allowed')
  }

  private newLink() {
    const token = newToken()
    return { token, data: { setupTokenHash: sha256(token), setupExpiresAt: new Date(Date.now() + SETUP_MS) } }
  }
}
