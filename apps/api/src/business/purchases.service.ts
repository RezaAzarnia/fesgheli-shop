import { Injectable } from '@nestjs/common'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import { invalid, notFound, orDuplicate, stale } from '../catalog/base-lists.js'
import { AppError } from '../common/problem.js'
import { sha256 } from '../common/tokens.js'
import { Prisma, type Supplier } from '../generated/prisma/client.js'
import { PrismaService } from '../infra/prisma.service.js'
import { operation, refusal } from '../inventory/inventory.service.js'
import { derivedId, lockStock, moveStock } from '../inventory/ledger.js'
import { seesCosts, text } from '../products/variant-view.js'
import { lockVariants, nameForHistory } from '../products/variants.service.js'
import { asked } from '../search/search-text.js'
import { fromDate } from './days.js'
import type { GoodsItemDto, GoodsQueryDto, PurchaseCardDto, PurchaseDto, PurchaseInputDto, PurchasePageDto, PurchasesQueryDto, SupplierDto, SupplierInputDto, SupplierUpdateDto } from './purchases.dto.js'

type Tx = Prisma.TransactionClient
const MAX_COST = 100_000_000_000n
export const keyReused = () => new AppError(409, 'KEY_REUSED', 'This Idempotency-Key belongs to another request')
export const taken = () => new AppError(409, 'INVALID_STATE', 'This was taken back before')
const supplierView = (s: Supplier): SupplierDto => ({ id: s.id, name: s.name, phone: s.phone, note: s.note, isActive: s.isActive, version: s.version })
/** Prices are kept in whole tomans. */
const tomans = (n: bigint) => ((n + 5n) / 10n) * 10n

/** What one piece of each line really cost: the extra costs are spread by value, or by pieces if everything was free. */
export function landed(lines: { qty: number; unit: bigint }[], extra: bigint): bigint[] {
  const goods = lines.reduce((n, l) => n + l.unit * BigInt(l.qty), 0n), pieces = lines.reduce((n, l) => n + BigInt(l.qty), 0n)
  return lines.map((l) => l.unit + tomans(goods > 0n ? (extra * l.unit) / goods : extra / pieces))
}
/** ADR 0018, 2. Nothing in stock or nothing known: the new price counts alone. */
export const averaged = (onHand: number, old: bigint | null, qty: number, unit: bigint) => (old === null || onHand <= 0 ? unit : tomans((BigInt(onHand) * old + BigInt(qty) * unit) / BigInt(onHand + qty)))
/** The same turned round. "before" is the price before the purchase; it returns when nothing is left that could be averaged. */
export function withoutPurchase(onHand: number, now: bigint | null, qty: number, unit: bigint, before: bigint | null): bigint | null {
  const rest = onHand - qty
  if (rest <= 0 || (before === null && now === unit)) return before
  if (now === null) return null
  const sum = BigInt(onHand) * now - BigInt(qty) * unit
  return sum < 0n ? before : tomans(sum / BigInt(rest))
}

@Injectable()
export class PurchasesService {
  constructor(private readonly db: PrismaService, private readonly audit: AuditService) {}

  async suppliers(): Promise<SupplierDto[]> { return (await this.db.supplier.findMany({ orderBy: [{ isActive: 'desc' }, { name: 'asc' }] })).map(supplierView) }

  saveSupplier(me: StaffActor, id: string | null, b: SupplierInputDto | SupplierUpdateDto, info: RequestInfo): Promise<SupplierDto> {
    const data = { name: b.name, phone: b.phone ?? null, note: b.note ?? null, isActive: b.isActive }
    return this.db.change(async (tx) => {
      const before = id ? await tx.supplier.findUnique({ where: { id } }) : null
      if (id && !before) throw notFound()
      if (id) { const { count } = await tx.supplier.updateMany({ where: { id, version: (b as SupplierUpdateDto).version }, data: { ...data, version: { increment: 1 } } }); if (!count) throw stale() }
      const row = id ? await tx.supplier.findUniqueOrThrow({ where: { id } }) : await tx.supplier.create({ data })
      await this.audit.staff(tx, me, info, { action: id ? 'supplier.update' : 'supplier.create', entityType: 'supplier', entityId: row.id, ...(before ? { before: { name: before.name, isActive: before.isActive } } : {}), after: { name: row.name, isActive: row.isActive } })
      return supplierView(row)
    }).catch((e: unknown) => { throw orDuplicate(e) })
  }

  /** The goods are in stock when this answers. The key is the id of the purchase and the operation in the ledger, so a repeat finds what the first one did. */
  async record(me: StaffActor, key: string | undefined, b: PurchaseInputDto, info: RequestInfo): Promise<PurchaseDto> {
    const id = operation(key), some = b.items.filter((i) => typeof i.unitIrr === 'string').length, priced = some > 0
    if (priced && some < b.items.length) throw invalid(`items.${b.items.findIndex((i) => typeof i.unitIrr !== 'string')}.unitIrr`, 'ALL_OR_NONE')
    if (!priced && b.extraIrr && b.extraIrr !== '0') throw invalid('extraIrr', 'ONLY_WITH_PRICES')
    if (priced && !me.permissions.has('costs.write')) throw new AppError(403, 'FORBIDDEN', 'Not allowed')
    const lines = b.items.map((i) => ({ variantId: i.variantId, qty: i.qty, unit: priced ? BigInt(i.unitIrr!) : null })), extra = BigInt(b.extraIrr ?? 0)
    const each = priced ? landed(lines.map((l) => ({ qty: l.qty, unit: l.unit! })), extra) : null, high = lines.findIndex((l, i) => (each?.[i] ?? 0n) > MAX_COST)
    if (high >= 0) throw invalid(`items.${high}.unitIrr`, 'MAX')
    const digest = sha256(JSON.stringify([me.id, b.supplierId ?? null, b.invoiceNo ?? null, b.boughtOn, b.note ?? null, String(extra), lines.map((l) => [l.variantId, l.qty, l.unit === null ? null : String(l.unit)])]))
    await this.db.change(async (tx) => {
      await onlyOnce(tx, id)
      const old = await tx.purchase.findUnique({ where: { id }, select: { requestHash: true } })
      if (old) { if (!Buffer.from(digest).equals(old.requestHash)) throw keyReused(); return }
      if (await tx.inventoryMovement.count({ where: { operationId: id } })) throw keyReused()
      if (b.supplierId && !(await tx.supplier.count({ where: { id: b.supplierId, isActive: true } }))) throw invalid('supplierId', 'UNKNOWN')
      const ids = lines.map((l) => l.variantId), was = await lockGoods(tx, ids), goods = priced ? lines.reduce((n, l) => n + l.unit! * BigInt(l.qty), 0n) : null
      const [p] = await tx.$queryRaw<{ number: string }[]>`INSERT INTO purchases (id, request_hash, supplier_id, invoice_no, bought_on, note, goods_irr, extra_irr, staff_id)
        VALUES (${id}::uuid, ${digest}, ${b.supplierId ?? null}::uuid, ${b.invoiceNo ?? null}, ${b.boughtOn}::date, ${b.note ?? null}, ${goods}, ${priced ? extra : null}, ${me.id}::uuid) RETURNING number`
      const refused = await moveStock(tx, { id, reason: 'RECEIPT', note: p!.number, staffId: me.id }, lines.map((l) => ({ variantId: l.variantId, delta: l.qty })))
      if (refused.length) throw refusal(refused)
      await tx.purchaseItem.createMany({ data: lines.map((l, position) => ({ purchaseId: id, variantId: l.variantId, position, qty: l.qty, unitIrr: l.unit, landedIrr: each?.[position] ?? null, costBeforeIrr: priced ? was.get(l.variantId)!.cost : null })) })
      if (each) await setCosts(tx, me, lines.map((l, i) => { const w = was.get(l.variantId)!; return [l.variantId, averaged(w.onHand, w.cost, l.qty, each[i]!)] }))
      await this.audit.staff(tx, me, info, { action: 'purchase.create', entityType: 'purchase', entityId: id, after: { number: p!.number, supplierId: b.supplierId ?? null, boughtOn: b.boughtOn, withPrices: priced, items: lines.map((l) => ({ variantId: l.variantId, qty: l.qty })) } }) // no figures: more people read the audit trail
    }, 8_000)
    return this.one(me, id)
  }

  /** As if it had not happened, while the goods are still there. */
  async void(me: StaffActor, id: string, reason: string, info: RequestInfo): Promise<PurchaseDto> {
    await this.db.change(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM purchases WHERE id = ${id}::uuid FOR UPDATE`
      const p = await tx.purchase.findUnique({ where: { id }, include: { items: true } })
      if (!p) throw notFound()
      if (p.voidedAt) throw taken()
      const priced = p.goodsIrr !== null
      if (priced && !me.permissions.has('costs.write')) throw new AppError(403, 'FORBIDDEN', 'Not allowed')
      const was = await lockGoods(tx, p.items.map((i) => i.variantId))
      const refused = await moveStock(tx, { id: derivedId('void', id), reason: 'ADJUSTMENT', note: `لغو خرید ${p.number}`, staffId: me.id }, p.items.map((i) => ({ variantId: i.variantId, delta: -i.qty })))
      if (refused.length) throw refusal(refused)
      if (priced) await setCosts(tx, me, p.items.map((i) => { const w = was.get(i.variantId)!; return [i.variantId, withoutPurchase(w.onHand, w.cost, i.qty, i.landedIrr!, i.costBeforeIrr)] }))
      await tx.purchase.update({ where: { id }, data: { voidedAt: new Date(), voidedBy: me.id, voidReason: reason }, select: { id: true } })
      await this.audit.staff(tx, me, info, { action: 'purchase.void', entityType: 'purchase', entityId: id, before: { number: p.number }, reason })
    }, 8_000)
    return this.one(me, id)
  }

  async list(me: StaffActor, q: PurchasesQueryDto): Promise<PurchasePageDto> {
    const where = q.supplierId ? { supplierId: q.supplierId } : {}, take = q.pageSize ?? 25
    const [total, rows] = await Promise.all([this.db.purchase.count({ where }), this.db.purchase.findMany({ where, orderBy: [{ createdAt: 'desc' }, { number: 'desc' }], take, skip: ((q.page ?? 1) - 1) * take, include: { supplier: true, items: { select: { qty: true } } } })])
    return { total, items: rows.map((r) => this.card(me, r)) }
  }

  async one(me: StaffActor, id: string): Promise<PurchaseDto> {
    const p = await this.db.purchase.findUnique({ where: { id }, include: { supplier: true, staff: { select: { fullName: true } }, voider: { select: { fullName: true } }, items: { orderBy: { position: 'asc' }, include: { variant: { select: { sku: true, productId: true, product: { select: { name: true } }, color: { select: { name: true } }, size: { select: { label: true } } } } } } } })
    if (!p) throw notFound()
    const costs = seesCosts(me)
    return {
      ...this.card(me, p), note: p.note, staffName: p.staff.fullName, createdAt: p.createdAt, voidedAt: p.voidedAt, voidedBy: p.voider?.fullName ?? null, voidReason: p.voidReason, ...(costs ? { extraIrr: text(p.extraIrr) } : {}),
      items: p.items.map(({ variant: v, ...i }) => ({ variantId: i.variantId, productId: v.productId, productName: v.product.name, colorName: v.color.name, sizeLabel: v.size.label, sku: v.sku, qty: i.qty, ...(costs ? { unitIrr: text(i.unitIrr), landedIrr: text(i.landedIrr) } : {}) })),
    }
  }

  private card(me: StaffActor, p: { id: string; number: string; boughtOn: Date; supplier: { name: string } | null; invoiceNo: string | null; items: { qty: number }[]; voidedAt: Date | null; goodsIrr: bigint | null; extraIrr: bigint | null }): PurchaseCardDto {
    return { id: p.id, number: p.number, boughtOn: fromDate(p.boughtOn), supplierName: p.supplier?.name ?? null, invoiceNo: p.invoiceNo, count: p.items.reduce((n, i) => n + i.qty, 0), voided: p.voidedAt !== null, priced: p.goodsIrr !== null, ...(seesCosts(me) ? { totalIrr: text(p.goodsIrr === null ? null : p.goodsIrr + p.extraIrr!) } : {}) }
  }

  /** For choosing goods in a form: a few that fit, those for sale first. */
  goods(me: StaffActor, q: GoodsQueryDto): Promise<GoodsItemDto[]> {
    const where = Prisma.join([Prisma.sql`p.status <> 'ARCHIVED'`, ...asked(q.q, 'staff'), ...(q.code ? [Prisma.sql`(v.sku = ${q.code} OR v.barcode = ${q.code})`] : [])], ' AND ')
    return this.db.$queryRaw<GoodsItemDto[]>`SELECT v.id AS "variantId", p.id AS "productId", p.name AS "productName", c.name AS "colorName", z.label AS "sizeLabel", v.sku, v.barcode, v.price_irr::text AS "priceIrr", (p.status = 'PUBLISHED' AND v.is_active) AS "forSale",
        CASE WHEN ${me.permissions.has('inventory.read')} THEN s.on_hand - s.reserved END AS available
      FROM product_variants v JOIN products p ON p.id = v.product_id JOIN colors c ON c.id = v.color_id JOIN sizes z ON z.id = v.size_id JOIN stock_levels s ON s.variant_id = v.id
      WHERE ${where} ORDER BY (p.status = 'PUBLISHED' AND v.is_active) DESC, p.number DESC, c.sort_order, z.sort_order, v.id LIMIT 60`
  }
}

/** The same request a second time waits here and then sees what the first one did. */
export const onlyOnce = (tx: Tx, id: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`stock:${id}`}, 0))`

/** Buying prices are written after the stock is locked. So the variants are locked for writing before it, as Excel does; the other way round the two could block each other for good. */
async function lockGoods(tx: Tx, ids: string[]): Promise<Map<string, { onHand: number; cost: bigint | null }>> {
  await lockVariants(tx, ids)
  await lockStock(tx, ids)
  const rows = await tx.$queryRaw<{ id: string; onHand: number; cost: bigint | null }[]>`SELECT v.id, s.on_hand AS "onHand", v.cost_irr AS cost FROM product_variants v JOIN stock_levels s ON s.variant_id = v.id WHERE v.id = ANY(${ids}::uuid[])`
  const by = new Map(rows.map((r) => [r.id, r])), unknown = ids.findIndex((i) => !by.has(i))
  if (unknown >= 0) throw invalid(`items.${unknown}.variantId`, 'UNKNOWN')
  return by
}
async function setCosts(tx: Tx, me: StaffActor, costs: [string, bigint | null][]): Promise<void> {
  await nameForHistory(tx, me, 'PURCHASE')
  await tx.$executeRaw`UPDATE product_variants v SET cost_irr = n.cost, version = v.version + 1 FROM unnest(${costs.map((c) => c[0])}::uuid[], ${costs.map((c) => c[1])}::bigint[]) n(id, cost) WHERE v.id = n.id AND v.cost_irr IS DISTINCT FROM n.cost`
}
