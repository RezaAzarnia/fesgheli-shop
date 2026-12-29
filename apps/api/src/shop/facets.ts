import { AGES } from './filters.js'
import type { FacetsDto, ShopQueryDto } from './shop.dto.js'
import { AVAILABLE, CUT, GENDER, type Snapshot } from './snapshot.js'

const GROUPS = ['FABRIC', 'SEASON', 'OCCASION'] as const
/** Which wish something fails. ALL: none. MANY: more than one, so that no single choice would bring it back. */
const ALL = 0, MANY = -1, CATEGORY = 1, BRAND = 2, SEX = 3, GROUP = 4, AGE = 1, SIZE = 2, COLOR = 3, PRICE = 4, STOCK = 5, DISCOUNT = 6

/**
 * What every single choice would give. A choice is counted with all other wishes as they are but without those of its own kind, so that a
 * customer who chose red still sees how many are blue. The same rules as in filters.ts, which finds the goods themselves; a test compares
 * both with a third calculation. "only": the numbers of the products that a search or a collection leaves over.
 */
export function countFacets(s: Snapshot, q: ShopQueryDto, only: Set<number> | null): FacetsDto {
  const places = (asked: string[] | undefined, find: (x: string) => number) => (asked?.length ? new Set(asked.map(find)) : null), n = s.names
  const categories = places(q.category, (x) => n.categories.find(x)), brands = places(q.brand, (x) => n.brands.find(x)), sizes = places(q.size, (x) => n.sizes.find(x)), colors = places(q.color, (x) => n.colors.find(x)), gender = q.gender ? GENDER[q.gender] : 0
  const groups = GROUPS.map((g) => places(q.attribute?.filter((a) => a.startsWith(`${g}:`)), (x) => n.attributes.find(x))), groupOf = n.attributes.list.map((a) => GROUPS.findIndex((g) => a.startsWith(`${g}:`)))
  const ages = q.age?.length ? q.age.map((a) => a.split('-').map(Number) as [number, number]) : null, min = Number(q.minPriceIrr ?? 0), max = Number(q.maxPriceIrr ?? Infinity)
  const count = { categories: new Int32Array(n.categories.list.length), brands: new Int32Array(n.brands.list.length), genders: new Int32Array(4), attributes: new Int32Array(n.attributes.list.length), ages: new Int32Array(AGES.length), sizes: new Int32Array(n.sizes.list.length), colors: new Int32Array(n.colors.list.length) }
  const sizeSeen = new Int32Array(n.sizes.list.length).fill(-1), colorSeen = new Int32Array(n.colors.list.length).fill(-1); let inStock = 0, discount = 0, lowest = Infinity, highest = -Infinity
  const among = (wanted: Set<number>, list: Int32Array, from: number, to: number) => { for (let i = from; i < to; i++) if (wanted.has(list[i]!)) return true; return false }

  for (let p = 0; p < s.numbers.length; p++) {
    if (only && !only.has(s.numbers[p]!)) continue
    let fails = ALL; const fail = (wish: number) => { fails = fails === ALL ? wish : MANY }
    if (categories && !among(categories, s.categories, s.categoryStart[p]!, s.categoryStart[p + 1]!)) fail(CATEGORY)
    if (brands && !brands.has(s.brands[p]!)) fail(BRAND)
    if (gender && s.genders[p] !== gender && s.genders[p] !== GENDER.UNISEX) fail(SEX)
    for (let g = 0; g < 3; g++) if (groups[g] && !among(groups[g]!, s.attributes, s.attributeStart[p]!, s.attributeStart[p + 1]!)) fail(GROUP + g)
    if (fails === MANY) continue

    let fits = false, stock = false, cut = false, ageBits = 0
    for (let v = s.variantStart[p]!; v < s.variantStart[p + 1]!; v++) {
      const price = s.prices[v]!, flags = s.flags[v]!; let f = ALL
      if (ages && !ages.some(([from, to]) => s.from[v]! < to && s.to[v]! > from)) f = AGE
      if (sizes && !sizes.has(s.sizes[v]!)) f = f === ALL ? SIZE : MANY
      if (colors && !colors.has(s.colors[v]!)) f = f === ALL ? COLOR : MANY
      if (price < min || price > max) f = f === ALL ? PRICE : MANY
      if (q.inStock && !(flags & AVAILABLE)) f = f === ALL ? STOCK : MANY
      if (q.discount && !(flags & CUT)) f = f === ALL ? DISCOUNT : MANY
      if (f === MANY) continue
      if (f === ALL) fits = true
      if (fails !== ALL) continue
      if (f === ALL || f === AGE) ageBits |= s.ages[v]!
      if (f === ALL || f === SIZE) { const z = s.sizes[v]!; if (sizeSeen[z] !== p) { sizeSeen[z] = p; count.sizes[z]!++ } }
      if (f === ALL || f === COLOR) { const c = s.colors[v]!; if (colorSeen[c] !== p) { colorSeen[c] = p; count.colors[c]!++ } }
      if (f === ALL || f === PRICE) { if (price < lowest) lowest = price; if (price > highest) highest = price }
      if ((f === ALL || f === STOCK) && flags & AVAILABLE) stock = true
      if ((f === ALL || f === DISCOUNT) && flags & CUT) cut = true
    }
    if (stock) inStock++
    if (cut) discount++
    for (let i = 0; ageBits; i++, ageBits >>= 1) if (ageBits & 1) count.ages[i]!++
    if (!fits) continue
    if (fails === ALL || fails === CATEGORY) for (let i = s.categoryStart[p]!; i < s.categoryStart[p + 1]!; i++) count.categories[s.categories[i]!]!++
    if ((fails === ALL || fails === BRAND) && s.brands[p]! >= 0) count.brands[s.brands[p]!]!++
    if (fails === ALL || fails === SEX) count.genders[s.genders[p]!]!++
    for (let i = s.attributeStart[p]!; i < s.attributeStart[p + 1]!; i++) { const a = s.attributes[i]!; if (fails === ALL || fails === GROUP + groupOf[a]!) count.attributes[a]!++ }
  }

  const of = (counts: Int32Array, place: number) => (place < 0 ? 0 : counts[place]!), some = <T extends { count: number }>(list: T[]) => list.filter((x) => x.count), both = count.genders[GENDER.UNISEX]!, l = s.lists
  return {
    categories: some(l.categories.map(([slug, name]) => ({ slug, name, count: of(count.categories, n.categories.find(slug)) }))), brands: some(l.brands.map(([slug, name]) => ({ slug, name, count: of(count.brands, n.brands.find(slug)) }))).sort((a, b) => a.name.localeCompare(b.name, 'fa')),
    genders: some((['GIRLS', 'BOYS', 'UNISEX'] as const).map((g) => ({ gender: g, count: g === 'UNISEX' ? both : count.genders[GENDER[g]]! + both }))), ages: some(AGES.map((age, i) => ({ age, count: count.ages[i]! }))),
    sizes: some(l.sizes.map(([label]) => ({ label, count: of(count.sizes, n.sizes.find(label)) }))), colors: some(l.colors.map(([family, hex]) => ({ family, hex, count: of(count.colors, n.colors.find(family)) }))),
    attributes: some(l.attributes.map(([group, code, label]) => ({ group, code, label, count: of(count.attributes, n.attributes.find(`${group}:${code}`)) }))),
    inStock, discount, minPriceIrr: lowest === Infinity ? null : String(lowest), maxPriceIrr: highest === -Infinity ? null : String(highest),
  }
}
