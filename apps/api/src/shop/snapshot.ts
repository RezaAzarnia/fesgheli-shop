import { Injectable, Logger } from '@nestjs/common'
import { ShopDb } from './shop-db.js'
import { AGES } from './filters.js'

/** ADR 0014. Older than this it is never used. Half of it: a new one is fetched while the old one still answers. */
export const MAX_AGE_MS = 30_000
const RENEW_MS = 15_000
/** After a failure nobody asks again for this long, and twice as long after each further one: a database in trouble must not get one more question from every visitor. */
const PAUSE_MS = 3_000
const LONGEST_PAUSE_MS = 300_000
/** Far more than the shop will have. Beyond it the counts are left out, and the log says so, instead of the memory growing on. */
export const MAX_PRODUCTS = 50_000
export const CUT = 1, AVAILABLE = 2

/** Each name once; everywhere else its place in the list. */
class Names { readonly list: string[] = []; private readonly places = new Map<string, number>(); place(s: string) { let n = this.places.get(s); if (n === undefined) { n = this.list.push(s) - 1; this.places.set(s, n) } return n } find(s: string) { return this.places.get(s) ?? -1 } }
type Raw = [number, string | null, string | null, string[], string[], [number, number, string, string, number | null, number | null][]]
interface Lists { goods: Raw[]; categories: [string, string, number][]; brands: [string, string][]; attributes: [string, string, string, number][]; sizes: [string, number][]; colors: [string, string, number][] }

/** Published goods with a variant for sale, and of them only what a filter asks for. Plain numbers in a row: 25,000 variants are about half a megabyte. */
export interface Snapshot {
  at: number; numbers: Int32Array; genders: Uint8Array; brands: Int32Array
  /** ages: which of the listed ranges it fits. from and to: its own range, both 0 when unknown, and then it fits none.
   *  The categories of product i stand from categoryStart[i] to categoryStart[i + 1]; the others likewise. */
  categoryStart: Int32Array; categories: Int32Array; attributeStart: Int32Array; attributes: Int32Array; variantStart: Int32Array
  prices: Float64Array; flags: Uint8Array; ages: Uint8Array; from: Int16Array; to: Int16Array; sizes: Int32Array; colors: Int32Array
  names: { categories: Names; brands: Names; attributes: Names; sizes: Names; colors: Names }; lists: Omit<Lists, 'goods'>
}
/** Not -1: that is what a customer gets who asks for a brand that does not exist. */
const NO_BRAND = -2
export const GENDER = { GIRLS: 1, BOYS: 2, UNISEX: 3 } as const
const SPANS = AGES.map((a) => a.split('-').map(Number) as [number, number])

export function build(l: Lists, at: number): Snapshot {
  const n = l.goods.length, many = (of: (g: Raw) => number) => l.goods.reduce((sum, g) => sum + of(g), 0), v = many((g) => g[5].length), names = { categories: new Names(), brands: new Names(), attributes: new Names(), sizes: new Names(), colors: new Names() }
  const s: Snapshot = {
    at, numbers: new Int32Array(n), genders: new Uint8Array(n), brands: new Int32Array(n), categoryStart: new Int32Array(n + 1), categories: new Int32Array(many((g) => g[3].length)), attributeStart: new Int32Array(n + 1), attributes: new Int32Array(many((g) => g[4].length)), variantStart: new Int32Array(n + 1),
    prices: new Float64Array(v), flags: new Uint8Array(v), ages: new Uint8Array(v), from: new Int16Array(v), to: new Int16Array(v), sizes: new Int32Array(v), colors: new Int32Array(v), names, lists: { categories: l.categories, brands: l.brands, attributes: l.attributes, sizes: l.sizes, colors: l.colors },
  }
  let c = 0, a = 0, k = 0
  for (const [i, [number, gender, brand, categories, attributes, variants]] of l.goods.entries()) {
    s.numbers[i] = number; s.genders[i] = gender ? GENDER[gender as keyof typeof GENDER] : 0; s.brands[i] = brand === null ? NO_BRAND : names.brands.place(brand)
    for (const x of categories) s.categories[c++] = names.categories.place(x)
    for (const x of attributes) s.attributes[a++] = names.attributes.place(x)
    for (const [price, flags, size, color, min, max] of variants) { s.prices[k] = price; s.flags[k] = flags; s.sizes[k] = names.sizes.place(size); s.colors[k] = names.colors.place(color); if (min !== null && max !== null) { s.from[k] = min; s.to[k] = max; for (const [bit, [from, to]] of SPANS.entries()) if (min < to && max > from) s.ages[k]! |= 1 << bit } k++ }
    s.categoryStart[i + 1] = c; s.attributeStart[i + 1] = a; s.variantStart[i + 1] = k
  }
  return s
}

@Injectable()
export class CatalogueSnapshot {
  private readonly log = new Logger('Shop')
  private now: Snapshot | undefined
  private coming: Promise<Snapshot | null> | undefined
  private notBefore = -Infinity
  private failures = 0
  constructor(private readonly db: ShopDb) {}

  /** null: there is none that is young enough, and none can be had now. However many ask at the same time, the database is asked once. */
  async get(): Promise<Snapshot | null> {
    const age = this.now ? performance.now() - this.now.at : Infinity
    if (age < RENEW_MS) return this.now!
    const next = this.renew()
    return age < MAX_AGE_MS ? this.now! : next
  }

  private renew(): Promise<Snapshot | null> {
    if (this.coming) return this.coming
    if (performance.now() < this.notBefore) return Promise.resolve(null)
    return (this.coming = this.load().catch((err: unknown) => { this.notBefore = performance.now() + Math.min(PAUSE_MS * 2 ** this.failures++, LONGEST_PAUSE_MS); this.log.error({ err }, 'the counts of the filters cannot be renewed'); return null }).finally(() => { this.coming = undefined }))
  }

  /** One statement, so everything in it is of the same moment; its age counts from before the question. As text, which is far cheaper than 25,000 rows. */
  private async load(): Promise<Snapshot> {
    const at = performance.now(), [r] = await this.db.$queryRaw<{ all: string; count: number }[]>`
      WITH v AS MATERIALIZED (SELECT v.product_id, json_agg(json_build_array(v.price_irr, (v.compare_at_irr IS NOT NULL)::int + CASE WHEN s.on_hand > s.reserved THEN 2 ELSE 0 END, z.label, c.family, z.min_age_months, z.max_age_months)) AS list
          FROM product_variants v JOIN products p ON p.id = v.product_id AND p.status = 'PUBLISHED' JOIN sizes z ON z.id = v.size_id JOIN colors c ON c.id = v.color_id JOIN stock_levels s ON s.variant_id = v.id WHERE v.is_active GROUP BY v.product_id LIMIT ${MAX_PRODUCTS + 1}),
        k AS MATERIALIZED (SELECT c.id, c.slug, c.name, c.sort_order, c.parent_id, c.is_visible AND up.is_visible IS NOT FALSE AS open FROM categories c LEFT JOIN categories up ON up.id = c.parent_id),
        pk AS MATERIALIZED (SELECT pc.product_id, array_agg(DISTINCT x.slug) AS list FROM product_categories pc JOIN k own ON own.id = pc.category_id JOIN k x ON x.id IN (own.id, own.parent_id) AND x.open GROUP BY pc.product_id),
        pf AS MATERIALIZED (SELECT f.product_id, array_agg(a.group_code || ':' || a.code) AS list FROM product_filter_values f JOIN filter_values a ON a.id = f.filter_value_id GROUP BY f.product_id)
      SELECT (SELECT count(*)::int FROM v) AS count, CASE WHEN (SELECT count(*) FROM v) <= ${MAX_PRODUCTS} THEN json_build_object(
        'goods', (SELECT coalesce(json_agg(json_build_array(p.number, p.gender, b.slug, coalesce(pk.list, '{}'), coalesce(pf.list, '{}'), v.list)), '[]') FROM v JOIN products p ON p.id = v.product_id LEFT JOIN brands b ON b.id = p.brand_id LEFT JOIN pk ON pk.product_id = p.id LEFT JOIN pf ON pf.product_id = p.id),
        'categories', (SELECT coalesce(json_agg(json_build_array(slug, name, sort_order) ORDER BY sort_order, slug), '[]') FROM k WHERE open),
        'brands', (SELECT coalesce(json_agg(json_build_array(slug, name)), '[]') FROM brands),
        'attributes', (SELECT coalesce(json_agg(json_build_array(group_code, code, label, sort_order) ORDER BY sort_order, code), '[]') FROM filter_values),
        'sizes', (SELECT coalesce(json_agg(json_build_array(label, place) ORDER BY place, label), '[]') FROM (SELECT label, min(sort_order) AS place FROM sizes GROUP BY label) x),
        'colors', (SELECT coalesce(json_agg(json_build_array(family, hex, sort_order) ORDER BY sort_order, family), '[]') FROM (SELECT DISTINCT ON (family) family, hex, sort_order FROM colors ORDER BY family, sort_order, code) x))::text ELSE '' END AS all`
    if (!r || r.count > MAX_PRODUCTS) throw new Error(`more than ${MAX_PRODUCTS} products: the counts need another way (ADR 0014)`)
    this.failures = 0
    return (this.now = build(JSON.parse(r.all) as Lists, at))
  }
}
