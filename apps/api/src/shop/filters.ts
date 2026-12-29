import { Prisma } from '../generated/prisma/client.js'
import type { ShopQueryDto } from './shop.dto.js'

export const AGES = ['0-3', '3-6', '6-12', '12-18', '18-24', '24-36'] as const
/** One wish of the customer. All those about a variant (v, its size z, colour c, stock s) must be true for one and the same variant. */
export interface Filters {
  variant: Prisma.Sql[]; product: Prisma.Sql[]
  /** The wishes need the size, colour or stock of the variant, not only the variant itself. */
  joined: boolean
}

const { sql } = Prisma
const ageFits = (ages: readonly string[]) => sql`EXISTS (SELECT 1 FROM unnest(${ages.map((a) => Number(a.split('-')[0]))}::int[], ${ages.map((a) => Number(a.split('-')[1]))}::int[]) a(min, max) WHERE z.min_age_months < a.max AND z.max_age_months > a.min)`
export const AVAILABLE = sql`s.on_hand > s.reserved`

export function filtersOf(q: ShopQueryDto): Filters {
  const variant: Prisma.Sql[] = [], product: Prisma.Sql[] = []
  if (q.age?.length) variant.push(ageFits(q.age))
  if (q.size?.length) variant.push(sql`z.label = ANY(${q.size}::text[])`)
  if (q.color?.length) variant.push(sql`c.family = ANY(${q.color}::text[])`)
  if (q.minPriceIrr || q.maxPriceIrr) variant.push(sql`v.price_irr BETWEEN ${BigInt(q.minPriceIrr ?? 0)} AND ${BigInt(q.maxPriceIrr ?? 999_999_999_999)}`)
  if (q.inStock) variant.push(AVAILABLE)
  if (q.discount) variant.push(sql`v.compare_at_irr IS NOT NULL`)
  // A hidden category, or one below a hidden one, is not known to the shop.
  if (q.category?.length) product.push(sql`EXISTS (SELECT 1 FROM product_categories pc JOIN categories k ON k.id = pc.category_id LEFT JOIN categories up ON up.id = k.parent_id WHERE pc.product_id = p.id AND ((k.slug = ANY(${q.category}::text[]) AND k.is_visible AND up.is_visible IS NOT FALSE) OR (up.slug = ANY(${q.category}::text[]) AND up.is_visible)))`)
  if (q.brand?.length) product.push(sql`EXISTS (SELECT 1 FROM brands b WHERE b.id = p.brand_id AND b.slug = ANY(${q.brand}::text[]))`)
  if (q.gender) product.push(q.gender === 'UNISEX' ? sql`p.gender IS NOT DISTINCT FROM 'UNISEX'` : sql`(p.gender IS NOT NULL AND p.gender IN (${q.gender}, 'UNISEX'))`)
  const groups = new Map<string, string[]>()
  for (const a of q.attribute ?? []) { const [g, code] = a.split(':') as [string, string]; groups.set(g, [...(groups.get(g) ?? []), code]) }
  for (const [g, codes] of groups) product.push(sql`EXISTS (SELECT 1 FROM product_filter_values pf JOIN filter_values f ON f.id = pf.filter_value_id WHERE pf.product_id = p.id AND f.group_code = ${g} AND f.code = ANY(${codes}::text[]))`)
  return { variant, product, joined: Boolean(q.age?.length || q.size?.length || q.color?.length || q.inStock) }
}
export const and = (parts: Prisma.Sql[]) => (parts.length ? Prisma.join(parts, ' AND ') : sql`true`)
