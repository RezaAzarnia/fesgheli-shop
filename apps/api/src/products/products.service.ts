import { Injectable } from '@nestjs/common'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import { invalid, notFound, orDuplicate, stale } from '../catalog/base-lists.js'
import { AppError } from '../common/problem.js'
import { Prisma, type Product } from '../generated/prisma/client.js'
import { PrismaService } from '../infra/prisma.service.js'
import type { ProductCreateDto, ProductDto, ProductPageDto, ProductQueryDto, ProductStatusDto, ProductSummaryDto, ProductUpdateDto, SpecDto } from './products.dto.js'
import { toVariant, variantSelect } from './variant-view.js'

export type Tx = Prisma.TransactionClient
export const wrongState = (title: string) => new AppError(409, 'INVALID_STATE', title)
const SORTS = { newest: { number: 'desc' }, oldest: { number: 'asc' }, name: { name: 'asc' }, updated: { updatedAt: 'desc' } } as const
const LINKS = { categories: { select: { categoryId: true } }, filterValues: { select: { filterValueId: true } } } as const

/** One change of a product at a time: also its variants wait here, so that nobody adds a size while the size system changes. */
export async function lockProduct(tx: Tx, id: string): Promise<Product> {
  await tx.$queryRaw`SELECT 1 FROM products WHERE id = ${id}::uuid FOR UPDATE`
  const p = await tx.product.findUnique({ where: { id } })
  if (!p) throw notFound()
  return p
}

@Injectable()
export class ProductsService {
  constructor(private readonly db: PrismaService, private readonly audit: AuditService) {}

  async list(q: ProductQueryDto): Promise<ProductPageDto> {
    const size = q.pageSize ?? 25, where: Prisma.ProductWhereInput = {
      ...(q.status && { status: q.status }), ...(q.gender && { gender: q.gender }), ...(q.brandId && { brandId: q.brandId }),
      ...(q.categoryId && { categories: { some: { category: { OR: [{ id: q.categoryId }, { parentId: q.categoryId }] } } } }),
    }
    const [total, ids] = await Promise.all([this.db.product.count({ where }), this.db.product.findMany({ where, select: { id: true }, orderBy: [SORTS[q.sort ?? 'newest'], { id: 'asc' }], skip: ((q.page ?? 1) - 1) * size, take: size })])
    return { items: await this.summaries(ids.map((r) => r.id)), total }
  }

  /** In the order of the ids. */
  async summaries(ids: string[]): Promise<ProductSummaryDto[]> {
    const [rows, prices] = await Promise.all([
      this.db.product.findMany({ where: { id: { in: ids } }, select: { id: true, number: true, slug: true, name: true, status: true, gender: true, brandId: true, primaryCategoryId: true, updatedAt: true, version: true } }),
      this.db.productVariant.groupBy({ by: ['productId'], where: { productId: { in: ids }, isActive: true }, _count: true, _min: { priceIrr: true }, _max: { priceIrr: true } }),
    ])
    const byId = new Map(rows.map((r) => [r.id, r])), price = new Map(prices.map((p) => [p.productId, p]))
    return ids.flatMap((id) => { const r = byId.get(id), p = price.get(id); return r ? [{ ...r, variantCount: p?._count ?? 0, minPriceIrr: p?._min.priceIrr?.toString() ?? null, maxPriceIrr: p?._max.priceIrr?.toString() ?? null }] : [] })
  }

  async get(me: StaffActor, id: string): Promise<ProductDto> {
    const p = await this.db.product.findUnique({ where: { id }, include: { ...LINKS, variants: { select: variantSelect(me), orderBy: [{ color: { sortOrder: 'asc' } }, { size: { sortOrder: 'asc' } }, { id: 'asc' }] } } })
    if (!p) throw notFound()
    const { categories, filterValues, variants, specs, ...rest } = p
    return { ...rest, specs: specs as unknown as SpecDto[], categoryIds: categories.map((c) => c.categoryId), attributeIds: filterValues.map((f) => f.filterValueId), variants: variants.map(toVariant) }
  }

  async create(me: StaffActor, b: ProductCreateDto, info: RequestInfo): Promise<ProductDto> {
    const id = await this.write(async (tx) => {
      const p = await tx.product.create({ data: { name: b.name, slug: b.slug }, select: { id: true, number: true } })
      await this.audit.staff(tx, me, info, { action: 'product.create', entityType: 'product', entityId: p.id, after: { ...b, number: p.number } })
      return p.id
    })
    return this.get(me, id)
  }

  async update(me: StaffActor, id: string, b: ProductUpdateDto, info: RequestInfo): Promise<ProductDto> {
    await this.write(async (tx) => {
      const now = await lockProduct(tx, id)
      if (now.version !== b.version) throw stale()
      if (now.status === 'ARCHIVED') throw wrongState('Bring the product back first')
      if (now.publishedAt && now.slug !== b.slug) throw new AppError(409, 'SLUG_FIXED', 'The address of a published product is in use', [{ field: 'slug', code: 'FIXED' }])
      const data = {
        name: b.name, slug: b.slug, subtitle: b.subtitle ?? null, description: b.description ?? null, gender: b.gender ?? null, brandId: b.brandId ?? null, sizeSystemId: b.sizeSystemId ?? null,
        sizeGuideId: b.sizeGuideId ?? null, primaryCategoryId: b.primaryCategoryId ?? null, specs: b.specs.map(({ label, value }) => ({ label, value })), seoTitle: b.seoTitle ?? null, seoDescription: b.seoDescription ?? null,
      }
      await this.checkReferences(tx, now, b)
      const links = { categoryIds: (await tx.productCategory.findMany({ where: { productId: id } })).map((c) => c.categoryId).sort(), attributeIds: (await tx.productFilterValue.findMany({ where: { productId: id } })).map((f) => f.filterValueId).sort() }
      // New links first, old ones last: the main category must be among them at every moment.
      await tx.productCategory.createMany({ data: b.categoryIds.map((categoryId) => ({ productId: id, categoryId })), skipDuplicates: true })
      await tx.product.update({ where: { id }, data: { ...data, version: { increment: 1 } } })
      await tx.productCategory.deleteMany({ where: { productId: id, categoryId: { notIn: b.categoryIds } } })
      await tx.productFilterValue.createMany({ data: b.attributeIds.map((filterValueId) => ({ productId: id, filterValueId })), skipDuplicates: true })
      await tx.productFilterValue.deleteMany({ where: { productId: id, filterValueId: { notIn: b.attributeIds } } })
      const before: Record<string, unknown> = { ...now, ...links }, after: Record<string, unknown> = { ...data, categoryIds: [...b.categoryIds].sort(), attributeIds: [...b.attributeIds].sort() }
      const changed = Object.keys(after).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k])), only = (o: Record<string, unknown>) => Object.fromEntries(changed.map((k) => [k, o[k]])) as Prisma.InputJsonObject
      await this.audit.staff(tx, me, info, { action: 'product.update', entityType: 'product', entityId: id, before: only(before), after: only(after) })
    })
    return this.get(me, id)
  }

  /** Publishing has a route of its own when pictures exist. */
  async setStatus(me: StaffActor, id: string, b: ProductStatusDto, info: RequestInfo): Promise<ProductDto> {
    await this.write(async (tx) => {
      const now = await lockProduct(tx, id)
      if (now.version !== b.version) throw stale()
      if (now.status === b.status || (now.status === 'PUBLISHED' && b.status === 'DRAFT')) throw wrongState('This step is not possible from the present state')
      await tx.product.update({ where: { id }, data: { status: b.status, version: { increment: 1 } } })
      await this.audit.staff(tx, me, info, { action: b.status === 'ARCHIVED' ? 'product.archive' : 'product.restore', entityType: 'product', entityId: id, before: { status: now.status }, after: { status: b.status } })
    })
    return this.get(me, id)
  }

  private async checkReferences(tx: Tx, now: Product, b: ProductUpdateDto) {
    if (b.primaryCategoryId && !b.categoryIds.includes(b.primaryCategoryId)) throw invalid('primaryCategoryId', 'NOT_IN_LIST')
    if ((await tx.category.count({ where: { id: { in: b.categoryIds } } })) !== b.categoryIds.length) throw invalid('categoryIds', 'UNKNOWN')
    if ((await tx.filterValue.count({ where: { id: { in: b.attributeIds } } })) !== b.attributeIds.length) throw invalid('attributeIds', 'UNKNOWN')
    if (b.brandId && !(await tx.brand.count({ where: { id: b.brandId } }))) throw invalid('brandId', 'UNKNOWN')
    if (b.sizeGuideId && !(await tx.sizeGuide.count({ where: { id: b.sizeGuideId } }))) throw invalid('sizeGuideId', 'UNKNOWN')
    if ((b.sizeSystemId ?? null) !== now.sizeSystemId && (await tx.productVariant.count({ where: { productId: now.id } }))) throw new AppError(409, 'SIZE_SYSTEM_FIXED', 'The product already has sizes', [{ field: 'sizeSystemId', code: 'FIXED' }])
    if (!b.sizeSystemId) return
    const system = await tx.sizeSystem.findUnique({ where: { id: b.sizeSystemId } })
    if (!system) throw invalid('sizeSystemId', 'UNKNOWN')
    if (system.brandId && system.brandId !== (b.brandId ?? null)) throw invalid('sizeSystemId', 'OTHER_BRAND')
  }

  private async write<T>(work: (tx: Tx) => Promise<T>): Promise<T> { try { return await this.db.$transaction(work) } catch (e) { throw orDuplicate(e) } }
}
