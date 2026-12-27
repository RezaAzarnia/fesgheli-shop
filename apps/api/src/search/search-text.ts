import { Prisma } from '../generated/prisma/client.js'
import { searchable, wordsOf } from './fold.js'

type Tx = Prisma.TransactionClient
/** Lists whose names are part of the text of the products. */
export type NamedList = 'brand' | 'color' | 'filterValue' | 'category'

/** "p" is the product. Nothing when the question holds no letter and no digit. */
export const asked = (question: string | undefined): Prisma.Sql[] => { const w = wordsOf(question ?? ''); return w.length ? [Prisma.sql`p.search_text LIKE ALL (${w}::text[])`] : [] }
export const inTheName = (question: string | undefined): Prisma.Sql => Prisma.sql`p.search_name LIKE ALL (${wordsOf(question ?? '')}::text[])`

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
export const renewAll = (tx: Tx) => renew(tx, Prisma.sql`SELECT id FROM products`)

interface Row { id: string; name: string; parts: (string | null)[]; oldName: string; oldText: string }
/** How many texts were not up to date. */
async function renew(tx: Tx, which: Prisma.Sql): Promise<number> {
  const ids = (await tx.$queryRaw<{ id: string }[]>`SELECT id FROM products WHERE id IN (${which}) ORDER BY id FOR UPDATE`).map((r) => r.id)
  if (!ids.length) return 0
  // A statement of its own: only what is read after the lock is true. Colours count while one variant in them is for sale; a code always finds its goods.
  const rows = await tx.$queryRaw<Row[]>`
    SELECT p.id, p.name, p.search_name AS "oldName", p.search_text AS "oldText", ARRAY[p.name, p.subtitle, p.search_extra, (SELECT name FROM brands WHERE id = p.brand_id)]
      || ARRAY(SELECT x FROM product_categories pc JOIN categories c ON c.id = pc.category_id LEFT JOIN categories up ON up.id = c.parent_id CROSS JOIN LATERAL unnest(ARRAY[c.name, up.name]) x WHERE pc.product_id = p.id ORDER BY x)
      || ARRAY(SELECT f.label FROM product_filter_values pf JOIN filter_values f ON f.id = pf.filter_value_id WHERE pf.product_id = p.id ORDER BY f.label)
      || ARRAY(SELECT DISTINCT c.name FROM product_variants v JOIN colors c ON c.id = v.color_id WHERE v.product_id = p.id AND v.is_active ORDER BY c.name)
      || ARRAY(SELECT x FROM product_variants v CROSS JOIN LATERAL unnest(ARRAY[v.sku, v.barcode]) x WHERE v.product_id = p.id AND x IS NOT NULL ORDER BY x) AS parts
    FROM products p WHERE p.id = ANY(${ids}::uuid[])`
  const changed = rows.map((r) => ({ ...r, newName: searchable([r.name]), newText: searchable(r.parts) })).filter((r) => r.newName !== r.oldName || r.newText !== r.oldText)
  if (changed.length) await tx.$executeRaw`UPDATE products p SET search_name = n.name, search_text = n.text FROM unnest(${changed.map((r) => r.id)}::uuid[], ${changed.map((r) => r.newName)}::text[], ${changed.map((r) => r.newText)}::text[]) n(id, name, text) WHERE p.id = n.id`
  return changed.length
}
