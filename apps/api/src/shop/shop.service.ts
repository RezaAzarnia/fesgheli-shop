import { Injectable } from '@nestjs/common'
import { SLUG } from '../catalog/catalog.dto.js'
import { AppError } from '../common/problem.js'
import { Prisma } from '../generated/prisma/client.js'
import { STATE } from '../inventory/ledger.js'
import { MediaService, type MediaRow, mediaSelect } from '../media/media.service.js'
import { matching } from '../products/collection-rules.js'
import type { RulesDto } from '../products/collections.dto.js'
import { productPath } from '../products/publishing.js'
import { wordsOf } from '../search/fold.js'
import { asked, inTheName } from '../search/search-text.js'
import { countFacets } from './facets.js'
import { AVAILABLE, and, filtersOf } from './filters.js'
import { CatalogueSnapshot } from './snapshot.js'
import { ShopDb } from './shop-db.js'
import type { CardDto, FacetsDto, PictureDto, RedirectDto, ShopCategoryDto, ShopCollectionDto, ShopPageDto, ShopProductDto, ShopQueryDto, ShopTopCategoryDto, Stock } from './shop.dto.js'

const { sql } = Prisma
const none = () => new AppError(404, 'NOT_FOUND', 'Not found')
const RELATED = 8
const VARIANTS = sql`product_variants v JOIN sizes z ON z.id = v.size_id JOIN colors c ON c.id = v.color_id JOIN stock_levels s ON s.variant_id = v.id`
/** What the card of a product shows about its variants. The former price belongs to the cheapest one, never to another. */
const OFFER = sql`v.product_id AS id, min(v.price_irr) AS price, max(v.price_irr) AS "highest", (array_agg(v.compare_at_irr ORDER BY v.price_irr, v.compare_at_irr DESC NULLS LAST))[1] AS former,
  min(CASE ${STATE} WHEN 'IN_STOCK' THEN 0 WHEN 'LOW' THEN 1 ELSE 2 END) AS stock`
const STATES: Stock[] = ['IN_STOCK', 'LOW', 'OUT']
interface Offer { id: string; price: bigint; highest: bigint; former: bigint | null; stock: number }
const NEWEST = sql`p.published_at DESC, p.number DESC`
const picturesOf = { where: { asset: { status: 'READY' } }, orderBy: { sortOrder: 'asc' }, select: { altText: true, color: { select: { code: true } }, asset: { select: mediaSelect } } } as const

/** Only published goods and only facts that are for everybody: no buying price, no exact stock, no SKU, no internal number. */
@Injectable()
export class ShopService {
  constructor(private readonly db: ShopDb, private readonly media: MediaService, private readonly snapshot: CatalogueSnapshot) {}

  async list(q: ShopQueryDto): Promise<ShopPageDto> {
    const size = q.pageSize ?? 24, collection = q.collection ? await this.openCollection(q.collection) : null
    const base = and([sql`p.status = 'PUBLISHED'`, ...asked(q.q, 'customer'), ...(q.collection ? [collection ? inCollection(collection) : sql`false`] : [])]), f = filtersOf(q)
    // One value to sort by, or none; the newest first among equals.
    const by = { relevance: [sql`(${inTheName(q.q)})`, sql`p.key DESC,`], newest: null, cheap: [sql`o.price`, sql`p.key,`], expensive: [sql`o.price`, sql`p.key DESC,`], discount: [sql`o.cut`, sql`p.key DESC NULLS LAST,`],
      byHand: [sql`(SELECT cp.sort_order FROM collection_products cp WHERE cp.collection_id = ${collection?.id ?? null}::uuid AND cp.product_id = p.id)`, sql`p.key,`] } satisfies Record<string, [Prisma.Sql, Prisma.Sql] | null>
    const [key, first] = by[q.sort ?? (q.q ? 'relevance' : collection && !collection.isAutomatic ? 'byHand' : 'newest')] ?? [sql`NULL::int`, Prisma.empty], order = sql`${first} ${NEWEST}`
    // First which goods and in what order, then what their cards show, for this page only. The variants of all goods are looked at just when a wish or the order needs them.
    const wanted = and([sql`v.is_active`, ...f.variant]), byOffer = q.sort === 'cheap' || q.sort === 'expensive' || q.sort === 'discount'
    const fitting = f.joined || byOffer ? sql`JOIN (SELECT v.product_id AS id, min(v.price_irr) AS price, (array_agg(1 - v.price_irr::float8 / v.compare_at_irr ORDER BY v.price_irr, v.compare_at_irr DESC NULLS LAST))[1] AS cut FROM ${VARIANTS} WHERE ${wanted} GROUP BY v.product_id) o ON o.id = p.id WHERE true`
      : sql`WHERE EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND ${wanted})`
    const rows = await this.db.$queryRaw<(Offer & { total: number })[]>`
        WITH hits AS MATERIALIZED (SELECT p.id, p.published_at, p.number, ${key} AS key FROM products p ${fitting} AND ${base} AND ${and(f.product)}),
          shown AS MATERIALIZED (SELECT * FROM hits p ORDER BY ${order} LIMIT ${size} OFFSET ${((q.page ?? 1) - 1) * size})
        SELECT n.total, o.* FROM (SELECT count(*)::int AS total FROM hits) n LEFT JOIN (shown p CROSS JOIN LATERAL (SELECT ${OFFER} FROM ${VARIANTS} WHERE v.product_id = p.id AND ${wanted} GROUP BY v.product_id) o) ON true ORDER BY ${order}`
    // Only now: a question that got no connection is refused above, and must not cost a count.
    const [items, facets] = await Promise.all([this.cards(rows.filter((r) => r.id)), q.facets ? this.count(q, base) : null])
    return { items, total: rows[0]!.total, facets }
  }

  /** From the memory, at most 30 seconds old (ADR 0014). Goods, prices and stock of the list are always read afresh. null: not to be had at the moment. */
  private async count(q: ShopQueryDto, base: Prisma.Sql): Promise<FacetsDto | null> {
    const left = wordsOf(q.q ?? '').length || q.collection ? await this.db.$queryRaw<{ numbers: number[] | null }[]>`SELECT array_agg(p.number) AS numbers FROM products p WHERE ${base}` : null
    const now = await this.snapshot.get() // last: its age is looked at here, and a slow question before the count would make it older
    return now && countFacets(now, q, left && new Set(left[0]!.numbers))
  }

  async product(slug: string): Promise<ShopProductDto> {
    const p = SLUG.test(slug) ? await this.db.product.findFirst({
      where: { slug, status: 'PUBLISHED' },
      select: {
        id: true, slug: true, name: true, subtitle: true, description: true, gender: true, specs: true, seoTitle: true, seoDescription: true, publishedAt: true, brand: { select: { slug: true, name: true } },
        primaryCategory: { select: { category: { select: { slug: true, name: true, isVisible: true, parent: { select: { slug: true, name: true, isVisible: true } } } } } },
        filterValues: { select: { filterValue: { select: { groupCode: true, code: true, label: true } } }, orderBy: [{ filterValue: { groupCode: 'asc' } }, { filterValue: { sortOrder: 'asc' } }] },
        media: picturesOf, sizeGuide: { select: GUIDE }, sizeSystem: { select: { sizeGuide: { select: GUIDE } } },
      },
    }) : null
    if (!p) throw none()
    const rows = await this.db.$queryRaw<{ id: string; color: string; colorName: string; hex: string; size: string; price: bigint; former: bigint | null; stock: Stock; minAge: number | null; maxAge: number | null; minHeight: number | null; maxHeight: number | null; sizePlace: number }[]>`
      SELECT v.id, c.code AS color, c.name AS "colorName", c.hex, z.label AS size, v.price_irr AS price, v.compare_at_irr AS former, ${STATE} AS stock, z.min_age_months AS "minAge", z.max_age_months AS "maxAge", z.min_height_cm AS "minHeight", z.max_height_cm AS "maxHeight", z.sort_order AS "sizePlace"
      FROM ${VARIANTS} WHERE v.product_id = ${p.id}::uuid AND v.is_active ORDER BY c.sort_order, z.sort_order, v.id`
    const { id: _id, brand, primaryCategory, filterValues, media, sizeGuide, sizeSystem, specs, publishedAt, ...rest } = p, category = primaryCategory?.category, guide = [sizeGuide, sizeSystem?.sizeGuide].find((g) => g?.isActive), way = [category?.parent, category].flatMap((c) => c ?? [])
    return {
      ...rest, brand, publishedAt: publishedAt!, specs: specs as unknown as ShopProductDto['specs'], path: way.every((c) => c.isVisible) ? way.map(({ slug: s, name }) => ({ slug: s, name })) : [],
      attributes: filterValues.map(({ filterValue: f }) => ({ group: f.groupCode, code: f.code, label: f.label })), pictures: media.map((m) => this.picture(m)),
      colors: unique(rows, (r) => r.color).map((r) => ({ code: r.color, name: r.colorName, hex: r.hex })),
      sizes: unique(rows, (r) => r.size).sort((a, b) => a.sizePlace - b.sizePlace).map((r) => ({ label: r.size, minAgeMonths: r.minAge, maxAgeMonths: r.maxAge, minHeightCm: r.minHeight, maxHeightCm: r.maxHeight })),
      variants: rows.map((r) => ({ id: r.id, color: r.color, size: r.size, priceIrr: r.price.toString(), compareAtIrr: r.former?.toString() ?? null, stock: r.stock })),
      sizeGuide: guide ? { name: guide.name, columns: guide.columns as string[], rows: guide.rows as string[][], note: guide.note } : null,
    }
  }

  /** Of the same main category and for the same children; goods that can be bought come first. */
  async related(slug: string): Promise<CardDto[]> {
    const p = SLUG.test(slug) ? await this.db.product.findFirst({ where: { slug, status: 'PUBLISHED' }, select: { id: true, gender: true, primaryCategoryId: true } }) : null
    if (!p) throw none()
    const there = sql`EXISTS (SELECT 1 FROM product_variants v JOIN stock_levels s ON s.variant_id = v.id WHERE v.product_id = p.id AND v.is_active AND ${AVAILABLE})`, found: Offer[] = []
    // Two questions that each stop at the eighth product, instead of the prices and the stock of the whole category; the second one seldom.
    for (const which of [there, sql`EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.is_active) AND NOT ${there}`]) if (found.length < RELATED) found.push(...await this.db.$queryRaw<Offer[]>`
      SELECT o.* FROM (SELECT p.id, p.published_at, p.number FROM products p WHERE p.status = 'PUBLISHED' AND p.primary_category_id = ${p.primaryCategoryId}::uuid AND p.id <> ALL(${[p.id, ...found.map((o) => o.id)]}::uuid[])
          AND (${p.gender}::text IS NULL OR p.gender IS NULL OR 'UNISEX' IN (p.gender, ${p.gender}) OR p.gender = ${p.gender}) AND ${which} ORDER BY ${NEWEST} LIMIT ${RELATED - found.length}) p
        CROSS JOIN LATERAL (SELECT ${OFFER} FROM ${VARIANTS} WHERE v.product_id = p.id AND v.is_active GROUP BY v.product_id) o ORDER BY ${NEWEST}`)
    return this.cards(found)
  }

  async categories(): Promise<ShopTopCategoryDto[]> {
    const rows = await this.db.$queryRaw<(ShopCategoryDto & { id: string; parentId: string | null })[]>`
      SELECT k.id, k.parent_id AS "parentId", k.slug, k.name, k.seo_title AS "seoTitle", k.seo_description AS "seoDescription", coalesce(n.products, 0) AS "productCount"
      FROM categories k LEFT JOIN (SELECT x.id, count(*)::int AS products FROM (SELECT DISTINCT x.id, pc.product_id FROM product_categories pc JOIN products p ON p.id = pc.product_id AND p.status = 'PUBLISHED' JOIN categories own ON own.id = pc.category_id CROSS JOIN LATERAL (VALUES (own.id), (own.parent_id)) x(id) WHERE x.id IS NOT NULL) x GROUP BY x.id) n ON n.id = k.id WHERE k.is_visible ORDER BY k.sort_order`
    const below = (id: string | null) => rows.filter((r) => r.parentId === id), plain = ({ id: _i, parentId: _p, ...c }: (typeof rows)[number]) => c
    return below(null).map((c) => ({ ...plain(c), children: below(c.id).map(plain) }))
  }

  async collections(): Promise<ShopCollectionDto[]> { return (await this.db.collection.findMany({ where: open(), select: { slug: true, name: true, seoTitle: true, seoDescription: true } })).sort((a, b) => a.name.localeCompare(b.name, 'fa')) }
  async collection(slug: string): Promise<ShopCollectionDto> {
    const c = SLUG.test(slug) ? await this.db.collection.findFirst({ where: { slug, ...open() }, select: { slug: true, name: true, seoTitle: true, seoDescription: true } }) : null
    if (!c) throw none()
    return c
  }

  /** Not for goods that are no longer shown: their address must not tell that they exist. */
  async redirect(path: string): Promise<RedirectDto> {
    const r = await this.db.urlRedirect.findUnique({ where: { fromPath: path } })
    if (!r || !(await this.db.product.count({ where: { slug: r.toPath.slice(productPath('').length), status: 'PUBLISHED' } }))) throw none()
    return { toPath: r.toPath }
  }

  private openCollection(slug: string) { return this.db.collection.findFirst({ where: { slug, ...open() }, include: { filterValues: { select: { filterValueId: true } } } }) }

  /** In the order of the offers. */
  private async cards(offers: Offer[]): Promise<CardDto[]> {
    const ids = offers.map((o) => o.id)
    const [products, colors] = await Promise.all([
      this.db.product.findMany({ where: { id: { in: ids } }, select: { id: true, slug: true, name: true, subtitle: true, gender: true, publishedAt: true, brand: { select: { name: true } }, media: { ...picturesOf, take: 2 } } }),
      this.db.$queryRaw<{ id: string; code: string; name: string; hex: string }[]>`SELECT v.product_id AS id, c.code, c.name, c.hex FROM colors c JOIN (SELECT DISTINCT product_id, color_id FROM product_variants WHERE is_active AND product_id = ANY(${ids}::uuid[])) v ON v.color_id = c.id ORDER BY c.sort_order`,
    ])
    const by = new Map(products.map((p) => [p.id, p]))
    return offers.flatMap((o) => {
      const p = by.get(o.id)
      return p?.publishedAt ? [{
        slug: p.slug, name: p.name, subtitle: p.subtitle, brand: p.brand?.name ?? null, gender: p.gender, priceIrr: o.price.toString(), compareAtIrr: o.former?.toString() ?? null, severalPrices: o.highest !== o.price, stock: STATES[o.stock]!,
        colors: colors.filter((c) => c.id === o.id).map(({ code, name, hex }) => ({ code, name, hex })), pictures: p.media.map((m) => this.picture(m)), publishedAt: p.publishedAt,
      }] : []
    })
  }
  private picture(m: { altText: string | null; color: { code: string } | null; asset: MediaRow }): PictureDto {
    const { width, height, sources } = this.media.view(m.asset)
    return { altText: m.altText, color: m.color?.code ?? null, width: width!, height: height!, sources }
  }

  /** Dynamic XML sitemap from real published products, visible categories, and published collections only. */
  async sitemap(origin: string): Promise<string> {
    const base = origin.replace(/\/+$/, '')
    const [products, categories, collections] = await Promise.all([
      this.db.product.findMany({ where: { status: 'PUBLISHED' }, select: { slug: true, updatedAt: true }, orderBy: { updatedAt: 'desc' }, take: 5000 }),
      this.db.category.findMany({ where: { isVisible: true }, select: { slug: true } }),
      this.db.collection.findMany({ where: open(), select: { slug: true, updatedAt: true } }),
    ])
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
    const entry = (path: string, lastmod?: Date) => `<url><loc>${esc(base + path)}</loc>${lastmod ? `<lastmod>${lastmod.toISOString().slice(0, 10)}</lastmod>` : ''}</url>`
    const urls = [
      ...['/', '/shop', '/categories', '/about', '/contact', '/faq'].map((p) => entry(p)),
      ...categories.map((c) => entry(`/category/${encodeURIComponent(c.slug)}`)),
      ...collections.map((c) => entry(`/shop?collection=${encodeURIComponent(c.slug)}`, c.updatedAt)),
      ...products.map((p) => entry(`/product/${encodeURIComponent(p.slug)}`, p.updatedAt)),
    ]
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`
  }
}

const GUIDE = { name: true, columns: true, rows: true, note: true, isActive: true } as const
const unique = <T>(rows: T[], key: (r: T) => string) => [...new Map(rows.map((r) => [key(r), r])).values()]
const open = () => { const now = new Date(); return { status: 'PUBLISHED', AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gt: now } }] }] } }
function inCollection(c: Prisma.CollectionGetPayload<{ include: { filterValues: { select: { filterValueId: true } } } }>): Prisma.Sql {
  if (!c.isAutomatic) return sql`EXISTS (SELECT 1 FROM collection_products cp WHERE cp.collection_id = ${c.id}::uuid AND cp.product_id = p.id)`
  return matching({ gender: c.gender as RulesDto['gender'] ?? null, minAgeMonths: c.minAgeMonths, maxAgeMonths: c.maxAgeMonths, brandId: c.brandId, categoryId: c.categoryId, attributeIds: c.filterValues.map((f) => f.filterValueId) })
}
