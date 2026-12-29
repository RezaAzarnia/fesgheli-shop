import { randomBytes, randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { renewAll, renewSearch, renewUsersOf } from '../../src/search/search-text.js'
import { AGES } from '../../src/shop/filters.js'
import { ShopDb } from '../../src/shop/shop-db.js'
import { CatalogueSnapshot } from '../../src/shop/snapshot.js'
import { asApp } from '../helpers/app.js'
import { type Client, World } from '../helpers/auth.js'

const A = '/admin', uid = () => randomBytes(4).toString('hex'), up = () => uid().slice(0, 6).toUpperCase(), COST = 7654320n
let w: World, me: Client, anyone: Client
interface Id { id: string }
const make = async (path: string, body: object) => { const r = await me.post(A + path, body); expect(r.status, r.text).toBe(201); return r.body }
const get = async (path: string) => { const r = await anyone.get(path); expect(r.status, `${path} ${r.text}`).toBe(200); return r.body }
const ask = (q: Record<string, string | string[] | undefined>) => `/products?${new URLSearchParams(Object.entries(q).flatMap(([k, v]) => (v === undefined ? [] : [v].flat().map((x) => [k, x] as [string, string]))))}`
const slugs = async (q: Record<string, string | string[] | undefined>): Promise<string[]> => (await get(ask(q))).items.map((i: { slug: string }) => i.slug)

/** Everything in one unusual word, so that goods of other test files, which run at the same time, are never among the answers. */
const WORD = `zq${uid()}`
type Color = Id & { name: string; family: string; code: string }
type Size = Id & { label: string; min: number | null; max: number | null; system: string }
interface V { color: Color; size: Size; price: number; former: number | null; onHand: number; active: boolean }
interface G { slug: string; name: string; gender: string | null; brand: string | null; categories: (Id & { slug: string; parent: string | null })[]; attributes: (Id & { group: string; code: string })[]; variants: V[]; at: Date; status: string }
let colors: Color[], sizes: Size[], cats: G['categories'], attrs: G['attributes'], brands: (Id & { slug: string; name: string })[], system: string
const at = (n: number) => new Date(Date.UTC(2026, 0, 1) + n * 60_000)
const good = (o: Partial<G> = {}): G => ({ slug: `z-${uid()}`, name: `رامپر ${WORD}`, gender: null, brand: null, categories: [cats[0]!], attributes: [], variants: [{ color: colors[0]!, size: sizes[0]!, price: 1000, former: null, onHand: 10, active: true }], at: at(0), status: 'PUBLISHED', ...o })
/** Writes them directly: publishing and stock have tests of their own. */
async function put(g: G): Promise<Id & { variants: Id[] }> {
  return w.db.$transaction(async (tx) => {
    const p = await tx.product.create({ data: { slug: g.slug, name: g.name, gender: g.gender, brandId: g.brand, sizeSystemId: system }, select: { id: true } })
    await tx.productCategory.createMany({ data: g.categories.map((c) => ({ productId: p.id, categoryId: c.id })) }); await tx.productFilterValue.createMany({ data: g.attributes.map((a) => ({ productId: p.id, filterValueId: a.id })) })
    const m = await tx.mediaAsset.create({ data: { status: 'READY', mime: 'image/webp', bytes: 1, width: 800, height: 1000, widths: [320, 640] } }); await tx.productMedia.create({ data: { productId: p.id, mediaId: m.id, sortOrder: 0 } })
    const vs = await tx.productVariant.createManyAndReturn({ data: g.variants.map((v) => ({ productId: p.id, colorId: v.color.id, sizeId: v.size.id, sizeSystemId: system, sku: `SKU-${uid()}-${uid()}`.toUpperCase(), priceIrr: BigInt(v.price), compareAtIrr: v.former === null ? null : BigInt(v.former), costIrr: COST, isActive: v.active })), select: { id: true } })
    for (const [i, v] of g.variants.entries()) if (v.onHand) await tx.$executeRaw`INSERT INTO inventory_movements (variant_id, delta, reason, operation_id) VALUES (${vs[i]!.id}::uuid, ${v.onHand}, 'INITIAL', ${randomUUID()}::uuid)`
    await tx.product.update({ where: { id: p.id }, data: { primaryCategoryId: g.categories[0]!.id, status: g.status, publishedAt: g.at } }); await renewSearch(tx, p.id)
    return { id: p.id, variants: vs }
  })
}

beforeAll(async () => {
  w = await World.start({ MEDIA_ROOT: join(tmpdir(), 'nothing-is-read-here') }); me = (await w.staff('catalog')).client; anyone = w.shop()
  system = (await make('/size-systems', { name: `نظام ${uid()}`, kind: 'AGE' })).id; sizes = []; colors = []; cats = []; attrs = []; brands = []
  for (const [code, min, max] of [['0003', 0, 3], ['0306', 3, 6], ['0612', 6, 12], ['F', null, null]] as const) { const label = `${code} ${WORD}`; sizes.push({ ...(await make(`/size-systems/${system}/sizes`, { code, label, minAgeMonths: min, maxAgeMonths: max })), label, min, max, system }) }
  for (const family of ['قرمز', 'قرمز', 'آبی']) { const code = up(), name = `رنگ ${uid()}`; colors.push({ ...(await make('/colors', { code, name, hex: '#aabbcc', family: `${family} ${WORD}` })), code, name }) }
  const cat = async (parent: string | null, o = {}) => { const slug = `z-${uid()}`; const c = await make('/categories', { slug, name: `دسته ${uid()}`, parentId: parent, ...o }); cats.push({ id: c.id, slug, parent: parent && cats.find((x) => x.id === parent)!.slug }) }
  await cat(null); await cat(cats[0]!.id); await cat(cats[0]!.id); await cat(null)
  for (const group of ['FABRIC', 'FABRIC', 'SEASON', 'OCCASION']) { const code = `z-${uid()}`; attrs.push({ ...(await make('/attributes', { group, code, label: `ویژگی ${uid()}` })), group, code }) }
  for (let i = 0; i < 2; i++) { const slug = `z-${uid()}`, name = `برند ${uid()}`; brands.push({ ...(await make('/brands', { slug, name })), slug, name }) }
}, 60_000)
afterAll(() => w.app.close())

describe('filters', () => {
  const pick = <T>(l: T[]) => l[Math.floor(Math.random() * l.length)]!, some = <T>(l: T[], chance = 0.4) => l.filter(() => Math.random() < chance)
  it('A-09: colour, size, price and stock must be true for one and the same variant', async () => {
    const q = `${WORD} یکتا`, g = good({ name: `${q}`, variants: [{ color: colors[0]!, size: sizes[2]!, price: 1000, former: null, onHand: 5, active: true }, { color: colors[2]!, size: sizes[0]!, price: 9000, former: 10_000, onHand: 0, active: true }, { color: colors[0]!, size: sizes[0]!, price: 1000, former: null, onHand: 5, active: false }] })
    await put(g); const red = colors[0]!.family, blue = colors[2]!.family
    for (const [o, yes] of [[{ color: red }, 1], [{ size: sizes[0]!.label }, 1], [{ color: red, size: sizes[0]!.label }, 0], [{ color: red, minPriceIrr: '5000' }, 0], [{ color: blue, inStock: 'true' }, 0], [{ size: sizes[2]!.label, inStock: 'true' }, 1], [{ color: red, discount: 'true' }, 0], [{ color: red, age: '0-3' }, 0], [{ color: [red, blue], age: ['0-3', '3-6'] }, 1], [{ age: '3-6' }, 0]] as const) expect(await slugs({ q, ...(o as object) }), JSON.stringify(o)).toHaveLength(yes)
    expect((await get(ask({ q, color: blue }))).items[0]).toMatchObject({ priceIrr: '9000', compareAtIrr: '10000', severalPrices: false, stock: 'OUT' }); expect((await get(ask({ q }))).items[0]).toMatchObject({ priceIrr: '1000', compareAtIrr: null, severalPrices: true, stock: 'IN_STOCK' })
  })
  it('agrees with a plain calculation, for 80 random goods and 60 random questions, in the list, the order, the pages and every count', async () => {
    const q = `${WORD} تصادفی`, all: G[] = []
    for (let i = 0; i < 80; i++) {
      const pairs = colors.flatMap((color) => sizes.map((size) => ({ color, size }))), variants = some(pairs, 0.3).map((x) => { const price = (1 + Math.floor(Math.random() * 9)) * 1000; return { ...x, price, former: Math.random() < 0.3 ? price + 2000 : null, onHand: pick([0, 2, 50]), active: Math.random() < 0.85 } })
      const parts = some(cats); all.push(good({ name: q, gender: pick([null, 'GIRLS', 'BOYS', 'UNISEX']), brand: pick([null, brands[0]!.id, brands[1]!.id]), categories: parts.length ? parts : [cats[3]!], attributes: some(attrs), variants, at: at(i), status: Math.random() < 0.1 ? 'DRAFT' : 'PUBLISHED' }))
    }
    for (const g of all) await put(g)
    Object.assign(w.app.get(CatalogueSnapshot), { now: undefined }) // the counts may be 30 seconds old: shop-counts.test.ts
    const shown = all.filter((g) => g.status === 'PUBLISHED')
    type Q = { category?: string[]; brand?: string[]; gender?: string; age?: string[]; size?: string[]; color?: string[]; attribute?: string[]; minPriceIrr?: string; maxPriceIrr?: string; inStock?: string; discount?: string }
    const hits = (f: Q) => shown.flatMap((g) => {
      const span = (a: string) => a.split('-').map(Number) as [number, number]
      if (f.gender && !(g.gender === f.gender || (g.gender === 'UNISEX'))) return []
      if (f.brand?.length && !f.brand.includes(brands.find((b) => b.id === g.brand)?.slug ?? '')) return []
      if (f.category?.length && !g.categories.some((c) => f.category!.includes(c.slug) || f.category!.includes(c.parent ?? ''))) return []
      for (const group of ['FABRIC', 'SEASON', 'OCCASION']) { const want = f.attribute?.filter((a) => a.startsWith(group)) ?? []; if (want.length && !g.attributes.some((a) => want.includes(`${a.group}:${a.code}`))) return [] }
      const vs = g.variants.filter((v) => v.active && (!f.color?.length || f.color.includes(v.color.family)) && (!f.size?.length || f.size.includes(v.size.label)) && (!f.inStock || v.onHand > 0) && (!f.discount || v.former) && v.price >= Number(f.minPriceIrr ?? 0) && v.price <= Number(f.maxPriceIrr ?? 1e9)
        && (!f.age?.length || f.age.some((a) => v.size.min !== null && v.size.min < span(a)[1] && v.size.max! > span(a)[0])))
      const first = [...vs].sort((a, b) => a.price - b.price || (b.former ?? 0) - (a.former ?? 0))[0]; return first ? [{ g, vs, price: first.price, former: first.former, cut: first.former ? 1 - first.price / first.former : -1 }] : []
    })
    for (let i = 0; i < 60; i++) {
      const few = <T>(l: T[]) => { const x = Math.random() < 0.3 ? some(l) : []; return x.length ? x : undefined }, bit = () => (Math.random() < 0.2 ? 'true' : undefined)
      const f = JSON.parse(JSON.stringify({ category: few(cats.map((c) => c.slug)), brand: few([...brands.map((b) => b.slug), 'no-such-brand']), gender: Math.random() < 0.2 ? pick(['GIRLS', 'BOYS', 'UNISEX']) : undefined, age: few([...AGES.slice(0, 4), '2-7', '9-9']), size: few(sizes.map((s) => s.label)), color: few([...new Set(colors.map((c) => c.family))]), attribute: few(attrs.map((a) => `${a.group}:${a.code}`)), minPriceIrr: Math.random() < 0.2 ? '3000' : undefined, maxPriceIrr: Math.random() < 0.2 ? '7000' : undefined, inStock: bit(), discount: bit() })) as Q
      const sort = pick(['newest', 'cheap', 'expensive', 'discount'] as const), want = hits(f).sort((a, b) => (sort === 'cheap' ? a.price - b.price : sort === 'expensive' ? b.price - a.price : sort === 'discount' ? b.cut - a.cut : 0) || +b.g.at - +a.g.at), r = await get(ask({ q, sort, pageSize: '10', page: '2', facets: 'true', ...f })), why = JSON.stringify({ sort, f })
      expect(r.total, why).toBe(want.length); expect(r.items.map((x: { slug: string }) => x.slug), why).toEqual(want.slice(10, 20).map((x) => x.g.slug)); expect(r.items.map((x: { priceIrr: string; compareAtIrr: string | null; severalPrices: boolean; stock: string }) => [x.priceIrr, x.compareAtIrr, x.severalPrices, x.stock]), why).toEqual(want.slice(10, 20).map((x) => [String(x.price), x.former === null ? null : String(x.former), x.vs.some((v) => v.price !== x.price), x.vs.some((v) => v.onHand > 3) ? 'IN_STOCK' : x.vs.some((v) => v.onHand) ? 'LOW' : 'OUT']))
      const count = (o: Q) => hits({ ...f, ...o }).length, dict = (l: { count: number }[], key: (x: never) => string) => Object.fromEntries(l.map((x) => [key(x as never), x.count])), expected = <T extends string>(keys: T[], o: (k: T) => Q) => Object.fromEntries(keys.map((k) => [k, count(o(k))] as const).filter(([, n]) => n))
      expect(dict(r.facets.categories, (x: { slug: string }) => x.slug), why).toEqual(expected(cats.map((c) => c.slug), (k) => ({ category: [k] })))
      expect(dict(r.facets.brands, (x: { slug: string }) => x.slug), why).toEqual(expected(brands.map((b) => b.slug), (k) => ({ brand: [k] })))
      expect(dict(r.facets.genders, (x: { gender: string }) => x.gender), why).toEqual(expected(['GIRLS', 'BOYS', 'UNISEX'], (k) => ({ gender: k })))
      expect(dict(r.facets.ages, (x: { age: string }) => x.age), why).toEqual(expected([...AGES], (k) => ({ age: [k] })))
      expect(dict(r.facets.sizes, (x: { label: string }) => x.label), why).toEqual(expected(sizes.map((s) => s.label), (k) => ({ size: [k] })))
      expect(dict(r.facets.colors, (x: { family: string }) => x.family), why).toEqual(expected([...new Set(colors.map((c) => c.family))], (k) => ({ color: [k] })))
      expect(dict(r.facets.attributes, (x: { group: string; code: string }) => `${x.group}:${x.code}`), why).toEqual(expected(attrs.map((a) => `${a.group}:${a.code}`), (k) => ({ attribute: [...(f.attribute ?? []).filter((a) => a.split(':')[0] !== k.split(':')[0]), k] })))
      expect([r.facets.inStock, r.facets.discount], why).toEqual([count({ inStock: 'true' }), count({ discount: 'true' })])
      const { minPriceIrr: _a, maxPriceIrr: _b, ...free } = f, prices = hits(free).flatMap((x) => x.vs.map((v) => v.price)); expect([r.facets.minPriceIrr, r.facets.maxPriceIrr], why).toEqual(prices.length ? [String(Math.min(...prices)), String(Math.max(...prices))] : [null, null])
    }
    expect((await get(ask({ q, page: '900' })))).toMatchObject({ items: [], total: hits({}).length, facets: null })
  }, 90_000)
  it('refuses what is not a filter, and too many of them', async () => {
    for (const q of ['x=1', 'sort=cost', 'pageSize=49', 'page=0', 'page=1001', 'age=3', 'attribute=COLOR:x', 'minPriceIrr=-1', 'gender=MEN', 'inStock=1', `q=${'x'.repeat(81)}`, 'q=a&q=b', 'collection=a&collection=b', Array.from({ length: 21 }, (_, i) => `size=${i}`).join('&'), 'size[a]=1', `category=${encodeURIComponent("' OR 1=1--")}`]) { const r = await anyone.get(`/products?${q}`); expect(r.status, q).toBe(422) }
    for (const q of [`size=${encodeURIComponent("40' OR '1'='1")}`, 'category=nothing-like-this', 'collection=nothing-like-this', 'brand=none', `q=${encodeURIComponent('%')}${WORD}x`]) expect((await get(`/products?${q}`)).total, q).toBe(0)
  })
})

describe('search', () => {
  it('A-08: Arabic letters, digits, marks and half-spaces make no difference', async () => {
    const g = good({ name: `نیم‌تنه‌ی آبی ${WORD} ۹۸۷۶۵۴۳` }); await put(g)
    for (const q of ['نیم‌تنه', 'نیم تنه', 'نیمتنه', 'نيم‌تنه‌ي', 'ابی', 'آبي', 'آبیِ', '9876543 نیم', '۹۸۷۶۵۴۳', '٩٨٧٦٥٤٣', 'تنه نیم', '«نیم‌تنه»!']) expect(await slugs({ q: `${WORD} ${q}` }), q).toEqual([g.slug])
    expect(await slugs({ q: `${WORD} نیمه` })).toEqual([])
  })
  it('finds brand, category and its parent, colour, attribute, codes and other words; what is in the name comes first', async () => {
    const own = `y${uid()}`, a = good({ name: `شلوار ${own}`, brand: brands[0]!.id, categories: [cats[1]!], attributes: [attrs[0]!], at: at(1) }), b = good({ name: 'بلوز', at: at(2) }), ids = [await put(a), await put(b)]
    const p = (await me.get(`${A}/products/${ids[1]!.id}`)).body, r = await me.put(`${A}/products/${p.id}`, { ...Object.fromEntries(['name', 'slug', 'sizeSystemId', 'categoryIds', 'primaryCategoryId', 'attributeIds', 'specs', 'version'].map((k) => [k, p[k]])), searchExtra: `پیژامه ${own}` }); expect(r.status, r.text).toBe(200); expect(r.body.searchExtra).toBe(`پیژامه ${own}`); expect(r.body).not.toHaveProperty('searchText')
    expect(await slugs({ q: own })).toEqual([a.slug, b.slug]); expect(await slugs({ q: own, sort: 'newest' })).toEqual([b.slug, a.slug]); expect(await slugs({ q: `${own} پیژامه` })).toEqual([b.slug])
    const names = await w.db.category.findMany({ where: { id: { in: cats.slice(0, 2).map((c) => c.id) } } }), label = (await w.db.filterValue.findUniqueOrThrow({ where: { id: attrs[0]!.id } })).label, sku = (await w.db.productVariant.findFirstOrThrow({ where: { productId: ids[0]!.id } })).sku
    for (const q of [brands[0]!.name, colors[0]!.name, label, sku, sku.toLowerCase(), ...names.map((n) => n.name)]) expect(await slugs({ q: `${own} ${q}` }), q).toContain(a.slug)
    for (const none of ['', '?q=', '?q=!']) { const r = await me.get(`${A}/products${none}`); expect(r.status, r.text).toBe(200); expect(r.body.items.length).toBeGreaterThan(1) }
    const staff = (await me.get(`${A}/products?q=${encodeURIComponent(sku)}`)).body; expect(staff.items.map((x: Id) => x.id)).toEqual([ids[0]!.id])
    // Staff find a part of a code; a stranger cannot spell one out, nor find goods that are switched off.
    const part = sku.slice(0, -2); expect((await me.get(`${A}/products?q=${encodeURIComponent(part.replace(/-/g, ''))}`)).body.items.map((x: Id) => x.id)).toContain(ids[0]!.id); expect(await slugs({ q: part })).toEqual([]); expect(await slugs({ q: sku })).toEqual([a.slug])
    await w.db.productVariant.updateMany({ where: { sku }, data: { isActive: false } }); expect(await slugs({ q: sku })).toEqual([]); await w.db.productVariant.updateMany({ where: { sku }, data: { isActive: true } })
    expect((await (await w.staff('warehouse')).client.get(`${A}/inventory?q=${encodeURIComponent(own)}`)).body.total).toBe(2)
  })
  it.each([['brand', 'brands'], ['color', 'colors'], ['attribute', 'filter_values'], ['category', 'categories'], ['parent', 'categories']] as const)('a new link to a %s that is being renamed at this moment gets the new name', async (kind, table) => {
    const own = `n${uid()}`, slug = `z-${uid()}`, parent = kind === 'parent' ? (await make('/categories', { slug, name: `قدیم ${own}` })).id as string : null
    const [path, body] = ({ brand: ['/brands', { slug, name: `قدیم ${own}` }], color: ['/colors', { code: up(), name: `قدیم ${own}`, hex: '#112233', family: 'سبز' }], attribute: ['/attributes', { group: 'FABRIC', code: slug, label: `قدیم ${own}` }], category: ['/categories', { slug, name: `قدیم ${own}` }], parent: ['/categories', { slug: `z-${uid()}`, name: `زیر ${uid()}`, parentId: parent }] } as const)[kind], made = await make(path, body)
    const { id } = await put(good({ status: 'DRAFT' })), p = (await me.get(`${A}/products/${id}`)).body, base = Object.fromEntries(['name', 'slug', 'brandId', 'sizeSystemId', 'categoryIds', 'primaryCategoryId', 'attributeIds', 'specs', 'version'].map((k) => [k, p[k]])), rename = parent ?? made.id as string
    // Exactly what a rename does: it changes the name, writes it into the goods that use it now, and has not ended yet.
    let save: Promise<{ status: number; text: string }> | undefined
    await w.db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`UPDATE ${table} SET ${kind === 'attribute' ? 'label' : 'name'} = $1 WHERE id = $2::uuid`, `تازه ${own}`, rename); await renewUsersOf(tx, kind === 'attribute' ? 'filterValue' : kind === 'parent' ? 'category' : kind, rename)
      save = kind === 'color' ? me.post(`${A}/products/${id}/variants`, { colorIds: [made.id], sizeIds: [sizes[0]!.id], priceIrr: '1000' }) : me.put(`${A}/products/${id}`, { ...base, ...(kind === 'brand' ? { brandId: made.id } : kind === 'attribute' ? { attributeIds: [made.id] } : { categoryIds: [...p.categoryIds, made.id] }) })
      save = save.then((r) => r); await new Promise((r) => setTimeout(r, 400)) // without the lock the save ends in this time, with the old name
    })
    const r = await save!; expect(r.status, r.text).toBe(kind === 'color' ? 201 : 200); const { searchText } = await w.db.product.findUniqueOrThrow({ where: { id } }); expect(searchText).toContain(`تازه ${own}`); expect(searchText).not.toContain(`قدیم ${own}`)
  })
  it('a hidden category is not found by its name, nor is what lies below it; shown again it is', async () => {
    const own = `h${uid()}`, top = await make('/categories', { slug: `z-${uid()}`, name: `بالا ${own}` }), sub = await make('/categories', { slug: `z-${uid()}`, name: `زیر ${own}`, parentId: top.id }), g = good({ categories: [{ id: sub.id, slug: sub.slug, parent: top.slug }] }); await put(g)
    let version = top.version as number; for (const isVisible of [true, false, true]) { const r = await me.put(`${A}/categories/${top.id}`, { name: top.name, isVisible, version }); expect(r.status, r.text).toBe(200); version = r.body.version; expect(await slugs({ q: `زیر ${own}` })).toEqual(isVisible ? [g.slug] : []) }
  })
  it('follows a rename and a move, also when a product is saved at the same moment, and nobody\'s open form becomes stale', async () => {
    const own = `x${uid()}`, owner = (await w.staff('owner')).client, color = { ...colors[0]!, ...(await make('/colors', { code: up(), name: `رنگ ${own}0`, hex: '#112233', family: 'سبز' })) }, ids: string[] = []
    for (let i = 0; i < 6; i++) ids.push((await put(good({ status: 'DRAFT', variants: [{ color, size: sizes[0]!, price: 1000, former: null, onHand: 0, active: true }] }))).id)
    for (let round = 1; round <= 5; round++) {
      const list = (await me.get(`${A}/colors`)).body as (Id & { name: string; version: number })[], now = list.find((c) => c.id === color.id)!, products = await Promise.all(ids.map(async (id) => (await me.get(`${A}/products/${id}`)).body)), target = products.slice(0, 3)
      const rename = me.put(`${A}/colors/${color.id}`, { name: `رنگ ${own}${round}`, hex: '#112233', family: 'سبز', isActive: true, version: now.version })
      const saves = target.map((p) => me.put(`${A}/products/${p.id}`, { ...Object.fromEntries(['slug', 'sizeSystemId', 'categoryIds', 'primaryCategoryId', 'attributeIds', 'specs', 'version'].map((k) => [k, p[k]])), name: `کالا ${own} ${round}` }))
      const variants = products.slice(3).map((p) => owner.post(`${A}/products/${p.id}/variants`, { colorIds: [color.id], sizeIds: [sizes[round % 4]!.id], priceIrr: '1000' }))
      expect((await rename).status).toBe(200); for (const r of await Promise.all(saves)) expect(r.status, r.text).toBe(200); for (const r of await Promise.all(variants)) expect(r.status, r.text).toBe(201)
      const texts = await asApp(async (c) => (await c.query('SELECT search_text FROM products WHERE id = ANY($1)', [ids])).rows as { search_text: string }[]); for (const t of texts) expect(t.search_text.split('\n')).toContain(`رنگ ${own}${round}`)
    }
    const c = (await make('/categories', { slug: `z-${uid()}`, name: `زیر ${own}`, parentId: cats[0]!.id })) as Id & { version: number; name: string }, top = await make('/categories', { slug: `z-${uid()}`, name: `بالا ${own}` }), g = good({ categories: [{ id: c.id, slug: '', parent: null }] }); await put(g)
    expect(await slugs({ q: `${WORD} بالا ${own}` })).toEqual([]); expect((await me.put(`${A}/categories/${c.id}`, { name: c.name, parentId: top.id, isVisible: true, version: c.version })).status).toBe(200); expect(await slugs({ q: `${WORD} بالا ${own}` })).toEqual([g.slug])
    // Everything that was written in this file through the real routes is up to date: writing all of it again changes none of it.
    const mine = async () => asApp(async (x) => (await x.query('SELECT id, search_name, search_text FROM products WHERE search_text LIKE $1 ORDER BY id', [`%${WORD}%`])).rows), before = await mine(); expect(before.length).toBeGreaterThan(5); await renewAll(w.db); expect(await mine()).toEqual(before)
  }, 60_000)
})

describe('what the shop shows', () => {
  it('a product with everything a customer needs, and nothing else', async () => {
    const guide = await make('/size-guides', { name: `راهنما ${uid()}`, columns: ['سایز', 'قد'], rows: [['۳۰', '۵۰']] })
    const g = good({ gender: 'GIRLS', brand: brands[0]!.id, categories: [cats[1]!], attributes: [attrs[0]!], variants: [{ color: colors[2]!, size: sizes[1]!, price: 3000, former: 4000, onHand: 2, active: true }, { color: colors[0]!, size: sizes[0]!, price: 1000, former: null, onHand: 0, active: true }, { color: colors[1]!, size: sizes[0]!, price: 1000, former: null, onHand: 9, active: false }] }), { id, variants } = await put(g)
    await w.db.product.update({ where: { id }, data: { sizeGuideId: guide.id, specs: [{ label: 'شست‌وشو', value: 'آب سرد' }] } })
    const r = await anyone.get(`/products/${g.slug}`), b = r.body; expect(r.status).toBe(200); expect(r.headers['cache-control']).toBe('public, max-age=60'); expect(r.headers['set-cookie']).toBeUndefined()
    expect(b).toMatchObject({ slug: g.slug, gender: 'GIRLS', brand: { slug: brands[0]!.slug }, path: [{ slug: cats[0]!.slug }, { slug: cats[1]!.slug }], attributes: [{ group: 'FABRIC', code: attrs[0]!.code }], specs: [{ label: 'شست‌وشو', value: 'آب سرد' }], sizeGuide: { columns: ['سایز', 'قد'], rows: [['۳۰', '۵۰']] } })
    // Another test file orders the list of colours meanwhile: what counts is the order of this moment.
    const lines = [{ id: variants[1]!.id, color: colors[0]!.code, size: sizes[0]!.label, priceIrr: '1000', compareAtIrr: null, stock: 'OUT' }, { id: variants[0]!.id, color: colors[2]!.code, size: sizes[1]!.label, priceIrr: '3000', compareAtIrr: '4000', stock: 'LOW' }]
    await vi.waitFor(async () => { const now = (await w.db.color.findMany({ where: { code: { in: lines.map((l) => l.color) } }, orderBy: { sortOrder: 'asc' } })).map((c) => c.code), x = await get(`/products/${g.slug}`); expect(x.colors.map((c: { code: string }) => c.code)).toEqual(now); expect(x.variants).toEqual(now.map((code) => lines.find((l) => l.color === code))) })
    expect(b.sizes.map((s: { label: string }) => s.label)).toEqual([sizes[0]!.label, sizes[1]!.label]); expect(b.pictures[0].sources.map((s: { width: number }) => s.width)).toEqual([320, 640, 800])
    const again = await anyone.get(`/products/${g.slug}`, { 'If-None-Match': r.headers['etag']! }); expect(again.status).toBe(304)
    // A-12, D-39: neither the figure nor a field for it, no code, no exact stock, no number, also not in the list
    for (const text of [r.text, (await anyone.get(ask({ q: WORD, pageSize: '48', facets: 'true' }))).text, (await anyone.get(`/products/${g.slug}/related`)).text]) { expect(text).not.toContain(String(COST)); expect(text).not.toMatch(/cost|sku|barcode|onHand|on_hand|reserved|"number"|version|staff|status|searchText|threshold/i) }
  })
  it('drafts and archived goods are nowhere, and their address says no more than that of nothing', async () => {
    const own = `${WORD} پنهان`; for (const status of ['DRAFT', 'ARCHIVED']) { const g = good({ name: own, status }); await put(g); const r = await anyone.get(`/products/${g.slug}`), none = await anyone.get('/products/nothing-like-this'); expect([r.status, r.body.code, r.body.title]).toEqual([404, none.body.code, none.body.title]); expect(r.headers['cache-control']).toBe('no-store'); expect((await anyone.get(`/products/${g.slug}/related`)).status).toBe(404) }
    expect(await slugs({ q: own })).toEqual([]); expect((await anyone.get(`/products/${encodeURIComponent("x' --")}`)).status).toBe(404)
  })
  it('an old address leads to the new one, but not to goods that are no longer shown', async () => {
    const g = good(), { id } = await put(g), next = `z-${uid()}`, p = (await me.get(`${A}/products/${id}`)).body, old = `/redirects?path=/product/${g.slug}`
    expect((await anyone.get(old)).status).toBe(404); const r = await me.put(`${A}/products/${id}`, { ...Object.fromEntries(['name', 'sizeSystemId', 'categoryIds', 'primaryCategoryId', 'attributeIds', 'specs', 'version'].map((k) => [k, p[k]])), slug: next }); expect(r.status, r.text).toBe(200)
    expect(await get(old)).toEqual({ toPath: `/product/${next}` }); expect((await anyone.get(`/products/${g.slug}`)).status).toBe(404); await w.db.product.update({ where: { id }, data: { status: 'DRAFT' } }); expect((await anyone.get(old)).status).toBe(404)
    for (const path of ['', 'x', '//evil.test', '/product/<b>']) expect((await anyone.get(`/redirects?path=${encodeURIComponent(path)}`)).status, path).toBe(422)
  })
  it('categories as a tree with counts; what is below a hidden one is unknown', async () => {
    const top = await make('/categories', { slug: `z-${uid()}`, name: `بالا ${uid()}` }), sub = await make('/categories', { slug: `z-${uid()}`, name: `زیر ${uid()}`, parentId: top.id }), ref = { id: sub.id, slug: sub.slug, parent: top.slug }
    const g = good({ categories: [ref] }); await put(g); await put(good({ categories: [ref], status: 'DRAFT' })); const find = async () => (await get('/categories')).find((c: { slug: string }) => c.slug === top.slug)
    expect(await find()).toMatchObject({ productCount: 1, children: [{ slug: sub.slug, productCount: 1 }] }); expect(await slugs({ category: top.slug })).toEqual([g.slug])
    expect((await me.put(`${A}/categories/${top.id}`, { name: top.name, isVisible: false, version: top.version })).status).toBe(200)
    expect(await find()).toBeUndefined(); expect(await slugs({ category: top.slug })).toEqual([]); expect(await slugs({ category: sub.slug })).toEqual([]); expect((await get(`/products/${g.slug}`)).path).toEqual([])
  })
  it('collections: by hand in their order, automatic by their rules, only while they are open', async () => {
    const [a, b, c] = [good({ at: at(1) }), good({ at: at(2) }), good({ at: at(3), attributes: [attrs[2]!], status: 'DRAFT' })], ids = [await put(a), await put(b), await put(c)].map((x) => x.id), u = uid()
    const hand = await w.db.collection.create({ data: { slug: `h-${u}`, name: `دستی ${u}`, isAutomatic: false, status: 'PUBLISHED' } }); await w.db.collectionProduct.createMany({ data: [ids[2]!, ids[0]!, ids[1]!].map((productId, sortOrder) => ({ collectionId: hand.id, productId, sortOrder })) })
    expect(await slugs({ collection: hand.slug })).toEqual([a.slug, b.slug]); expect(await slugs({ collection: hand.slug, sort: 'newest' })).toEqual([b.slug, a.slug]); expect((await get(`/collections/${hand.slug}`)).name).toBe(hand.name); expect((await get('/collections')).map((x: { slug: string }) => x.slug)).toContain(hand.slug)
    const d = good({ brand: brands[1]!.id, gender: 'UNISEX', name: `${WORD} ${u}` }), e = good({ brand: brands[1]!.id, gender: 'BOYS', name: `${WORD} ${u}` }); await put(d); await put(e)
    const auto = await w.db.collection.create({ data: { slug: `a-${u}`, name: `خودکار ${u}`, isAutomatic: true, status: 'PUBLISHED', brandId: brands[1]!.id, gender: 'GIRLS', minAgeMonths: 0, maxAgeMonths: 3 } }); expect(await slugs({ collection: auto.slug, q: u })).toEqual([d.slug])
    for (const data of [{ status: 'DRAFT' }, { status: 'PUBLISHED', startsAt: new Date(Date.now() + 60_000) }, { startsAt: null, endsAt: new Date(Date.now() - 1000) }]) { await w.db.collection.update({ where: { id: hand.id }, data }); expect((await anyone.get(`/collections/${hand.slug}`)).status).toBe(404); expect(await slugs({ collection: hand.slug })).toEqual([]) }
  })
  it('related goods: the same main category, fitting children, those in stock first, never itself', async () => {
    const cat = await make('/categories', { slug: `z-${uid()}`, name: `دسته ${uid()}` }), c = [{ id: cat.id, slug: cat.slug, parent: null }], none = [{ color: colors[0]!, size: sizes[0]!, price: 1000, former: null, onHand: 0, active: true }]
    const [me_, girl, sold, boy, any] = [good({ categories: c, gender: 'GIRLS' }), good({ categories: c, gender: 'GIRLS', at: at(1) }), good({ categories: c, gender: 'GIRLS', at: at(9), variants: none }), good({ categories: c, gender: 'BOYS' }), good({ categories: c, gender: 'UNISEX', at: at(2) })]
    for (const g of [me_, girl, sold, boy, any]) await put(g); expect((await get(`/products/${me_.slug}/related`)).map((x: { slug: string }) => x.slug)).toEqual([any.slug, girl.slug, sold.slug])
    // eight at most: enough goods in stock push out the one that is sold, however new it is
    const more = Array.from({ length: 6 }, (_, i) => good({ categories: c, gender: null, at: at(-1 - i) })); for (const g of more) await put(g)
    const eight = (await get(`/products/${me_.slug}/related`)).map((x: { slug: string }) => x.slug); expect(eight).toHaveLength(8); expect(eight.slice(0, 2)).toEqual([any.slug, girl.slug]); expect(new Set(eight)).toEqual(new Set([any, girl, ...more].map((g) => g.slug)))
  })
  // Only databases with this compiler show the difference (the image of CI and of the server; not the one for Windows): the widest question then ran into the time limit.
  it('questions are not compiled each time', async () => { for (const db of [w.db, w.app.get(ShopDb)]) expect(await db.$queryRaw`SHOW jit`).toEqual([{ jit: 'off' }]) })
})
