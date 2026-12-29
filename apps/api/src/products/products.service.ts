import { Injectable } from '@nestjs/common'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import { invalid, notFound, orDuplicate, stale } from '../catalog/base-lists.js'
import { AppError } from '../common/problem.js'
import { Prisma, type Product } from '../generated/prisma/client.js'
import { PrismaService } from '../infra/prisma.service.js'
import { MediaService, mediaSelect } from '../media/media.service.js'
import type { ProductCreateDto, ProductDto, ProductMediaUpdateDto, ProductPageDto, ProductQueryDto, ProductStatusDto, ProductSummaryDto, ProductUpdateDto, SizeSystemChangeDto, SpecDto } from './products.dto.js'
import { asked, inTheName, lockNames, renewSearch } from '../search/search-text.js'
import { missingOf, moveAddress, refuse, slugIsFree, stayComplete } from './publishing.js'
import { toVariant, variantSelect } from './variant-view.js'

export type Tx = Prisma.TransactionClient
export const wrongState = (title: string) => new AppError(409, 'INVALID_STATE', title)
const SORTS = { newest: Prisma.sql`p.number DESC`, oldest: Prisma.sql`p.number`, name: Prisma.sql`p.name, p.number`, updated: Prisma.sql`p.updated_at DESC, p.number DESC` } as const
const LINKS = { categories: { select: { categoryId: true } }, filterValues: { select: { filterValueId: true } } } as const

const slugTaken = () => new AppError(409, 'DUPLICATE', 'This name or code is in use', [{ field: 'slug', code: 'DUPLICATE' }])

/** One change of a product at a time: also its variants wait here, so that nobody adds a size while the size system changes. */
export async function lockProduct(tx: Tx, id: string): Promise<Product> {
  await tx.$queryRaw`SELECT 1 FROM products WHERE id = ${id}::uuid FOR UPDATE`
  const p = await tx.product.findUnique({ where: { id } })
  if (!p) throw notFound()
  return p
}

@Injectable()
export class ProductsService {
  constructor(private readonly db: PrismaService, private readonly audit: AuditService, private readonly media: MediaService) {}

  async list(me: StaffActor, q: ProductQueryDto): Promise<ProductPageDto> {
    const size = q.pageSize ?? 25, where = Prisma.join([Prisma.sql`true`, ...asked(q.q, 'staff'),
      ...(q.status ? [Prisma.sql`p.status = ${q.status}`] : []), ...(q.gender ? [Prisma.sql`p.gender = ${q.gender}`] : []), ...(q.brandId ? [Prisma.sql`p.brand_id = ${q.brandId}::uuid`] : []),
      ...(q.categoryId ? [Prisma.sql`EXISTS (SELECT 1 FROM product_categories pc JOIN categories c ON c.id = pc.category_id WHERE pc.product_id = p.id AND ${q.categoryId}::uuid IN (c.id, c.parent_id))`] : []),
    ], ' AND ')
    const order = q.sort ? SORTS[q.sort] : Prisma.sql`(${inTheName(q.q)}) DESC, ${SORTS.newest}`
    const [[count], ids] = await Promise.all([this.db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM products p WHERE ${where}`, this.db.$queryRaw<{ id: string }[]>`SELECT p.id FROM products p WHERE ${where} ORDER BY ${order} LIMIT ${size} OFFSET ${((q.page ?? 1) - 1) * size}`])
    const list = ids.map((r) => r.id)
    const [items, stock] = await Promise.all([this.summaries(list), me.permissions.has('inventory.read') ? this.db.$queryRaw<{ id: string; n: number }[]>`SELECT v.product_id AS id, sum(s.on_hand)::int AS n FROM stock_levels s JOIN product_variants v ON v.id = s.variant_id WHERE v.product_id = ANY(${list}::uuid[]) GROUP BY 1` : null])
    const onHand = stock && new Map(stock.map((s) => [s.id, s.n]))
    return { items: onHand ? items.map((p) => ({ ...p, onHand: onHand.get(p.id) ?? 0 })) : items, total: count!.n }
  }

  /** In the order of the ids. */
  async summaries(ids: string[]): Promise<ProductSummaryDto[]> {
    const [rows, prices, pictures] = await Promise.all([
      this.db.product.findMany({ where: { id: { in: ids } }, select: { id: true, number: true, slug: true, name: true, status: true, gender: true, brandId: true, primaryCategoryId: true, updatedAt: true, version: true } }),
      this.db.productVariant.groupBy({ by: ['productId'], where: { productId: { in: ids }, isActive: true }, _count: true, _min: { priceIrr: true }, _max: { priceIrr: true } }),
      this.db.productMedia.findMany({ where: { productId: { in: ids }, asset: { status: 'READY' } }, select: { productId: true, asset: { select: mediaSelect } }, distinct: ['productId'], orderBy: [{ productId: 'asc' }, { sortOrder: 'asc' }] }),
    ])
    const byId = new Map(rows.map((r) => [r.id, r])), price = new Map(prices.map((p) => [p.productId, p])), picture = new Map(pictures.map((m) => [m.productId, this.media.view(m.asset).sources[0]!.url]))
    return ids.flatMap((id) => { const r = byId.get(id), p = price.get(id); return r ? [{ ...r, imageUrl: picture.get(id) ?? null, variantCount: p?._count ?? 0, minPriceIrr: p?._min.priceIrr?.toString() ?? null, maxPriceIrr: p?._max.priceIrr?.toString() ?? null }] : [] })
  }

  async get(me: StaffActor, id: string): Promise<ProductDto> {
    const p = await this.db.product.findUnique({ where: { id }, include: { ...LINKS, media: { select: { colorId: true, altText: true, asset: { select: mediaSelect } }, orderBy: { sortOrder: 'asc' } }, variants: { select: variantSelect(me), orderBy: [{ color: { sortOrder: 'asc' } }, { size: { sortOrder: 'asc' } }, { id: 'asc' }] } } })
    if (!p) throw notFound()
    const { categories, filterValues, variants, specs, media, searchName: _n, searchText: _t, ...rest } = p
    return { ...rest, specs: specs as unknown as SpecDto[], categoryIds: categories.map((c) => c.categoryId), attributeIds: filterValues.map((f) => f.filterValueId), variants: variants.map(toVariant), media: media.map((m) => ({ ...this.media.view(m.asset), colorId: m.colorId, altText: m.altText })), missing: await missingOf(this.db, id) }
  }

  async create(me: StaffActor, b: ProductCreateDto, info: RequestInfo): Promise<ProductDto> {
    const id = await this.write(async (tx) => {
      const p = await tx.product.create({ data: { name: b.name, slug: b.slug }, select: { id: true, number: true } })
      if (!(await slugIsFree(tx, b.slug))) throw slugTaken() // after the insert: it has waited for a product that is just leaving this address
      await renewSearch(tx, p.id)
      await this.audit.staff(tx, me, info, { action: 'product.create', entityType: 'product', entityId: p.id, after: { ...b, number: p.number } })
      return p.id
    })
    return this.get(me, id)
  }

  async update(me: StaffActor, id: string, b: ProductUpdateDto, info: RequestInfo): Promise<ProductDto> {
    await this.write(async (tx) => {
      await lockNames(tx, b)
      const now = await lockProduct(tx, id)
      if (now.version !== b.version) throw stale()
      if (now.status === 'ARCHIVED') throw wrongState('Bring the product back first')
      const data = {
        name: b.name, slug: b.slug, subtitle: b.subtitle ?? null, description: b.description ?? null, gender: b.gender ?? null, brandId: b.brandId ?? null, sizeSystemId: b.sizeSystemId ?? null,
        sizeGuideId: b.sizeGuideId ?? null, primaryCategoryId: b.primaryCategoryId ?? null, specs: b.specs.map(({ label, value }) => ({ label, value })), seoTitle: b.seoTitle ?? null, seoDescription: b.seoDescription ?? null, sizeChecked: b.sizeChecked ?? now.sizeChecked, searchExtra: b.searchExtra ?? null,
      }
      if (now.status === 'PUBLISHED') refuse([!data.primaryCategoryId && 'primaryCategoryId', !data.sizeChecked && 'sizeChecked'].filter((x): x is string => !!x))
      await this.checkReferences(tx, now, b)
      const links = { categoryIds: (await tx.productCategory.findMany({ where: { productId: id } })).map((c) => c.categoryId).sort(), attributeIds: (await tx.productFilterValue.findMany({ where: { productId: id } })).map((f) => f.filterValueId).sort() }
      // New links first, old ones last: the main category must be among them at every moment.
      await tx.productCategory.createMany({ data: b.categoryIds.map((categoryId) => ({ productId: id, categoryId })), skipDuplicates: true })
      await tx.product.update({ where: { id }, data: { ...data, version: { increment: 1 } } })
      if (now.slug !== b.slug && !(await slugIsFree(tx, b.slug, now.slug))) throw slugTaken() // after the update, as in create
      await tx.productCategory.deleteMany({ where: { productId: id, categoryId: { notIn: b.categoryIds } } })
      await tx.productFilterValue.createMany({ data: b.attributeIds.map((filterValueId) => ({ productId: id, filterValueId })), skipDuplicates: true })
      await tx.productFilterValue.deleteMany({ where: { productId: id, filterValueId: { notIn: b.attributeIds } } })
      if (now.publishedAt && now.slug !== b.slug) await moveAddress(tx, now.slug, b.slug)
      await stayComplete(tx, now)
      await renewSearch(tx, id)
      const before: Record<string, unknown> = { ...now, ...links }, after: Record<string, unknown> = { ...data, categoryIds: [...b.categoryIds].sort(), attributeIds: [...b.attributeIds].sort() }
      const changed = Object.keys(after).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k])), only = (o: Record<string, unknown>) => Object.fromEntries(changed.map((k) => [k, o[k]])) as Prisma.InputJsonObject
      await this.audit.staff(tx, me, info, { action: 'product.update', entityType: 'product', entityId: id, before: only(before), after: only(after) })
    })
    return this.get(me, id)
  }

  /** The variants stay the same ones, with their prices, SKU and barcode; only the name of their size changes. */
  async changeSizeSystem(me: StaffActor, id: string, b: SizeSystemChangeDto, info: RequestInfo): Promise<ProductDto> {
    await this.write(async (tx) => {
      const now = await lockProduct(tx, id)
      if (now.version !== b.version) throw stale()
      if (now.status === 'ARCHIVED') throw wrongState('Bring the product back first')
      if (now.publishedAt) throw new AppError(409, 'SIZE_SYSTEM_FIXED', 'The sizes of a product that was published are fixed', [{ field: 'sizeSystemId', code: 'FIXED' }])
      if (now.sizeSystemId === b.sizeSystemId) throw invalid('sizeSystemId', 'SAME')
      const system = await tx.sizeSystem.findUnique({ where: { id: b.sizeSystemId }, include: { sizes: { where: { id: { in: b.sizes.map((s) => s.to) }, isActive: true }, select: { id: true } } } })
      if (!system) throw invalid('sizeSystemId', 'UNKNOWN')
      if (!system.isActive) throw invalid('sizeSystemId', 'HIDDEN')
      if (system.brandId && system.brandId !== now.brandId) throw invalid('sizeSystemId', 'OTHER_BRAND')
      if (system.sizes.length !== b.sizes.length) throw invalid('sizes', 'UNKNOWN')
      const has = new Set((await tx.productVariant.findMany({ where: { productId: id }, select: { sizeId: true } })).map((v) => v.sizeId))
      if (has.size !== b.sizes.length || !b.sizes.every((s) => has.has(s.from))) throw invalid('sizes', 'NOT_ALL')
      await tx.$executeRaw`SET CONSTRAINTS system_of_the_product DEFERRED` // the product and its variants change together
      await tx.product.update({ where: { id }, data: { sizeSystemId: b.sizeSystemId, sizeChecked: false, version: { increment: 1 } } })
      await tx.$executeRaw`UPDATE product_variants v SET size_id = n.new, size_system_id = ${b.sizeSystemId}::uuid, version = v.version + 1 FROM unnest(${b.sizes.map((s) => s.from)}::uuid[], ${b.sizes.map((s) => s.to)}::uuid[]) n(old, new) WHERE v.product_id = ${id}::uuid AND v.size_id = n.old`
      await tx.$executeRaw`SET CONSTRAINTS system_of_the_product IMMEDIATE`
      await this.audit.staff(tx, me, info, { action: 'product.size_system', entityType: 'product', entityId: id, before: { sizeSystemId: now.sizeSystemId }, after: { sizeSystemId: b.sizeSystemId, sizes: b.sizes.map(({ from, to }) => ({ from, to })) } })
    })
    return this.get(me, id)
  }

  /** The whole list in its new order. The first ready picture is the main one. */
  async setMedia(me: StaffActor, id: string, b: ProductMediaUpdateDto, info: RequestInfo): Promise<ProductDto> {
    await this.write(async (tx) => {
      const now = await lockProduct(tx, id)
      if (now.version !== b.version) throw stale()
      if (now.status === 'ARCHIVED') throw wrongState('Bring the product back first')
      const ids = b.items.map((m) => m.mediaId), colors = [...new Set(b.items.flatMap((m) => m.colorId ?? []))]
      // The daily cleaning may be deleting an unused one at this moment.
      const there = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM media_assets WHERE id = ANY(${ids}::uuid[]) ORDER BY id FOR KEY SHARE`
      if (there.length !== ids.length) throw invalid('items', 'UNKNOWN')
      if ((await tx.color.count({ where: { id: { in: colors } } })) !== colors.length) throw invalid('items', 'UNKNOWN_COLOR')
      const before = (await tx.productMedia.findMany({ where: { productId: id }, orderBy: { sortOrder: 'asc' } })).map((m) => m.mediaId)
      await tx.productMedia.deleteMany({ where: { productId: id } })
      await tx.productMedia.createMany({ data: b.items.map((m, sortOrder) => ({ productId: id, mediaId: m.mediaId, colorId: m.colorId ?? null, altText: m.altText ?? null, sortOrder })) })
      await tx.product.update({ where: { id }, data: { version: { increment: 1 } } })
      await stayComplete(tx, now)
      await this.audit.staff(tx, me, info, { action: 'product.media', entityType: 'product', entityId: id, before: { ids: before }, after: { ids } })
    })
    return this.get(me, id)
  }

  async setStatus(me: StaffActor, id: string, b: ProductStatusDto, info: RequestInfo): Promise<ProductDto> {
    await this.write(async (tx) => {
      const now = await lockProduct(tx, id)
      if (now.version !== b.version) throw stale()
      if (now.status === b.status || (now.status === 'ARCHIVED' && b.status === 'PUBLISHED')) throw wrongState('This step is not possible from the present state')
      if (b.status === 'PUBLISHED') {
        const missing = await missingOf(tx, id)
        if (missing.length) throw new AppError(422, 'INCOMPLETE', 'The product is not complete', missing.map((field) => ({ field, code: 'MISSING' })))
      }
      await tx.product.update({ where: { id }, data: { status: b.status, version: { increment: 1 }, ...(b.status === 'PUBLISHED' && !now.publishedAt && { publishedAt: new Date() }) } })
      await this.audit.staff(tx, me, info, { action: ({ ARCHIVED: 'product.archive', PUBLISHED: 'product.publish', DRAFT: now.status === 'ARCHIVED' ? 'product.restore' : 'product.unpublish' } as const)[b.status], entityType: 'product', entityId: id, before: { status: now.status }, after: { status: b.status } })
    })
    return this.get(me, id)
  }

  private async checkReferences(tx: Tx, now: Product, b: ProductUpdateDto) {
    // Hidden entries stay where they are, but are not given to anything new.
    const had = { categories: (await tx.productCategory.findMany({ where: { productId: now.id } })).map((c) => c.categoryId), attributes: (await tx.productFilterValue.findMany({ where: { productId: now.id } })).map((f) => f.filterValueId) }
    if (await tx.category.count({ where: { id: { in: b.categoryIds, notIn: had.categories }, isVisible: false } })) throw invalid('categoryIds', 'HIDDEN')
    if (await tx.filterValue.count({ where: { id: { in: b.attributeIds, notIn: had.attributes }, isActive: false } })) throw invalid('attributeIds', 'HIDDEN')
    const usable = (row: { isActive: boolean } | null, id: string, old: string | null, field: string) => { if (!row) throw invalid(field, 'UNKNOWN'); if (!row.isActive && id !== old) throw invalid(field, 'HIDDEN') }
    if (b.primaryCategoryId && !b.categoryIds.includes(b.primaryCategoryId)) throw invalid('primaryCategoryId', 'NOT_IN_LIST')
    if ((await tx.category.count({ where: { id: { in: b.categoryIds } } })) !== b.categoryIds.length) throw invalid('categoryIds', 'UNKNOWN')
    if ((await tx.filterValue.count({ where: { id: { in: b.attributeIds } } })) !== b.attributeIds.length) throw invalid('attributeIds', 'UNKNOWN')
    if (b.brandId) usable(await tx.brand.findUnique({ where: { id: b.brandId } }), b.brandId, now.brandId, 'brandId')
    if (b.sizeGuideId) usable(await tx.sizeGuide.findUnique({ where: { id: b.sizeGuideId } }), b.sizeGuideId, now.sizeGuideId, 'sizeGuideId')
    if ((b.sizeSystemId ?? null) !== now.sizeSystemId && (await tx.productVariant.count({ where: { productId: now.id } }))) throw new AppError(409, 'SIZE_SYSTEM_FIXED', 'The product already has sizes', [{ field: 'sizeSystemId', code: 'FIXED' }])
    if (!b.sizeSystemId) return
    const system = await tx.sizeSystem.findUnique({ where: { id: b.sizeSystemId } })
    usable(system, b.sizeSystemId, now.sizeSystemId, 'sizeSystemId')
    if (system?.brandId && system.brandId !== (b.brandId ?? null)) throw invalid('sizeSystemId', 'OTHER_BRAND')
  }

  private async write<T>(work: (tx: Tx) => Promise<T>): Promise<T> { try { return await this.db.change(work) } catch (e) { throw orDuplicate(e) } }
}
