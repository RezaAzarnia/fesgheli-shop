import { Injectable } from '@nestjs/common'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import { invalid, notFound } from '../catalog/base-lists.js'
import { AppError } from '../common/problem.js'
import { sha256 } from '../common/tokens.js'
import { PrismaService } from '../infra/prisma.service.js'
import { operation, refusal } from '../inventory/inventory.service.js'
import { derivedId, moveStock } from '../inventory/ledger.js'
import { returnLineRefund } from '../orders/discount.js'
import { invalidState, lockOrder } from '../orders/payments.service.js'
import { keyReused, onlyOnce } from './purchases.service.js'
import type { RefundDto, RefundInputDto, RefundMethod, ReturnDecisionDto, ReturnDto, ReturnInputDto, ReturnPageDto, ReturnsQueryDto, ReturnStatus } from './returns.dto.js'

const RETURN_WITH = {
  order: { select: { number: true } },
  requester: { select: { fullName: true } },
  decider: { select: { fullName: true } },
  items: { include: { variant: { select: { product: { select: { name: true } }, color: { select: { name: true } }, size: { select: { label: true } } } } } },
} as const

@Injectable()
export class ReturnsService {
  constructor(private readonly db: PrismaService, private readonly audit: AuditService) {}

  async list(q: ReturnsQueryDto): Promise<ReturnPageDto> {
    const where = q.status ? { status: q.status } : {}, take = q.pageSize ?? 25
    const [total, rows] = await Promise.all([
      this.db.return.count({ where }),
      this.db.return.findMany({ where, include: RETURN_WITH, orderBy: [{ createdAt: 'desc' }], take, skip: ((q.page ?? 1) - 1) * take }),
    ])
    return { total, items: rows.map((r) => this.view(r)) }
  }

  async request(me: StaffActor, key: string | undefined, b: ReturnInputDto, info: RequestInfo): Promise<ReturnDto> {
    const id = operation(key)
    const digest = sha256(JSON.stringify([me.id, b.orderId, b.reason, b.note ?? null, b.items.map((i) => [i.variantId, i.qty, i.sellable])]))
    await this.db.change(async (tx) => {
      await onlyOnce(tx, id)
      const old = await tx.return.findUnique({ where: { id }, select: { requestHash: true } })
      if (old) {
        if (!Buffer.from(digest).equals(old.requestHash)) throw keyReused()
        return
      }
      const orderExists = await tx.order.count({ where: { id: b.orderId } })
      if (!orderExists) throw notFound()
      const o = await lockOrder(tx, b.orderId)
      if (!['SHIPPED', 'DELIVERED'].includes(o.status)) throw invalidState()
      const orderItems = await tx.orderItem.findMany({ where: { orderId: o.id } })
      const byVar = new Map(orderItems.map((i) => [i.variantId, i]))
      const planned = b.items.map((line, idx) => {
        const oi = byVar.get(line.variantId)
        if (!oi) throw invalid(`items.${idx}.variantId`, 'UNKNOWN')
        if (oi.returnedQty + line.qty > oi.qty) throw invalid(`items.${idx}.qty`, 'EXCEEDS_ORDER_QTY')
        const refundIrr = returnLineRefund(oi.lineTotalIrr, oi.orderDiscountShareIrr, oi.qty, oi.returnedQty, line.qty)
        return { line, refundIrr }
      })
      const totalRefund = planned.reduce((n, p) => n + p.refundIrr, 0n)
      const [ret] = await tx.$queryRaw<{ number: string }[]>`
        INSERT INTO returns (id, request_hash, order_id, status, reason, note, refund_irr, requested_by)
        VALUES (${id}::uuid, ${digest}, ${o.id}::uuid, 'PENDING', ${b.reason}, ${b.note ?? null}, ${totalRefund}, ${me.id}::uuid)
        RETURNING number`
      await tx.returnItem.createMany({
        data: planned.map((p) => ({ returnId: id, variantId: p.line.variantId, qty: p.line.qty, sellable: p.line.sellable, refundIrr: p.refundIrr })),
      })
      await this.audit.staff(tx, me, info, {
        action: 'return.request',
        entityType: 'return',
        entityId: id,
        after: { number: ret!.number, orderNumber: o.number, refundIrr: String(totalRefund), reason: b.reason },
      })
    }, 8_000)
    return this.one(id)
  }

  /** Approve (updates returned_qty, puts sellable goods back in stock, adds refund_due_irr) or Reject. */
  async decide(me: StaffActor, id: string, b: ReturnDecisionDto, info: RequestInfo): Promise<ReturnDto> {
    await this.db.change(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM returns WHERE id = ${id}::uuid FOR UPDATE`
      const r = await tx.return.findUnique({ where: { id }, include: { items: true } })
      if (!r) throw notFound()
      if (r.status !== 'PENDING') throw new AppError(409, 'INVALID_STATE', 'This return has already been decided')
      if (b.decision === 'APPROVED') {
        const o = await lockOrder(tx, r.orderId)
        const orderItems = await tx.orderItem.findMany({ where: { orderId: o.id } })
        const byVar = new Map(orderItems.map((i) => [i.variantId, i]))
        let refundAdd = 0n
        for (const item of r.items) {
          const oi = byVar.get(item.variantId)!
          if (oi.returnedQty + item.qty > oi.qty) throw new AppError(409, 'INVALID_STATE', 'Returned quantity exceeds ordered quantity')
          await tx.orderItem.update({
            where: { orderId_variantId: { orderId: o.id, variantId: item.variantId } },
            data: { returnedQty: { increment: item.qty } },
          })
          refundAdd += item.refundIrr
        }
        const sellable = r.items.filter((i) => i.sellable).map((i) => ({ variantId: i.variantId, delta: i.qty }))
        if (sellable.length) {
          const refused = await moveStock(tx, { id: derivedId('return-approved', id), reason: 'RETURN', note: `مرجوعی ${r.number}`, staffId: me.id }, sellable)
          if (refused.length) throw refusal(refused)
        }
        const nextDue = o.refundDueIrr + refundAdd
        if (nextDue > o.receivedIrr) throw new AppError(409, 'INVALID_STATE', 'Refund due cannot exceed received amount')
        await tx.order.update({ where: { id: o.id }, data: { refundDueIrr: nextDue, version: { increment: 1 } }, select: { id: true } })
      }
      await tx.return.update({
        where: { id },
        data: { status: b.decision, decidedBy: me.id, decidedAt: new Date(), decisionNote: b.note ?? null },
        select: { id: true },
      })
      await this.audit.staff(tx, me, info, {
        action: b.decision === 'APPROVED' ? 'return.approve' : 'return.reject',
        entityType: 'return',
        entityId: id,
        before: { status: 'PENDING' },
        after: { status: b.decision, number: r.number, refundIrr: String(r.refundIrr) },
      })
    }, 8_000)
    return this.one(id)
  }

  /** Record money actually paid back to the customer (requires refunds.approve + fresh reauth). */
  async refund(me: StaffActor, key: string | undefined, b: RefundInputDto, info: RequestInfo): Promise<RefundDto> {
    const id = operation(key), amount = BigInt(b.amountIrr)
    const digest = sha256(JSON.stringify([me.id, b.orderId, b.returnId ?? null, String(amount), b.method, b.reference ?? null, b.note ?? null]))
    await this.db.change(async (tx) => {
      await onlyOnce(tx, id)
      const old = await tx.refund.findUnique({ where: { id }, select: { requestHash: true } })
      if (old) {
        if (!Buffer.from(digest).equals(old.requestHash)) throw keyReused()
        return
      }
      const exists = await tx.order.count({ where: { id: b.orderId } })
      if (!exists) throw notFound()
      const o = await lockOrder(tx, b.orderId)
      const owed = o.refundDueIrr - o.refundedIrr
      if (amount > owed) throw new AppError(409, 'REFUND_EXCEEDS_DUE', 'Refund amount exceeds what is owed to the customer')
      let requestedBy = me.id
      if (b.returnId) {
        const ret = await tx.return.findFirst({ where: { id: b.returnId, orderId: o.id, status: 'APPROVED' } })
        if (!ret) throw invalid('returnId', 'UNKNOWN')
        requestedBy = ret.requestedBy
      }
      await tx.$executeRaw`
        INSERT INTO refunds (id, order_id, return_id, request_hash, amount_irr, method, reference, note, requested_by, approved_by)
        VALUES (${id}::uuid, ${o.id}::uuid, ${b.returnId ?? null}::uuid, ${digest}, ${amount}, ${b.method}, ${b.reference ?? null}, ${b.note ?? null}, ${requestedBy}::uuid, ${me.id}::uuid)`
      await tx.order.update({ where: { id: o.id }, data: { refundedIrr: { increment: amount }, version: { increment: 1 } }, select: { id: true } })
      await this.audit.staff(tx, me, info, {
        action: 'refund.record',
        entityType: 'refund',
        entityId: id,
        after: { orderNumber: o.number, amountIrr: String(amount), method: b.method, requestedBy, approvedBy: me.id },
      })
    }, 8_000)
    const f = await this.db.refund.findUniqueOrThrow({ where: { id }, include: { order: { select: { number: true } }, approver: { select: { fullName: true } } } })
    return {
      id: f.id,
      orderId: f.orderId,
      orderNumber: f.order.number,
      amountIrr: String(f.amountIrr),
      method: f.method as RefundMethod,
      reference: f.reference,
      note: f.note,
      approvedByName: f.approver.fullName,
      createdAt: f.createdAt,
    }
  }

  async refunds(orderId?: string): Promise<RefundDto[]> {
    const rows = await this.db.refund.findMany({
      ...(orderId ? { where: { orderId } } : {}),
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { order: { select: { number: true } }, approver: { select: { fullName: true } } },
    })
    return rows.map((f) => ({
      id: f.id,
      orderId: f.orderId,
      orderNumber: f.order.number,
      amountIrr: String(f.amountIrr),
      method: f.method as RefundMethod,
      reference: f.reference,
      note: f.note,
      approvedByName: f.approver.fullName,
      createdAt: f.createdAt,
    }))
  }

  private async one(id: string): Promise<ReturnDto> {
    return this.view(await this.db.return.findUniqueOrThrow({ where: { id }, include: RETURN_WITH }))
  }

  private view(r: { id: string; number: string; orderId: string; status: string; reason: string; note: string | null; refundIrr: bigint; createdAt: Date; decidedAt: Date | null; decisionNote: string | null; order: { number: string }; requester: { fullName: string }; decider: { fullName: string } | null; items: { variantId: string; qty: number; sellable: boolean; refundIrr: bigint; variant: { product: { name: string }; color: { name: string }; size: { label: string } } }[] }): ReturnDto {
    return {
      id: r.id,
      number: r.number,
      orderId: r.orderId,
      orderNumber: r.order.number,
      status: r.status as ReturnStatus,
      reason: r.reason,
      note: r.note,
      refundIrr: String(r.refundIrr),
      requestedByName: r.requester.fullName,
      decidedByName: r.decider?.fullName ?? null,
      decisionNote: r.decisionNote,
      createdAt: r.createdAt,
      decidedAt: r.decidedAt,
      items: r.items.map((i) => ({
        variantId: i.variantId,
        productName: i.variant.product.name,
        colorName: i.variant.color.name,
        sizeLabel: i.variant.size.label,
        qty: i.qty,
        sellable: i.sellable,
        refundIrr: String(i.refundIrr),
      })),
    }
  }
}
