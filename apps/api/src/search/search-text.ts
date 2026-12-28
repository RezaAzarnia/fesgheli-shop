import { Prisma } from '../generated/prisma/client.js'
import type { PrismaService } from '../infra/prisma.service.js'
import { joined, patternsOf, searchable, wordsOf } from './fold.js'

type Tx = Prisma.TransactionClient
/** Lists whose names are part of the text of the products. */
export type NamedList = 'brand' | 'color' | 'filterValue' | 'category'

/**
 * "p" is the product. Nothing when the question holds no letter and no digit. Staff find a SKU or barcode by any part of it. A customer needs
 * the whole code of goods that are for sale: with parts, a stranger could spell out all codes, also those of goods that are switched off.
 */
export const asked = (question: string | undefined, by: 'staff' | 'customer'): Prisma.Sql[] => wordsOf(question ?? '').map((w) => Prisma.sql`(p.search_text LIKE ANY (${patternsOf(w)}::text[]) OR p.id IN (SELECT cv.product_id FROM product_variants cv WHERE ${by === 'customer'
  ? Prisma.sql`cv.is_active AND (cv.sku = ${w.toUpperCase()} OR cv.barcode = ${w.toUpperCase()})` : Prisma.sql`translate(lower(cv.sku || ' ' || coalesce(cv.barcode, '')), '-._/', '') LIKE ${patternsOf(joined(w))[0]!}`}))`)
export const inTheName = (question: string | undefined): Prisma.Sql => { const w = wordsOf(question ?? ''); return w.length ? Prisma.join(w.map((x) => Prisma.sql`p.search_name LIKE ANY (${patternsOf(x)}::text[])`), ' AND ') : Prisma.sql`p.id IS NOT NULL` } // a plain "true" is not allowed where this stands, in ORDER BY

/**
 * Before the lock of the product, for every list entry that it is given: a rename that is under way ends first, and a later one finds the
 * new link. The parent of a category belongs to the text too; it is read after its child is locked, because the child may just be moving.
 */
export async function lockNames(tx: Tx, n: { brandId?: string | null | undefined; categoryIds?: string[]; colorIds?: string[]; attributeIds?: string[] }): Promise<void> {
  if (n.brandId) await tx.$queryRaw`SELECT 1 FROM brands WHERE id = ${n.brandId}::uuid FOR SHARE`
  if (n.categoryIds?.length) {
    const own = await tx.$queryRaw<{ parent: string | null }[]>`SELECT parent_id AS parent FROM categories WHERE id = ANY(${n.categoryIds}::uuid[]) ORDER BY id FOR SHARE`
    await tx.$queryRaw`SELECT 1 FROM categories WHERE id = ANY(${own.flatMap((c) => c.parent ?? [])}::uuid[]) ORDER BY id FOR SHARE`
  }
  if (n.colorIds?.length) await tx.$queryRaw`SELECT 1 FROM colors WHERE id = ANY(${n.colorIds}::uuid[]) ORDER BY id FOR SHARE`
  if (n.attributeIds?.length) await tx.$queryRaw`SELECT 1 FROM filter_values WHERE id = ANY(${n.attributeIds}::uuid[]) ORDER BY id FOR SHARE`
}

const USERS: Record<NamedList, (id: string) => Prisma.Sql> = {
  brand: (id) => Prisma.sql`SELECT id FROM products WHERE brand_id = ${id}::uuid`,
  color: (id) => Prisma.sql`SELECT product_id FROM product_variants WHERE color_id = ${id}::uuid`,
  filterValue: (id) => Prisma.sql`SELECT product_id FROM product_filter_values WHERE filter_value_id = ${id}::uuid`,
  category: (id) => Prisma.sql`SELECT pc.product_id FROM product_categories pc JOIN categories c ON c.id = pc.category_id WHERE ${id}::uuid IN (c.id, c.parent_id)`,
}
/** After a rename, in its transaction. The version of the products does not rise: nobody's open form becomes stale. */
export const renewUsersOf = (tx: Tx, list: NamedList, id: string) => renew(tx, USERS[list](id))
export const renewSearch = (tx: Tx, productId: string) => renew(tx, Prisma.sql`SELECT ${productId}::uuid`)
/** In portions, so that no lock is held for long and no number of goods is too many. */
export async function renewAll(db: PrismaService): Promise<number> {
  for (let done = 0, last = '00000000-0000-0000-0000-000000000000'; ;) {
    const ids = (await db.$queryRaw<{ id: string }[]>`SELECT id FROM products WHERE id > ${last}::uuid ORDER BY id LIMIT 500`).map((r) => r.id)
    if (!ids.length) return done
    done += await db.change((tx) => renew(tx, Prisma.sql`SELECT unnest(${ids}::uuid[])`)); last = ids.at(-1)!
  }
}

interface Row { id: string; name: string; parts: (string | null)[]; oldName: string; oldText: string }
/** How many texts were not up to date. */
async function renew(tx: Tx, which: Prisma.Sql): Promise<number> {
  const ids = (await tx.$queryRaw<{ id: string }[]>`SELECT id FROM products WHERE id IN (${which}) ORDER BY id FOR UPDATE`).map((r) => r.id)
  if (!ids.length) return 0
  // A statement of its own: only what is read after the lock is true. Colours count while one variant in them is for sale; hidden categories do not, because the shop does not know them.
  const rows = await tx.$queryRaw<Row[]>`
    SELECT p.id, p.name, p.search_name AS "oldName", p.search_text AS "oldText", ARRAY[p.name, p.subtitle, p.search_extra, (SELECT name FROM brands WHERE id = p.brand_id)]
      || ARRAY(SELECT x FROM product_categories pc JOIN categories c ON c.id = pc.category_id LEFT JOIN categories up ON up.id = c.parent_id CROSS JOIN LATERAL unnest(ARRAY[c.name, up.name]) x WHERE pc.product_id = p.id AND c.is_visible AND up.is_visible IS NOT FALSE ORDER BY x)
      || ARRAY(SELECT f.label FROM product_filter_values pf JOIN filter_values f ON f.id = pf.filter_value_id WHERE pf.product_id = p.id ORDER BY f.label)
      || ARRAY(SELECT DISTINCT c.name FROM product_variants v JOIN colors c ON c.id = v.color_id WHERE v.product_id = p.id AND v.is_active ORDER BY c.name) AS parts
    FROM products p WHERE p.id = ANY(${ids}::uuid[])`
  const changed = rows.map((r) => ({ ...r, newName: searchable([r.name]), newText: searchable(r.parts) })).filter((r) => r.newName !== r.oldName || r.newText !== r.oldText)
  if (changed.length) await tx.$executeRaw`UPDATE products p SET search_name = n.name, search_text = n.text FROM unnest(${changed.map((r) => r.id)}::uuid[], ${changed.map((r) => r.newName)}::text[], ${changed.map((r) => r.newText)}::text[]) n(id, name, text) WHERE p.id = n.id`
  return changed.length
}
