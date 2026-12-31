import { Injectable } from '@nestjs/common'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import { invalid, notFound } from '../catalog/base-lists.js'
import { AppError } from '../common/problem.js'
import { sha256 } from '../common/tokens.js'
import { PrismaService } from '../infra/prisma.service.js'
import { operation, refusal } from '../inventory/inventory.service.js'
import { derivedId, lockStock, moveStock } from '../inventory/ledger.js'
import { returnLineRefund } from '../orders/discount.js'
import { invalidState, lockOrder } from '../orders/payments.service.js'
import { keyReused, onlyOnce } from './purchases.service.js'
import type { ExchangeInputDto, ExchangeResultDto, RefundDto, RefundInputDto, RefundMethod, ReturnDecisionDto, ReturnDto, ReturnInputDto, ReturnPageDto, ReturnsQueryDto, ReturnStatus } from './returns.dto.js'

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

  /**
   * One-step exchange (ADR 0018, 10): atomically approves a PENDING return, restocks sellable returned goods,
   * creates a replacement order (channel = 'EXCHANGE'), deducts replacement stock, and records the credited
   * amount as a refund of method = 'EXCHANGE' so net sales stay exact without altering any DB trigger.
   */
  async exchange(me: StaffActor, returnId: string, key: string | undefined, b: ExchangeInputDto, info: RequestInfo): Promise<ExchangeResultDto> {
    const exchangeOrderId = operation(key)
    const digest = sha256(JSON.stringify([me.id, returnId, b.method, b.note ?? null, b.items.map((i) => [i.variantId, i.qty])]))
    const result = await this.db.change(async (tx) => {
      await onlyOnce(tx, exchangeOrderId)
      const prevOrder = await tx.order.findFirst({ where: { id: exchangeOrderId, channel: 'EXCHANGE' }, select: { id: true, number: true, requestHash: true, totalIrr: true } })
      if (prevOrder) {
        if (!Buffer.from(digest).equals(prevOrder.requestHash)) throw keyReused()
        const existingRet = await tx.return.findUniqueOrThrow({ where: { id: returnId } })
        const existingRef = await tx.refund.findFirst({ where: { returnId, method: 'EXCHANGE' }, select: { amountIrr: true } })
        const credit = existingRef?.amountIrr ?? 0n
        return {
          exchangeOrderId: prevOrder.id,
          exchangeOrderNumber: prevOrder.number,
          exchangeTotalIrr: prevOrder.totalIrr,
          creditAppliedIrr: credit,
          differenceToCollectIrr: prevOrder.totalIrr > credit ? prevOrder.totalIrr - credit : 0n,
          remainingRefundDueIrr: existingRet.refundIrr > credit ? existingRet.refundIrr - credit : 0n,
        }
      }
      await tx.$queryRaw`SELECT 1 FROM returns WHERE id = ${returnId}::uuid FOR UPDATE`
      const r = await tx.return.findUnique({ where: { id: returnId }, include: { items: true } })
      if (!r) throw notFound()
      if (r.status !== 'PENDING') throw new AppError(409, 'INVALID_STATE', 'Only a pending return can be exchanged in one step')

      const orig = await lockOrder(tx, r.orderId)
      const origItems = await tx.orderItem.findMany({ where: { orderId: orig.id } })
      const byOrig = new Map(origItems.map((i) => [i.variantId, i]))
      let returnCredit = 0n
      for (const item of r.items) {
        const oi = byOrig.get(item.variantId)
        if (!oi || oi.returnedQty + item.qty > oi.qty) throw new AppError(409, 'INVALID_STATE', 'Returned quantity exceeds ordered quantity')
        await tx.orderItem.update({
          where: { orderId_variantId: { orderId: orig.id, variantId: item.variantId } },
          data: { returnedQty: { increment: item.qty } },
        })
        returnCredit += item.refundIrr
      }
      const nextDue = orig.refundDueIrr + returnCredit
      if (nextDue > orig.receivedIrr) throw new AppError(409, 'INVALID_STATE', 'Refund due cannot exceed received amount')

      // Lock all variants involved (both returned sellable and replacement) in one deterministic order.
      const sellable = r.items.filter((i) => i.sellable).map((i) => ({ variantId: i.variantId, delta: i.qty }))
      const replacementIds = b.items.map((i) => i.variantId)
      await lockStock(tx, [...new Set([...sellable.map((s) => s.variantId), ...replacementIds])])
      if (sellable.length) {
        const refusedIn = await moveStock(tx, { id: derivedId('return-exchange-in', returnId), reason: 'RETURN', note: `تعویض ${r.number}`, staffId: me.id }, sellable)
        if (refusedIn.length) throw refusal(refusedIn)
      }

      const variants = await tx.productVariant.findMany({
        where: { id: { in: replacementIds } },
        include: { product: { select: { id: true, name: true } }, color: { select: { id: true, name: true } }, size: { select: { label: true } } },
      })
      const byVar = new Map(variants.map((v) => [v.id, v]))
      const missing = replacementIds.findIndex((id) => !byVar.has(id))
      if (missing >= 0) throw invalid(`items.${missing}.variantId`, 'UNKNOWN')

      const lines = b.items.map((i) => {
        const v = byVar.get(i.variantId)!
        const unitGross = v.compareAtIrr && v.compareAtIrr > v.priceIrr ? v.compareAtIrr : v.priceIrr
        return { v, qty: i.qty, unitGross, unitPrice: v.priceIrr, lineTotal: v.priceIrr * BigInt(i.qty) }
      })
      const itemsGross = lines.reduce((n, l) => n + l.unitGross * BigInt(l.qty), 0n)
      const total = lines.reduce((n, l) => n + l.lineTotal, 0n)
      const productDiscount = itemsGross - total
      const creditApplied = returnCredit < total ? returnCredit : total
      const now = new Date()

      const [exOrder] = await tx.$queryRaw<{ number: string }[]>`
        INSERT INTO orders (id, channel, status, idempotency_key, request_hash, items_gross_irr, product_discount_irr, order_discount_irr, shipping_irr, total_irr, in_store_method, recorded_by, exchange_for_order_id, placed_at, expires_at, received_irr, paid_at, shipped_at, delivered_at)
        VALUES (${exchangeOrderId}::uuid, 'EXCHANGE', 'DELIVERED', ${exchangeOrderId}::uuid, ${digest}, ${itemsGross}, ${productDiscount}, 0, 0, ${total}, ${b.method}, ${me.id}::uuid, ${orig.id}::uuid, ${now}, ${now}, ${total}, ${now}, ${now}, ${now})
        RETURNING number`
      await tx.orderItem.createMany({
        data: lines.map((l, position) => ({
          orderId: exchangeOrderId,
          variantId: l.v.id,
          position,
          productId: l.v.product.id,
          colorId: l.v.color.id,
          sku: l.v.sku,
          name: l.v.product.name,
          colorName: l.v.color.name,
          sizeLabel: l.v.size.label,
          qty: l.qty,
          unitGrossIrr: l.unitGross,
          unitPriceIrr: l.unitPrice,
          orderDiscountShareIrr: 0n,
          lineTotalIrr: l.lineTotal,
          unitCostIrr: l.v.costIrr,
        })),
      })
      const refusedOut = await moveStock(tx, { id: exchangeOrderId, reason: 'SALE', note: exOrder!.number, staffId: me.id }, lines.map((l) => ({ variantId: l.v.id, delta: -l.qty })))
      if (refusedOut.length) throw refusal(refusedOut)
      await tx.$executeRaw`INSERT INTO order_status_history (order_id, to_status, actor, staff_id, note) VALUES (${exchangeOrderId}::uuid, 'DELIVERED', 'STAFF', ${me.id}::uuid, ${b.note ?? `تعویض ${r.number}`})`

      await tx.order.update({
        where: { id: orig.id },
        data: { refundDueIrr: nextDue, refundedIrr: { increment: creditApplied }, version: { increment: 1 } },
        select: { id: true },
      })
      if (creditApplied > 0n) {
        const refId = derivedId('exchange-refund', returnId)
        await tx.$executeRaw`
          INSERT INTO refunds (id, order_id, return_id, request_hash, amount_irr, method, reference, note, requested_by, approved_by)
          VALUES (${refId}::uuid, ${orig.id}::uuid, ${returnId}::uuid, ${digest}, ${creditApplied}, 'EXCHANGE', ${exOrder!.number}, ${b.note ?? null}, ${r.requestedBy}::uuid, ${me.id}::uuid)`
      }
      await tx.return.update({
        where: { id: returnId },
        data: { status: 'APPROVED', decidedBy: me.id, decidedAt: now, decisionNote: b.note ?? `تعویض با ${exOrder!.number}`, exchangeOrderId },
        select: { id: true },
      })
      await this.audit.staff(tx, me, info, {
        action: 'return.exchange',
        entityType: 'return',
        entityId: returnId,
        after: { number: r.number, exchangeOrderNumber: exOrder!.number, creditAppliedIrr: String(creditApplied), exchangeTotalIrr: String(total) },
      })
      return {
        exchangeOrderId,
        exchangeOrderNumber: exOrder!.number,
        exchangeTotalIrr: total,
        creditAppliedIrr: creditApplied,
        differenceToCollectIrr: total > creditApplied ? total - creditApplied : 0n,
        remainingRefundDueIrr: returnCredit > creditApplied ? returnCredit - creditApplied : 0n,
      }
    }, 8_000)

    return {
      ret: await this.one(returnId),
      exchangeOrderId: result.exchangeOrderId,
      exchangeOrderNumber: result.exchangeOrderNumber,
      exchangeTotalIrr: String(result.exchangeTotalIrr),
      creditAppliedIrr: String(result.creditAppliedIrr),
      differenceToCollectIrr: String(result.differenceToCollectIrr),
      remainingRefundDueIrr: String(result.remainingRefundDueIrr),
    }
  }

  private async one(id: string): Promise<ReturnDto> {
    return this.view(await this.db.return.findUniqueOrThrow({ where: { id }, include: RETURN_WITH }))
  }

  private view(r: { id: string; number: string; orderId: string; status: string; reason: string; note: string | null; refundIrr: bigint; exchangeOrderId: string | null; createdAt: Date; decidedAt: Date | null; decisionNote: string | null; order: { number: string }; requester: { fullName: string }; decider: { fullName: string } | null; items: { variantId: string; qty: number; sellable: boolean; refundIrr: bigint; variant: { product: { name: string }; color: { name: string }; size: { label: string } } }[] }): ReturnDto {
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
      exchangeOrderId: r.exchangeOrderId,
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
