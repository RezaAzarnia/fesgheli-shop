import { Injectable } from '@nestjs/common'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import { invalid, notFound, stale } from '../catalog/base-lists.js'
import { AppError } from '../common/problem.js'
import { sha256 } from '../common/tokens.js'
import { PrismaService } from '../infra/prisma.service.js'
import { operation, refusal } from '../inventory/inventory.service.js'
import { derivedId, lockStock, moveStock } from '../inventory/ledger.js'
import { splitDiscount } from '../orders/discount.js'
import { invalidState, lockOrder, step } from '../orders/payments.service.js'
import type { InStoreMethod, InStoreQueryDto, InStoreSaleDto, InStoreSaleInputDto, InStoreSalePageDto, InStoreVoidDto } from './in-store.dto.js'
import { keyReused, onlyOnce } from './purchases.service.js'

/**
 * In-store sales are stored directly as orders (channel = 'IN_STORE'), sharing stock with online orders (ADR 0018, 4).
 * Goods held (reserved) for online orders cannot be sold over the counter.
 */
@Injectable()
export class InStoreSalesService {
  constructor(private readonly db: PrismaService, private readonly audit: AuditService) {}

  async list(q: InStoreQueryDto): Promise<InStoreSalePageDto> {
    const where = { channel: 'IN_STORE', ...(q.method ? { inStoreMethod: q.method } : {}) }
    const take = q.pageSize ?? 25
    const [total, rows] = await Promise.all([
      this.db.order.count({ where }),
      this.db.order.findMany({
        where,
        orderBy: [{ placedAt: 'desc' }, { number: 'desc' }],
        take,
        skip: ((q.page ?? 1) - 1) * take,
        include: { items: { select: { qty: true } }, recorder: { select: { fullName: true } } },
      }),
    ])
    return {
      total,
      items: rows.map((r) => ({
        id: r.id,
        number: r.number,
        status: r.status,
        method: r.inStoreMethod as InStoreMethod,
        count: r.items.reduce((n, i) => n + i.qty, 0),
        itemsGrossIrr: String(r.itemsGrossIrr),
        discountIrr: String(r.productDiscountIrr + r.orderDiscountIrr),
        totalIrr: String(r.totalIrr),
        placedAt: r.placedAt,
        recordedByName: r.recorder?.fullName ?? '',
        version: r.version,
      })),
    }
  }

  async record(me: StaffActor, key: string | undefined, b: InStoreSaleInputDto, info: RequestInfo): Promise<InStoreSaleDto> {
    const id = operation(key)
    const orderDiscount = BigInt(b.discountIrr ?? '0')
    const digest = sha256(JSON.stringify([me.id, b.method, String(orderDiscount), b.note ?? null, b.items.map((i) => [i.variantId, i.qty, i.unitPriceIrr ?? null])]))
    const savedId = await this.db.change(async (tx) => {
      await onlyOnce(tx, id)
      const old = await tx.order.findFirst({ where: { recordedBy: me.id, idempotencyKey: id, channel: 'IN_STORE' }, select: { id: true, requestHash: true } })
      if (old) {
        if (!Buffer.from(digest).equals(old.requestHash)) throw keyReused()
        return old.id
      }
      if (await tx.inventoryMovement.count({ where: { operationId: id } })) throw keyReused()
      const ids = b.items.map((i) => i.variantId)
      await lockStock(tx, ids)
      const variants = await tx.productVariant.findMany({
        where: { id: { in: ids } },
        include: { product: { select: { id: true, name: true } }, color: { select: { id: true, name: true } }, size: { select: { label: true } } },
      })
      const byId = new Map(variants.map((v) => [v.id, v]))
      const missing = ids.findIndex((x) => !byId.has(x))
      if (missing >= 0) throw invalid(`items.${missing}.variantId`, 'UNKNOWN')

      const lines = b.items.map((i) => {
        const v = byId.get(i.variantId)!
        const unitGross = v.compareAtIrr && v.compareAtIrr > v.priceIrr ? v.compareAtIrr : v.priceIrr
        const unitPrice = i.unitPriceIrr ? BigInt(i.unitPriceIrr) : v.priceIrr
        const effectiveGross = unitPrice > unitGross ? unitPrice : unitGross
        return { v, qty: i.qty, unitGross: effectiveGross, unitPrice, lineTotal: unitPrice * BigInt(i.qty) }
      })
      const itemsGross = lines.reduce((n, l) => n + l.unitGross * BigInt(l.qty), 0n)
      const itemsNet = lines.reduce((n, l) => n + l.lineTotal, 0n)
      const productDiscount = itemsGross - itemsNet
      if (orderDiscount >= itemsNet) throw invalid('discountIrr', 'TOO_HIGH')
      const total = itemsNet - orderDiscount
      const shares = splitDiscount(lines.map((l) => l.lineTotal), orderDiscount)
      const now = new Date()

      const [o] = await tx.$queryRaw<{ number: string }[]>`
        INSERT INTO orders (id, channel, status, idempotency_key, request_hash, items_gross_irr, product_discount_irr, order_discount_irr, shipping_irr, total_irr, in_store_method, recorded_by, placed_at, expires_at, received_irr, paid_at, shipped_at, delivered_at)
        VALUES (${id}::uuid, 'IN_STORE', 'DELIVERED', ${id}::uuid, ${digest}, ${itemsGross}, ${productDiscount}, ${orderDiscount}, 0, ${total}, ${b.method}, ${me.id}::uuid, ${now}, ${now}, ${total}, ${now}, ${now}, ${now})
        RETURNING number`
      await tx.orderItem.createMany({
        data: lines.map((l, position) => ({
          orderId: id,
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
          orderDiscountShareIrr: shares[position]!,
          lineTotalIrr: l.lineTotal,
          unitCostIrr: l.v.costIrr,
        })),
      })
      const refused = await moveStock(
        tx,
        { id, reason: 'SALE', note: o!.number, staffId: me.id },
        lines.map((l) => ({ variantId: l.v.id, delta: -l.qty })),
      )
      if (refused.length) throw refusal(refused)
      await tx.$executeRaw`INSERT INTO order_status_history (order_id, to_status, actor, staff_id, note) VALUES (${id}::uuid, 'DELIVERED', 'STAFF', ${me.id}::uuid, ${b.note ?? null})`
      await this.audit.staff(tx, me, info, {
        action: 'in_store.sale',
        entityType: 'order',
        entityId: id,
        after: { number: o!.number, method: b.method, count: lines.reduce((n, l) => n + l.qty, 0), totalIrr: String(total) },
      })
      return id
    }, 8_000)
    return this.one(savedId)
  }

  /** Controlled cancellation/void of an in-store sale with a reason; returns remaining unreturned goods to stock. */
  async void(me: StaffActor, id: string, b: InStoreVoidDto, info: RequestInfo): Promise<InStoreSaleDto> {
    await this.db.change(async (tx) => {
      const exists = await tx.order.findUnique({ where: { id }, select: { id: true, channel: true } })
      if (!exists) throw notFound()
      if (exists.channel !== 'IN_STORE') throw new AppError(409, 'INVALID_STATE', 'Only in-store sales can be voided here')
      const o = await lockOrder(tx, id)
      if (o.version !== b.version) throw stale()
      if (o.status !== 'DELIVERED') throw invalidState()
      const items = await tx.orderItem.findMany({ where: { orderId: id }, select: { variantId: true, qty: true, returnedQty: true } })
      const toReturn = items.map((i) => ({ variantId: i.variantId, delta: i.qty - i.returnedQty })).filter((i) => i.delta > 0)
      if (toReturn.length) {
        const refused = await moveStock(tx, { id: derivedId('void-sale', id), reason: 'RETURN', note: `لغو فروش حضوری ${o.number}`, staffId: me.id }, toReturn)
        if (refused.length) throw refusal(refused)
      }
      await step(tx, o, 'CANCELLED', { kind: 'STAFF', staffId: me.id, note: b.reason }, { refundDueIrr: o.receivedIrr })
      await this.audit.staff(tx, me, info, {
        action: 'in_store.void',
        entityType: 'order',
        entityId: id,
        before: { status: o.status, number: o.number },
        after: { status: 'CANCELLED', refundDueIrr: String(o.receivedIrr) },
        reason: b.reason,
      })
    }, 8_000)
    return this.one(id)
  }

  private async one(id: string): Promise<InStoreSaleDto> {
    const r = await this.db.order.findUniqueOrThrow({ where: { id }, include: { items: { select: { qty: true } }, recorder: { select: { fullName: true } } } })
    return {
      id: r.id,
      number: r.number,
      status: r.status,
      method: r.inStoreMethod as InStoreMethod,
      count: r.items.reduce((n, i) => n + i.qty, 0),
      itemsGrossIrr: String(r.itemsGrossIrr),
      discountIrr: String(r.productDiscountIrr + r.orderDiscountIrr),
      totalIrr: String(r.totalIrr),
      placedAt: r.placedAt,
      recordedByName: r.recorder?.fullName ?? '',
      version: r.version,
    }
  }
}
