import { Prisma } from '../generated/prisma/client.js'
import type { RulesDto } from './collections.dto.js'

/** Which products "p" belong to the rules. The one place for it: the panel's preview and the shop ask the same question. */
export function matching(r: RulesDto): Prisma.Sql {
  const all: Prisma.Sql[] = [Prisma.sql`p.status <> 'ARCHIVED'`]
  if (r.gender) all.push(r.gender === 'UNISEX' ? Prisma.sql`p.gender = 'UNISEX'` : Prisma.sql`p.gender IN (${r.gender}, 'UNISEX')`)
  if (r.brandId) all.push(Prisma.sql`p.brand_id = ${r.brandId}::uuid`)
  if (r.categoryId) all.push(Prisma.sql`EXISTS (SELECT 1 FROM product_categories pc JOIN categories c ON c.id = pc.category_id WHERE pc.product_id = p.id AND (c.id = ${r.categoryId}::uuid OR c.parent_id = ${r.categoryId}::uuid))`)
  if (typeof r.minAgeMonths === 'number' && typeof r.maxAgeMonths === 'number') all.push(Prisma.sql`EXISTS (SELECT 1 FROM product_variants v JOIN sizes s ON s.id = v.size_id WHERE v.product_id = p.id AND v.is_active AND s.min_age_months < ${r.maxAgeMonths} AND s.max_age_months > ${r.minAgeMonths})`)
  if (r.attributeIds.length) all.push(Prisma.sql`(SELECT count(DISTINCT f.group_code) FROM product_filter_values pf JOIN filter_values f ON f.id = pf.filter_value_id WHERE pf.product_id = p.id AND f.id = ANY(${r.attributeIds}::uuid[])) = (SELECT count(DISTINCT group_code) FROM filter_values WHERE id = ANY(${r.attributeIds}::uuid[]))`)
  return Prisma.join(all, ' AND ')
}
