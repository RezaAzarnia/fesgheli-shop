import { Prisma } from '../generated/prisma/client.js'
import type { ShopQueryDto } from './shop.dto.js'

export const AGES = ['0-3', '3-6', '6-12', '12-18', '18-24', '24-36'] as const
/** One wish of the customer. All those about a variant (v, its size z, colour c, stock s) must be true for one and the same variant. */
export type Wish = 'age' | 'size' | 'color' | 'price' | 'stock' | 'discount' | 'category' | 'brand' | 'gender' | 'attribute'
export type Wishes = Map<string, { wish: Wish; group?: string; sql: Prisma.Sql }>
export interface Filters { variant: Wishes; product: Wishes }

const { sql } = Prisma
const ageFits = (ages: readonly string[]) => sql`EXISTS (SELECT 1 FROM unnest(${ages.map((a) => Number(a.split('-')[0]))}::int[], ${ages.map((a) => Number(a.split('-')[1]))}::int[]) a(min, max) WHERE z.min_age_months < a.max AND z.max_age_months > a.min)`
export const available = sql`s.on_hand > s.reserved`

export function filtersOf(q: ShopQueryDto): Filters {
  const variant: Wishes = new Map(), product: Wishes = new Map(), add = (to: Wishes, wish: Wish, s: Prisma.Sql, group?: string) => to.set(group ?? wish, { wish, sql: s, ...(group && { group }) })
  if (q.age?.length) add(variant, 'age', ageFits(q.age))
  if (q.size?.length) add(variant, 'size', sql`z.label = ANY(${q.size}::text[])`)
  if (q.color?.length) add(variant, 'color', sql`c.family = ANY(${q.color}::text[])`)
  if (q.minPriceIrr || q.maxPriceIrr) add(variant, 'price', sql`v.price_irr BETWEEN ${BigInt(q.minPriceIrr ?? 0)} AND ${BigInt(q.maxPriceIrr ?? 999_999_999_999)}`)
  if (q.inStock) add(variant, 'stock', available)
  if (q.discount) add(variant, 'discount', sql`v.compare_at_irr IS NOT NULL`)
  // A hidden category, or one below a hidden one, is not known to the shop.
  if (q.category?.length) add(product, 'category', sql`EXISTS (SELECT 1 FROM product_categories pc JOIN categories k ON k.id = pc.category_id LEFT JOIN categories up ON up.id = k.parent_id WHERE pc.product_id = p.id AND ((k.slug = ANY(${q.category}::text[]) AND k.is_visible AND up.is_visible IS NOT FALSE) OR (up.slug = ANY(${q.category}::text[]) AND up.is_visible)))`)
  if (q.brand?.length) add(product, 'brand', sql`EXISTS (SELECT 1 FROM brands b WHERE b.id = p.brand_id AND b.slug = ANY(${q.brand}::text[]))`)
  if (q.gender) add(product, 'gender', q.gender === 'UNISEX' ? sql`p.gender IS NOT DISTINCT FROM 'UNISEX'` : sql`(p.gender IS NOT NULL AND p.gender IN (${q.gender}, 'UNISEX'))`)
  const groups = new Map<string, string[]>()
  for (const a of q.attribute ?? []) { const [g, code] = a.split(':') as [string, string]; groups.set(g, [...(groups.get(g) ?? []), code]) }
  for (const [g, codes] of groups) add(product, 'attribute', sql`EXISTS (SELECT 1 FROM product_filter_values pf JOIN filter_values f ON f.id = pf.filter_value_id WHERE pf.product_id = p.id AND f.group_code = ${g} AND f.code = ANY(${codes}::text[]))`, g)
  return { variant, product }
}
export const and = (parts: Prisma.Sql[]) => (parts.length ? Prisma.join(parts, ' AND ') : sql`true`)
export const sqlOf = (w: Wishes) => [...w.values()].map((x) => x.sql)
