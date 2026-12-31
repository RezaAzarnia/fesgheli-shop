import { createHash } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import { AppError } from '../common/problem.js'
import { Prisma } from '../generated/prisma/client.js'
import { PrismaService } from '../infra/prisma.service.js'
import type { AdjustedDto, AdjustmentDto, CountDto, CountedDto, MovementDto, MovementPageDto, MovementQueryDto, StockDto, StockPageDto, StockQueryDto, ThresholdsDto } from './inventory.dto.js'
import { asked } from '../search/search-text.js'
import { type CountResult, countStock, moveStock, type Refused, STATE } from './ledger.js'

const invalid = (field: string, code: string) => new AppError(422, 'VALIDATION_FAILED', 'Some fields are not valid', [{ field, code }])
const TITLES = { UNKNOWN: 'Some fields are not valid', STOCK_MOVED: 'The stock has changed meanwhile', ALREADY_COUNTED: 'These goods were counted before', NOT_ENOUGH_STOCK: 'There are not enough goods', TOO_MANY: 'Some fields are not valid' } as const
export function refusal(list: Refused[]): AppError {
  const code = list[0]!.code, form = code === 'UNKNOWN' || code === 'TOO_MANY'
  return new AppError(form ? 422 : 409, form ? 'VALIDATION_FAILED' : code, TITLES[code], list.slice(0, 50).map((r) => ({ field: `items.${r.index}`, code: r.code })))
}
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
export const operation = (key: string | undefined) => { if (!key || !UUID.test(key)) throw invalid('Idempotency-Key', key ? 'UUID' : 'MISSING'); return key.toLowerCase() }
const FROM = Prisma.sql`FROM stock_levels s JOIN product_variants v ON v.id = s.variant_id JOIN products p ON p.id = v.product_id JOIN colors c ON c.id = v.color_id JOIN sizes z ON z.id = v.size_id`
const STOCK = Prisma.sql`SELECT s.variant_id AS "variantId", p.id AS "productId", p.name AS "productName", p.status AS "productStatus", c.name AS "colorName", z.label AS "sizeLabel", v.sku, v.barcode, v.is_active AS "isActive",
  s.on_hand AS "onHand", s.reserved, s.on_hand - s.reserved AS available, s.low_stock_threshold AS "lowStockThreshold", ${STATE} AS state, (s.counted_at IS NOT NULL OR EXISTS (SELECT 1 FROM inventory_movements m WHERE m.variant_id = s.variant_id)) AS counted, s.updated_at AS "updatedAt"
  ${FROM}`
const MOVEMENT = Prisma.sql`SELECT m.id::text AS id, m.variant_id AS "variantId", v.sku, p.name AS "productName", m.delta, m.reason, m.balance_after AS "balanceAfter", m.note, u.full_name AS "staffName", m.operation_id AS "operationId", m.created_at AS "createdAt"
  FROM inventory_movements m JOIN product_variants v ON v.id = m.variant_id JOIN products p ON p.id = v.product_id LEFT JOIN staff_users u ON u.id = m.staff_id`
const offset = (q: { page?: number; pageSize?: number }) => { const size = q.pageSize ?? 25; return Prisma.sql`LIMIT ${size} OFFSET ${((q.page ?? 1) - 1) * size}` }

@Injectable()
export class InventoryService {
  constructor(private readonly db: PrismaService, private readonly audit: AuditService) {}

  /** Goods that are for sale first, then by product. */
  async list(q: StockQueryDto): Promise<StockPageDto> {
    const where = Prisma.join([Prisma.sql`true`, ...asked(q.q, 'staff'),
      ...(q.state ? [Prisma.sql`${STATE} = ${q.state}`] : []), ...(q.forSale ? [Prisma.sql`p.status = 'PUBLISHED' AND v.is_active`] : []), ...(q.productId ? [Prisma.sql`v.product_id = ${q.productId}::uuid`] : []), ...(q.code ? [Prisma.sql`(v.sku = ${q.code} OR v.barcode = ${q.code})`] : []),
      ...(q.categoryId ? [Prisma.sql`EXISTS (SELECT 1 FROM product_categories pc JOIN categories k ON k.id = pc.category_id WHERE pc.product_id = p.id AND ${q.categoryId}::uuid IN (k.id, k.parent_id))`] : []),
    ], ' AND ')
    const [[n], items] = await Promise.all([
      this.db.$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total ${FROM} WHERE ${where}`,
      this.db.$queryRaw<StockDto[]>`${STOCK} WHERE ${where} ORDER BY (p.status = 'PUBLISHED' AND v.is_active) DESC, p.number DESC, c.sort_order, z.sort_order, s.variant_id ${offset(q)}`,
    ])
    return { items, total: n!.total }
  }

  async movements(q: MovementQueryDto): Promise<MovementPageDto> {
    const where = Prisma.join([Prisma.sql`true`, ...(q.variantId ? [Prisma.sql`m.variant_id = ${q.variantId}::uuid`] : []), ...(q.reason ? [Prisma.sql`m.reason = ${q.reason}`] : [])], ' AND ')
    const [[n], items] = await Promise.all([this.db.$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total FROM inventory_movements m WHERE ${where}`, this.db.$queryRaw<MovementDto[]>`${MOVEMENT} WHERE ${where} ORDER BY m.id DESC ${offset(q)}`])
    return { items, total: n!.total }
  }

  /** The key names the operation. The ledger itself remembers what it did, so a repeat needs no other memory. */
  async adjust(me: StaffActor, key: string | undefined, b: AdjustmentDto, info: RequestInfo): Promise<AdjustedDto> {
    const id = operation(key), note = b.note ?? null
    if ((b.reason === 'ADJUSTMENT' || b.reason === 'DAMAGE') && !b.note) throw invalid('note', 'MISSING')
    for (const [i, x] of b.items.entries()) if ((b.reason === 'DAMAGE') === x.delta > 0 && b.reason !== 'ADJUSTMENT') throw invalid(`items.${i}.delta`, 'WRONG_DIRECTION')
    const repeated = await this.db.change(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`stock:${id}`}, 0))` // the same request a second time waits here
      const old = await tx.$queryRaw<{ variantId: string; delta: number; reason: string; note: string | null; staffId: string | null }[]>`SELECT variant_id AS "variantId", delta, reason, note, staff_id AS "staffId" FROM inventory_movements WHERE operation_id = ${id}::uuid`
      if (old.length) {
        const was = new Map(old.map((r) => [r.variantId, r]))
        if (old.length !== b.items.length || !b.items.every((i) => { const r = was.get(i.variantId); return r && r.delta === i.delta && r.reason === b.reason && r.note === note && r.staffId === me.id })) throw new AppError(409, 'KEY_REUSED', 'This Idempotency-Key belongs to another request')
        return true
      }
      if (await tx.auditLog.findFirst({ where: { staffId: me.id, action: 'inventory.count', entityId: id }, select: { id: true } })) throw new AppError(409, 'KEY_REUSED', 'This Idempotency-Key belongs to another request') // a count without a difference is not in the ledger
      const refused = await moveStock(tx, { id, reason: b.reason, note, staffId: me.id }, b.items)
      if (refused.length) throw refusal(refused)
      await this.audit.staff(tx, me, info, { action: 'inventory.adjust', entityType: 'inventory', entityId: id, after: { reason: b.reason, note, items: b.items.map(({ variantId, delta }) => ({ variantId, delta })) } })
      return false
    })
    return { repeated, movements: await this.db.$queryRaw<MovementDto[]>`${MOVEMENT} WHERE m.operation_id = ${id}::uuid ORDER BY m.id` }
  }

  /** Its record in the audit trail is the memory: a count without any difference leaves nothing in the ledger. */
  async count(me: StaffActor, key: string | undefined, b: CountDto, info: RequestInfo): Promise<CountedDto> {
    const id = operation(key), note = b.note ?? null, asked = { note, items: b.items.map(({ variantId, counted, expectedOnHand }) => ({ variantId, counted, expectedOnHand })) }
    const { repeated, results } = await this.db.change(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`stock:${id}`}, 0))`
      const old = await tx.auditLog.findFirst({ where: { staffId: me.id, action: 'inventory.count', entityId: id }, select: { after: true } }), was = old?.after as { digest: string; results: CountResult[] } | undefined
      const digest = createHash('sha256').update(JSON.stringify(asked)).digest('hex')
      if (was ? was.digest !== digest : await tx.inventoryMovement.count({ where: { operationId: id } })) throw new AppError(409, 'KEY_REUSED', 'This Idempotency-Key belongs to another request')
      if (was) return { repeated: true, results: was.results }
      const done = await countStock(tx, { id, note, staffId: me.id }, b.items)
      await this.audit.staff(tx, me, info, { action: 'inventory.count', entityType: 'inventory', entityId: id, after: { digest, results: done, ...asked } })
      return { repeated: false, results: done }
    })
    const now = new Map((await this.db.stockLevel.findMany({ where: { variantId: { in: b.items.map((i) => i.variantId) } }, select: { variantId: true, onHand: true } })).map((s) => [s.variantId, s.onHand]))
    return { repeated, items: b.items.map((i, n) => ({ variantId: i.variantId, result: results[n]!, onHand: now.get(i.variantId) ?? null })) }
  }

  async setThresholds(me: StaffActor, { items }: ThresholdsDto, info: RequestInfo): Promise<StockPageDto> {
    const ids = items.map((i) => i.variantId)
    await this.db.change(async (tx) => {
      const before = await tx.$queryRaw<{ id: string; threshold: number }[]>`SELECT variant_id AS id, low_stock_threshold AS threshold FROM stock_levels WHERE variant_id = ANY(${ids}::uuid[]) ORDER BY variant_id FOR UPDATE`
      const was = new Map(before.map((r) => [r.id, r.threshold])), unknown = items.findIndex((i) => !was.has(i.variantId))
      if (unknown >= 0) throw invalid(`items.${unknown}`, 'UNKNOWN')
      await tx.$executeRaw`UPDATE stock_levels s SET low_stock_threshold = n.t FROM unnest(${ids}::uuid[], ${items.map((i) => i.lowStockThreshold)}::int[]) n(id, t) WHERE s.variant_id = n.id`
      await this.audit.staff(tx, me, info, { action: 'inventory.thresholds', entityType: 'inventory', entityId: ids.length === 1 ? ids[0]! : 'many', before: { items: items.map((i) => ({ variantId: i.variantId, lowStockThreshold: was.get(i.variantId)! })) }, after: { items: items.map(({ variantId, lowStockThreshold }) => ({ variantId, lowStockThreshold })) } })
    })
    const rows = await this.db.$queryRaw<StockDto[]>`${STOCK} WHERE s.variant_id = ANY(${ids}::uuid[]) ORDER BY s.variant_id`
    return { items: rows, total: rows.length }
  }
}
