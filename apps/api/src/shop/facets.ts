import { Prisma } from '../generated/prisma/client.js'
import type { PrismaService } from '../infra/prisma.service.js'
import { AGES, available, type Filters, type Wish, type Wishes } from './filters.js'
import type { FacetsDto } from './shop.dto.js'

const { sql } = Prisma
interface Row { kind: string; key: string | null; label: string | null; extra: string | null; n: number }

/**
 * What every single choice would give. A choice is counted with all other wishes as they are but without those of its own kind, so that a
 * customer who chose red still sees how many are blue. Each row therefore knows how many wishes it misses, and which ones. All facts about
 * the variants of a product are gathered once, because counting different products again for each filter took a second for 5,000 of them.
 * The conditions are columns of true and false, because PostgreSQL expects a comparison of two numbers to be true for hardly any row and then
 * looks up thousands one by one. A product has one size system, so its size ids stand for its labels.
 */
export async function countFacets(db: PrismaService, base: Prisma.Sql, f: Filters): Promise<FacetsDto> {
  const miss = (w: Wishes, key: string) => { const x = w.get(key); return x ? sql`(NOT ${x.sql})::int` : sql`0` }
  const sum = (w: Wishes) => (w.size ? Prisma.join([...w.values()].map((x) => sql`(NOT ${x.sql})::int`), ' + ') : sql`0`)
  const alone = (wish: Wish) => Prisma.raw(`misses = no_${wish}`)
  const rows = await db.$queryRaw<Row[]>`
    WITH p AS MATERIALIZED (SELECT x.*, misses = 0 AS fits_all, ${alone('category')} AS category, ${alone('brand')} AS brand, ${alone('gender')} AS for_gender FROM (SELECT p.id, p.brand_id, p.gender, ${sum(f.product)} AS misses, ${miss(f.product, 'category')} AS no_category, ${miss(f.product, 'brand')} AS no_brand, ${miss(f.product, 'gender')} AS no_gender,
        ${miss(f.product, 'FABRIC')} AS no_fabric, ${miss(f.product, 'SEASON')} AS no_season, ${miss(f.product, 'OCCASION')} AS no_occasion FROM products p WHERE ${base}) x),
    v AS (SELECT v.product_id, v.size_id, v.price_irr, v.compare_at_irr IS NOT NULL AS cut, z.min_age_months, z.max_age_months, c.family, ${available} AS available,
        ${sum(f.variant)} AS misses, ${miss(f.variant, 'age')} AS no_age, ${miss(f.variant, 'size')} AS no_size, ${miss(f.variant, 'color')} AS no_color, ${miss(f.variant, 'price')} AS no_price, ${miss(f.variant, 'stock')} AS no_stock, ${miss(f.variant, 'discount')} AS no_discount
      FROM product_variants v JOIN sizes z ON z.id = v.size_id JOIN colors c ON c.id = v.color_id JOIN stock_levels s ON s.variant_id = v.id WHERE v.is_active AND v.product_id IN (SELECT id FROM p WHERE p.misses <= 1)),
    o AS MATERIALIZED (SELECT product_id, bool_or(misses = 0) AS fits, array_agg(DISTINCT size_id) FILTER (WHERE ${alone('size')}) AS sizes, array_agg(DISTINCT family) FILTER (WHERE ${alone('color')}) AS families,
        ARRAY[${Prisma.join(AGES.map((a) => { const [min, max] = a.split('-').map(Number); return sql`bool_or(${alone('age')} AND min_age_months < ${max} AND max_age_months > ${min})` }))}] AS ages,
        bool_or(available AND ${alone('stock')}) AS stock, bool_or(cut AND ${alone('discount')}) AS cut, min(price_irr) FILTER (WHERE ${alone('price')}) AS lowest, max(price_irr) FILTER (WHERE ${alone('price')}) AS highest FROM v GROUP BY product_id),
    g AS MATERIALIZED (SELECT p.* FROM p JOIN o ON o.product_id = p.id WHERE o.fits),
    w AS MATERIALIZED (SELECT o.* FROM o JOIN p ON p.id = o.product_id WHERE p.fits_all)
    SELECT 'category' AS kind, k.slug AS key, k.name AS label, NULL AS extra, x.n, k.sort_order AS place FROM (SELECT id, count(*)::int AS n FROM (SELECT DISTINCT g.id AS product, k.id FROM g JOIN product_categories pc ON pc.product_id = g.id JOIN categories own ON own.id = pc.category_id CROSS JOIN LATERAL (VALUES (own.id), (own.parent_id)) k(id) WHERE g.category) y GROUP BY id) x
        JOIN categories k ON k.id = x.id LEFT JOIN categories up ON up.id = k.parent_id WHERE k.is_visible AND up.is_visible IS NOT FALSE
    UNION ALL SELECT 'brand', b.slug, b.name, NULL, x.n, 0 FROM (SELECT brand_id, count(*)::int AS n FROM g WHERE g.brand GROUP BY brand_id) x JOIN brands b ON b.id = x.brand_id
    UNION ALL SELECT 'gender', gender, NULL, NULL, count(*)::int, 0 FROM g WHERE gender IS NOT NULL AND g.for_gender GROUP BY gender
    UNION ALL SELECT 'attribute', f.code, f.label, f.group_code, sum(y.n)::int, f.sort_order FROM (SELECT pf.filter_value_id, g.no_fabric, g.no_season, g.no_occasion, g.misses, count(*)::int AS n FROM g JOIN product_filter_values pf ON pf.product_id = g.id GROUP BY 1, 2, 3, 4, 5) y
        JOIN filter_values f ON f.id = y.filter_value_id WHERE y.misses = CASE f.group_code WHEN 'FABRIC' THEN y.no_fabric WHEN 'SEASON' THEN y.no_season ELSE y.no_occasion END GROUP BY f.id
    UNION ALL SELECT 'size', z.label, NULL, NULL, sum(x.n)::int, min(z.sort_order) FROM (SELECT size_id, count(*) AS n FROM w CROSS JOIN LATERAL unnest(w.sizes) size_id GROUP BY size_id) x JOIN sizes z ON z.id = x.size_id GROUP BY z.label
    UNION ALL SELECT 'color', x.family, NULL, c.hex, x.n, c.sort_order FROM (SELECT family, count(*)::int AS n FROM w CROSS JOIN LATERAL unnest(w.families) family GROUP BY family) x CROSS JOIN LATERAL (SELECT hex, sort_order FROM colors WHERE family = x.family ORDER BY sort_order LIMIT 1) c
    UNION ALL SELECT 'age', a.age, NULL, NULL, a.n, a.place::int FROM (SELECT ARRAY[${Prisma.join(AGES.map((_a, i) => sql`count(*) FILTER (WHERE ages[${i + 1}::int])::int`))}] AS counts FROM w) x CROSS JOIN LATERAL unnest(${AGES}::text[], x.counts) WITH ORDINALITY a(age, n, place) WHERE a.n > 0
    UNION ALL SELECT 'stock', NULL, NULL, NULL, count(*) FILTER (WHERE stock)::int, 0 FROM w
    UNION ALL SELECT 'discount', NULL, NULL, NULL, count(*) FILTER (WHERE cut)::int, 0 FROM w
    UNION ALL SELECT 'price', min(lowest)::text, max(highest)::text, NULL, 0, 0 FROM w
    ORDER BY kind, place, key`
  const of = (kind: string) => rows.filter((r) => r.kind === kind), named = (kind: string) => of(kind).map((r) => ({ slug: r.key!, name: r.label!, count: r.n }))
  const [price] = of('price'), genders = new Map(of('gender').map((r) => [r.key!, r.n])), both = genders.get('UNISEX') ?? 0
  return {
    categories: named('category'), brands: named('brand').sort((a, b) => a.name.localeCompare(b.name, 'fa')),
    genders: (['GIRLS', 'BOYS', 'UNISEX'] as const).map((gender) => ({ gender, count: gender === 'UNISEX' ? both : (genders.get(gender) ?? 0) + both })).filter((x) => x.count),
    ages: of('age').map((r) => ({ age: r.key!, count: r.n })), sizes: of('size').map((r) => ({ label: r.key!, count: r.n })), colors: of('color').map((r) => ({ family: r.key!, hex: r.extra!, count: r.n })),
    attributes: of('attribute').map((r) => ({ group: r.extra!, code: r.key!, label: r.label!, count: r.n })),
    inStock: of('stock')[0]!.n, discount: of('discount')[0]!.n, minPriceIrr: price?.key ?? null, maxPriceIrr: price?.label ?? null,
  }
}
