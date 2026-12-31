import { Injectable } from '@nestjs/common'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import { notFound, stale } from '../catalog/base-lists.js'
import { sha256 } from '../common/tokens.js'
import type { Expense } from '../generated/prisma/client.js'
import { PrismaService } from '../infra/prisma.service.js'
import { operation } from '../inventory/inventory.service.js'
import { fromDate, toDate } from './days.js'
import type { ExpenseDto, ExpenseInputDto, ExpenseKind, ExpensePageDto, ExpensesQueryDto, ExpenseUpdateDto, ExpenseVoidDto } from './purchases.dto.js'
import { keyReused, onlyOnce, taken } from './purchases.service.js'

const view = (e: Expense & { staff: { fullName: string } }): ExpenseDto => ({ id: e.id, spentOn: fromDate(e.spentOn), kind: e.kind as ExpenseKind, title: e.title, amountIrr: String(e.amountIrr), staffName: e.staff.fullName, version: e.version, voidReason: e.voidReason })
const WITH = { staff: { select: { fullName: true } } } as const
const figures = (e: Pick<Expense, 'spentOn' | 'kind' | 'title' | 'amountIrr'>) => ({ spentOn: fromDate(e.spentOn), kind: e.kind, title: e.title, amountIrr: String(e.amountIrr) })

@Injectable()
export class ExpensesService {
  constructor(private readonly db: PrismaService, private readonly audit: AuditService) {}

  async list(q: ExpensesQueryDto): Promise<ExpensePageDto> {
    const where = { ...(q.kind ? { kind: q.kind } : {}), ...(q.from || q.to ? { spentOn: { ...(q.from ? { gte: toDate(q.from) } : {}), ...(q.to ? { lte: toDate(q.to) } : {}) } } : {}) }, take = q.pageSize ?? 25
    const [total, rows, sum] = await Promise.all([this.db.expense.count({ where }), this.db.expense.findMany({ where, include: WITH, orderBy: [{ spentOn: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }], take, skip: ((q.page ?? 1) - 1) * take }), this.db.expense.aggregate({ where: { ...where, voidedAt: null }, _sum: { amountIrr: true } })])
    return { total, items: rows.map(view), sumIrr: String(sum._sum.amountIrr ?? 0n) }
  }

  async record(me: StaffActor, key: string | undefined, b: ExpenseInputDto, info: RequestInfo): Promise<ExpenseDto> {
    const id = operation(key), digest = sha256(JSON.stringify([me.id, b.spentOn, b.kind, b.title, b.amountIrr]))
    await this.db.change(async (tx) => {
      await onlyOnce(tx, id)
      const old = await tx.expense.findUnique({ where: { id }, select: { requestHash: true } })
      if (old) { if (!Buffer.from(digest).equals(old.requestHash)) throw keyReused(); return }
      await tx.$executeRaw`INSERT INTO expenses (id, request_hash, spent_on, kind, title, amount_irr, staff_id) VALUES (${id}::uuid, ${digest}, ${b.spentOn}::date, ${b.kind}, ${b.title}, ${BigInt(b.amountIrr)}, ${me.id}::uuid)`
      await this.audit.staff(tx, me, info, { action: 'expense.create', entityType: 'expense', entityId: id, after: { spentOn: b.spentOn, kind: b.kind, title: b.title, amountIrr: b.amountIrr } })
    })
    return this.one(id)
  }

  async correct(me: StaffActor, id: string, b: ExpenseUpdateDto, info: RequestInfo): Promise<ExpenseDto> {
    await this.db.change(async (tx) => {
      const old = await this.open(tx, id, b.version), data = { spentOn: toDate(b.spentOn), kind: b.kind, title: b.title, amountIrr: BigInt(b.amountIrr) }
      await tx.expense.update({ where: { id }, data: { ...data, version: { increment: 1 } }, select: { id: true } })
      await this.audit.staff(tx, me, info, { action: 'expense.update', entityType: 'expense', entityId: id, before: figures(old), after: figures(data) })
    })
    return this.one(id)
  }

  async void(me: StaffActor, id: string, b: ExpenseVoidDto, info: RequestInfo): Promise<ExpenseDto> {
    await this.db.change(async (tx) => {
      const old = await this.open(tx, id, b.version)
      await tx.expense.update({ where: { id }, data: { voidedAt: new Date(), voidedBy: me.id, voidReason: b.reason, version: { increment: 1 } }, select: { id: true } })
      await this.audit.staff(tx, me, info, { action: 'expense.void', entityType: 'expense', entityId: id, before: figures(old), reason: b.reason })
    })
    return this.one(id)
  }

  private async open(tx: Parameters<typeof onlyOnce>[0], id: string, version: number): Promise<Expense> {
    await tx.$queryRaw`SELECT 1 FROM expenses WHERE id = ${id}::uuid FOR UPDATE`
    const e = await tx.expense.findUnique({ where: { id } })
    if (!e) throw notFound()
    if (e.voidedAt) throw taken()
    if (e.version !== version) throw stale()
    return e
  }
  private async one(id: string): Promise<ExpenseDto> { return view(await this.db.expense.findUniqueOrThrow({ where: { id }, include: WITH })) }
}
