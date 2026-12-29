import { Injectable } from '@nestjs/common'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import { invalid, notFound, orDuplicate, stale } from '../catalog/base-lists.js'
import { AppError } from '../common/problem.js'
import { Prisma } from '../generated/prisma/client.js'
import { PrismaService } from '../infra/prisma.service.js'
import type { CostsDto, PriceChangeDto, PricesDto, VariantDto, VariantsCreateDto, VariantUpdateDto } from './products.dto.js'
import { lockNames, renewSearch } from '../search/search-text.js'
import { stayComplete } from './publishing.js'
import { lockProduct, type Tx, wrongState } from './products.service.js'
import { seesCosts, text, toVariant, variantSelect } from './variant-view.js'

const MAX_VARIANTS = 300, MAX_PRICE = 100_000_000_000n

/** The trigger that writes the price history reads these; they end with the transaction. */
export const nameForHistory = (tx: Tx, me: StaffActor | null, reason: 'MANUAL' | 'BULK' | 'IMPORT' | 'PURCHASE') => tx.$executeRaw`SELECT set_config('fesgheli.staff_id', ${me?.id ?? ''}, true), set_config('fesgheli.reason', ${reason}, true)`

@Injectable()
export class VariantsService {
  constructor(private readonly db: PrismaService, private readonly audit: AuditService) {}

  /** Makes every missing pair of the colours and sizes; answers with the new ones only. */
  create(me: StaffActor, productId: string, b: VariantsCreateDto, info: RequestInfo): Promise<VariantDto[]> {
    const price = prices(b, 'priceIrr')
    return this.write(async (tx) => {
      await lockNames(tx, b)
      const p = await lockProduct(tx, productId)
      if (p.status === 'ARCHIVED') throw wrongState('Bring the product back first')
      const systemId = p.sizeSystemId
      if (!systemId) throw invalid('sizeIds', 'NO_SIZE_SYSTEM')
      const [colors, sizes, existing] = [await tx.color.findMany({ where: { id: { in: b.colorIds } }, orderBy: { sortOrder: 'asc' } }), await tx.size.findMany({ where: { id: { in: b.sizeIds }, systemId }, orderBy: { sortOrder: 'asc' } }), await tx.productVariant.findMany({ where: { productId }, select: { colorId: true, sizeId: true } })]
      if (colors.length !== b.colorIds.length) throw invalid('colorIds', 'UNKNOWN')
      if (sizes.length !== b.sizeIds.length) throw invalid('sizeIds', 'UNKNOWN')
      const has = new Set(existing.map((v) => v.colorId + v.sizeId)), missing = colors.flatMap((c) => sizes.filter((s) => !has.has(c.id + s.id)).map((s) => ({ c, s })))
      if (existing.length + missing.length > MAX_VARIANTS) throw new AppError(409, 'LIST_FULL', `A product has at most ${MAX_VARIANTS} variants`)
      if (!missing.length) return []
      const [usedColors, usedSizes] = [new Set(existing.map((v) => v.colorId)), new Set(existing.map((v) => v.sizeId))]
      if (colors.some((c) => !c.isActive && !usedColors.has(c.id))) throw invalid('colorIds', 'HIDDEN')
      if (sizes.some((s) => !s.isActive && !usedSizes.has(s.id))) throw invalid('sizeIds', 'HIDDEN')
      const base = `FES-${p.number}-`, taken = new Set((await tx.productVariant.findMany({ where: { sku: { startsWith: base } }, select: { sku: true } })).map((v) => v.sku))
      const free = (sku: string) => { let s = sku; for (let i = 2; taken.has(s); i++) s = `${sku}-${i}`; taken.add(s); return s }
      await nameForHistory(tx, me, 'MANUAL')
      const made = await tx.productVariant.createManyAndReturn({ data: missing.map(({ c, s }) => ({ productId, colorId: c.id, sizeId: s.id, sizeSystemId: systemId, sku: free(`${base}${c.code}-${s.code}`), ...price })), select: { id: true, sku: true } })
      await renewSearch(tx, productId)
      await this.audit.staff(tx, me, info, { action: 'variant.create', entityType: 'product', entityId: productId, after: { skus: made.map((v) => v.sku), priceIrr: b.priceIrr, compareAtIrr: b.compareAtIrr ?? null } })
      return (await tx.productVariant.findMany({ where: { id: { in: made.map((v) => v.id) } }, select: variantSelect(me), orderBy: [{ color: { sortOrder: 'asc' } }, { size: { sortOrder: 'asc' } }] })).map(toVariant)
    })
  }

  update(me: StaffActor, id: string, b: VariantUpdateDto, info: RequestInfo): Promise<VariantDto> {
    return this.write(async (tx) => {
      const place = await tx.productVariant.findUnique({ where: { id }, select: { productId: true } })
      if (!place) throw notFound()
      const product = await lockProduct(tx, place.productId)
      if (product.status === 'ARCHIVED') throw wrongState('Bring the product back first')
      await lockVariants(tx, [id]) // prices are changed without the lock of the product
      const now = await tx.productVariant.findUniqueOrThrow({ where: { id }, select: { sku: true, barcode: true, weightG: true, isActive: true, version: true } })
      if (now.version !== b.version) throw stale()
      const { version: _v, ...before } = now, data = { sku: b.sku, barcode: b.barcode ?? null, weightG: b.weightG ?? null, isActive: b.isActive }
      const row = await tx.productVariant.update({ where: { id }, data: { ...data, version: { increment: 1 } }, select: variantSelect(me) })
      await stayComplete(tx, product)
      await renewSearch(tx, product.id)
      await this.audit.staff(tx, me, info, { action: 'variant.update', entityType: 'variant', entityId: id, before, after: data })
      return toVariant(row)
    })
  }

  setPrices(me: StaffActor, { items }: PricesDto, info: RequestInfo): Promise<VariantDto[]> {
    const wanted = items.map((i, n) => ({ ...i, ...prices(i, `items.${n}.priceIrr`) }))
    return this.changeAll(me, items, async (tx, before) => {
      await tx.$executeRaw`UPDATE product_variants v SET price_irr = n.price, compare_at_irr = n.compare_at, version = v.version + 1
        FROM unnest(${items.map((i) => i.id)}::uuid[], ${wanted.map((i) => i.priceIrr)}::bigint[], ${wanted.map((i) => i.compareAtIrr)}::bigint[]) n(id, price, compare_at) WHERE v.id = n.id`
      await this.audit.staff(tx, me, info, { action: 'variant.prices', entityType: 'variant', entityId: one(items), before: { items: before.map((v) => ({ id: v.id, sku: v.sku, priceIrr: String(v.priceIrr), compareAtIrr: text(v.compareAtIrr) })) }, after: { items: items.map((i, n) => ({ id: i.id, sku: before[n]!.sku, priceIrr: i.priceIrr, compareAtIrr: i.compareAtIrr ?? null })) } })
    })
  }

  setCosts(me: StaffActor, { items }: CostsDto, info: RequestInfo): Promise<VariantDto[]> {
    const costs = items.map((i, n) => { const c = i.costIrr ? BigInt(i.costIrr) : null; if (c !== null && c > MAX_PRICE) throw invalid(`items.${n}.costIrr`, 'MAX'); return c })
    return this.changeAll(me, items, async (tx, before) => {
      await tx.$executeRaw`UPDATE product_variants v SET cost_irr = n.cost, version = v.version + 1 FROM unnest(${items.map((i) => i.id)}::uuid[], ${costs}::bigint[]) n(id, cost) WHERE v.id = n.id`
      await this.audit.staff(tx, me, info, { action: 'variant.costs', entityType: 'variant', entityId: one(items), after: { items: before.map((v) => ({ id: v.id, sku: v.sku })) } }) // never the figure: more people read the audit trail
    })
  }

  /** The newest 200. Without the right, a change of only the buying price is not even visible as a line. */
  async history(me: StaffActor, id: string): Promise<PriceChangeDto[]> {
    if (!(await this.db.productVariant.count({ where: { id } }))) throw notFound()
    const costs = seesCosts(me)
    const rows = await this.db.$queryRaw<{ at: Date; staffName: string | null; reason: string; price: bigint; compare: bigint | null; cost: bigint | null }[]>`
      SELECT h.changed_at AS at, s.full_name AS "staffName", h.reason, h.price_irr AS price, h.compare_at_irr AS compare, CASE WHEN ${costs} THEN h.cost_irr END AS cost
      FROM (SELECT *, lag(price_irr) OVER w AS old_price, lag(compare_at_irr) OVER w AS old_compare FROM price_history WHERE variant_id = ${id}::uuid WINDOW w AS (ORDER BY id)) h
      LEFT JOIN staff_users s ON s.id = h.changed_by WHERE ${costs} OR (h.price_irr, h.compare_at_irr) IS DISTINCT FROM (h.old_price, h.old_compare) ORDER BY h.id DESC LIMIT 200`
    return rows.map(({ price, compare, cost, ...r }) => ({ ...r, priceIrr: price.toString(), compareAtIrr: text(compare), ...(costs ? { costIrr: text(cost) } : {}) }))
  }

  /** All or nothing, and nothing when one of them has changed meanwhile. */
  private changeAll(me: StaffActor, items: { id: string; version: number }[], change: (tx: Tx, before: { id: string; sku: string; priceIrr: bigint; compareAtIrr: bigint | null }[]) => Promise<void>): Promise<VariantDto[]> {
    const ids = items.map((i) => i.id)
    return this.write(async (tx) => {
      // The products first, as everywhere. FOR SHARE: two people may change prices of one product, but nobody can archive it meanwhile.
      const products = await tx.$queryRaw<{ status: string }[]>`SELECT status FROM products WHERE id IN (SELECT product_id FROM product_variants WHERE id = ANY(${ids}::uuid[])) ORDER BY id FOR SHARE`
      if (products.some((p) => p.status === 'ARCHIVED')) throw wrongState('Bring the product back first')
      await lockVariants(tx, ids)
      const now = await tx.productVariant.findMany({ where: { id: { in: ids } }, select: { id: true, sku: true, priceIrr: true, compareAtIrr: true, version: true } }), byId = new Map(now.map((v) => [v.id, v]))
      if (now.length !== ids.length) throw notFound()
      if (items.some((i) => byId.get(i.id)!.version !== i.version)) throw stale()
      await nameForHistory(tx, me, ids.length > 1 ? 'BULK' : 'MANUAL')
      await change(tx, ids.map((id) => byId.get(id)!))
      const after = new Map((await tx.productVariant.findMany({ where: { id: { in: ids } }, select: variantSelect(me) })).map((v) => [v.id, v]))
      return ids.map((id) => toVariant(after.get(id)!))
    })
  }

  private async write<T>(work: (tx: Tx) => Promise<T>): Promise<T> { try { return await this.db.change(work) } catch (e) { throw orDuplicate(e) } }
}

const one = (items: { id: string }[]) => (items.length === 1 ? items[0]!.id : 'several')
/** Always in the order of the ids: two people who change the same goods wait for each other instead of blocking each other. */
export const lockVariants = (tx: Tx, ids: string[]) => tx.$queryRaw(Prisma.sql`SELECT 1 FROM product_variants WHERE id = ANY(${ids}::uuid[]) ORDER BY id FOR UPDATE`)

function prices(b: { priceIrr: string; compareAtIrr?: string | null }, field: string) {
  const priceIrr = BigInt(b.priceIrr), compareAtIrr = b.compareAtIrr ? BigInt(b.compareAtIrr) : null, former = field.replace('priceIrr', 'compareAtIrr')
  if (priceIrr <= 0n || priceIrr > MAX_PRICE) throw invalid(field, 'RANGE')
  if (priceIrr % 10n) throw invalid(field, 'WHOLE_TOMAN')
  if (compareAtIrr !== null && (compareAtIrr <= priceIrr || compareAtIrr > MAX_PRICE)) throw invalid(former, 'RANGE')
  if (compareAtIrr !== null && compareAtIrr % 10n) throw invalid(former, 'WHOLE_TOMAN')
  return { priceIrr, compareAtIrr }
}
