import { Injectable } from '@nestjs/common'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import { invalid, notFound, orDuplicate, stale } from '../catalog/base-lists.js'
import { Prisma } from '../generated/prisma/client.js'
import { PrismaService } from '../infra/prisma.service.js'
import { matching } from './collection-rules.js'
import type { CollectionCreateDto, CollectionDto, CollectionProductsDto, CollectionStatus, CollectionStatusDto, CollectionUpdateDto, RulesDto } from './collections.dto.js'
import type { PageQueryDto, ProductPageDto } from './products.dto.js'
import { ProductsService, type Tx, wrongState } from './products.service.js'

const WITH_RULES = { filterValues: { select: { filterValueId: true } } } as const
type Row = Prisma.CollectionGetPayload<{ include: typeof WITH_RULES }>
const NEXT: Record<CollectionStatus, CollectionStatus[]> = { DRAFT: ['PUBLISHED', 'ARCHIVED'], PUBLISHED: ['DRAFT', 'ARCHIVED'], ARCHIVED: ['DRAFT'] }
const toDto = ({ filterValues, gender, minAgeMonths, maxAgeMonths, brandId, categoryId, ...c }: Row): CollectionDto => ({
  ...c, rules: c.isAutomatic ? { gender: gender as RulesDto['gender'] ?? null, minAgeMonths, maxAgeMonths, brandId, categoryId, attributeIds: filterValues.map((f) => f.filterValueId).sort() } : null,
})
const facts = ({ id: _i, version: _v, ...c }: CollectionDto) => JSON.parse(JSON.stringify(c)) as Prisma.InputJsonObject

@Injectable()
export class CollectionsService {
  constructor(private readonly db: PrismaService, private readonly audit: AuditService, private readonly products: ProductsService) {}

  async list(): Promise<CollectionDto[]> { return (await this.db.collection.findMany({ include: WITH_RULES })).map(toDto).sort((a, b) => a.name.localeCompare(b.name, 'fa')) }

  create(me: StaffActor, b: CollectionCreateDto, info: RequestInfo): Promise<CollectionDto> {
    return this.write(async (tx) => {
      const rules = await checked(tx, b.isAutomatic, b)
      const { id } = await tx.collection.create({ data: { slug: b.slug, isAutomatic: b.isAutomatic, ...fields(b), ...rules.columns }, select: { id: true } })
      await tx.collectionFilterValue.createMany({ data: rules.attributeIds.map((filterValueId) => ({ collectionId: id, filterValueId })) })
      const made = await read(tx, id)
      await this.audit.staff(tx, me, info, { action: 'collection.create', entityType: 'collection', entityId: id, after: facts(made) })
      return made
    })
  }

  update(me: StaffActor, id: string, b: CollectionUpdateDto, info: RequestInfo): Promise<CollectionDto> {
    return this.change(me, id, b.version, info, 'collection.update', async (tx, now) => {
      const rules = await checked(tx, now.isAutomatic, b)
      await tx.collectionFilterValue.deleteMany({ where: { collectionId: id, filterValueId: { notIn: rules.attributeIds } } })
      await tx.collectionFilterValue.createMany({ data: rules.attributeIds.map((filterValueId) => ({ collectionId: id, filterValueId })), skipDuplicates: true })
      return { ...fields(b), ...rules.columns }
    })
  }

  setStatus(me: StaffActor, id: string, b: CollectionStatusDto, info: RequestInfo): Promise<CollectionDto> {
    return this.change(me, id, b.version, info, 'collection.status', async (_tx, now) => {
      if (!NEXT[now.status as CollectionStatus].includes(b.status)) throw wrongState('This step is not possible from the present state')
      return { status: b.status }
    }, true)
  }

  setProducts(me: StaffActor, id: string, b: CollectionProductsDto, info: RequestInfo): Promise<CollectionDto> {
    return this.change(me, id, b.version, info, 'collection.products', async (tx, now, note) => {
      if (now.isAutomatic) throw wrongState('An automatic collection fills itself')
      if ((await tx.product.count({ where: { id: { in: b.productIds }, status: { not: 'ARCHIVED' } } })) !== b.productIds.length) throw invalid('productIds', 'UNKNOWN')
      const before = await tx.collectionProduct.findMany({ where: { collectionId: id }, include: { product: { select: { status: true } } }, orderBy: { sortOrder: 'asc' } })
      // Archived goods are not in the list the person sees. They keep their link, at the end, and are there again when they come back.
      const ids = [...new Set([...b.productIds, ...before.filter((p) => p.product.status === 'ARCHIVED').map((p) => p.productId)])] // one may have been archived this moment
      note.before = { productIds: before.map((p) => p.productId) }; note.after = { productIds: ids }
      await tx.collectionProduct.deleteMany({ where: { collectionId: id } })
      await tx.collectionProduct.createMany({ data: ids.map((productId, sortOrder) => ({ collectionId: id, productId, sortOrder })) })
      return {}
    })
  }

  /** What is in it now, drafts included; the shop shows only published goods. */
  async members(id: string, page: PageQueryDto): Promise<ProductPageDto> {
    const c = await read(this.db, id)
    return c.rules ? this.preview(c.rules, page) : this.page(Prisma.sql`FROM products p JOIN collection_products cp ON cp.product_id = p.id WHERE cp.collection_id = ${id}::uuid AND p.status <> 'ARCHIVED'`, Prisma.sql`cp.sort_order`, page)
  }
  async preview(rules: RulesDto, page: PageQueryDto): Promise<ProductPageDto> {
    const { columns, attributeIds } = await checked(this.db, true, { rules })
    return this.page(Prisma.sql`FROM products p WHERE ${matching({ ...columns, attributeIds } as RulesDto)}`, Prisma.sql`p.number DESC`, page)
  }
  private async page(from: Prisma.Sql, order: Prisma.Sql, { page = 1, pageSize = 25 }: PageQueryDto): Promise<ProductPageDto> {
    const [[count], ids] = await Promise.all([this.db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n ${from}`, this.db.$queryRaw<{ id: string }[]>`SELECT p.id ${from} ORDER BY ${order} LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`])
    return { items: await this.products.summaries(ids.map((r) => r.id)), total: count!.n }
  }

  private change(me: StaffActor, id: string, version: number, info: RequestInfo, action: string, decide: (tx: Tx, now: CollectionDto, note: { before?: Prisma.InputJsonObject; after?: Prisma.InputJsonObject }) => Promise<Prisma.CollectionUncheckedUpdateInput>, archivedToo = false): Promise<CollectionDto> {
    return this.write(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM collections WHERE id = ${id}::uuid FOR UPDATE`
      const now = await read(tx, id), note: { before?: Prisma.InputJsonObject; after?: Prisma.InputJsonObject } = {}
      if (now.version !== version) throw stale()
      if (now.status === 'ARCHIVED' && !archivedToo) throw wrongState('Bring the collection back first')
      await tx.collection.update({ where: { id }, data: { ...(await decide(tx, now, note)), version: { increment: 1 } }, select: { id: true } })
      const after = await read(tx, id)
      await this.audit.staff(tx, me, info, { action, entityType: 'collection', entityId: id, before: note.before ?? facts(now), after: note.after ?? facts(after) })
      return after
    })
  }
  private async write<T>(work: (tx: Tx) => Promise<T>): Promise<T> { try { return await this.db.change(work) } catch (e) { throw orDuplicate(e) } }
}

async function read(tx: Pick<Tx, 'collection'>, id: string): Promise<CollectionDto> {
  const c = await tx.collection.findUnique({ where: { id }, include: WITH_RULES })
  if (!c) throw notFound()
  return toDto(c)
}
function fields(b: CollectionUpdateDto | CollectionCreateDto) {
  if (b.startsAt && b.endsAt && b.endsAt <= b.startsAt) throw invalid('endsAt', 'RANGE')
  return { name: b.name, startsAt: b.startsAt ?? null, endsAt: b.endsAt ?? null, seoTitle: b.seoTitle ?? null, seoDescription: b.seoDescription ?? null }
}
async function checked(tx: Pick<Tx, 'brand' | 'category' | 'filterValue'>, isAutomatic: boolean, { rules: r }: { rules?: RulesDto | null }) {
  if (!isAutomatic) { if (r) throw invalid('rules', 'ONLY_AUTOMATIC'); return { columns: {}, attributeIds: [] } }
  const from = r?.minAgeMonths ?? null, to = r?.maxAgeMonths ?? null
  if (!r || (!r.gender && from === null && to === null && !r.brandId && !r.categoryId && !r.attributeIds.length)) throw invalid('rules', 'EMPTY') // it would hold the whole shop
  if ((from === null) !== (to === null) || (from !== null && to !== null && to <= from)) throw invalid('rules.maxAgeMonths', 'RANGE')
  if (r.brandId && !(await tx.brand.count({ where: { id: r.brandId } }))) throw invalid('rules.brandId', 'UNKNOWN')
  if (r.categoryId && !(await tx.category.count({ where: { id: r.categoryId } }))) throw invalid('rules.categoryId', 'UNKNOWN')
  if ((await tx.filterValue.count({ where: { id: { in: r.attributeIds } } })) !== r.attributeIds.length) throw invalid('rules.attributeIds', 'UNKNOWN')
  return { columns: { gender: r.gender ?? null, minAgeMonths: from, maxAgeMonths: to, brandId: r.brandId ?? null, categoryId: r.categoryId ?? null }, attributeIds: r.attributeIds }
}
