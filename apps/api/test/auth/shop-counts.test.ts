import { randomBytes, randomUUID } from 'node:crypto'
import { connect, createServer, type Server, type Socket } from 'node:net'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { renewSearch } from '../../src/search/search-text.js'
import { AGES } from '../../src/shop/filters.js'
import { countFacets } from '../../src/shop/facets.js'
import { ShopDb } from '../../src/shop/shop-db.js'
import type { FacetsDto, ShopQueryDto } from '../../src/shop/shop.dto.js'
import { build, CatalogueSnapshot, MAX_AGE_MS, type Snapshot } from '../../src/shop/snapshot.js'
import { type Client, World } from '../helpers/auth.js'

// ADR 0014: the counts of the filters come from the memory of each API process. Other files write goods at the same time, so every count here is of a brand of its own.
const uid = () => randomBytes(4).toString('hex'), brandSlug = `k-${uid()}`, wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
type Inside = { now: Snapshot | undefined; coming: unknown; notBefore: number; failures: number }
const snap = (x: World) => x.app.get(CatalogueSnapshot) as unknown as Inside
const older = (x: World, ms: number) => { snap(x).now!.at -= ms }, forget = (x: World) => Object.assign(snap(x), { now: undefined, notBefore: -Infinity, failures: 0 })
/** The questions that fill the memory. */
const watch = (x: World) => { const db = x.app.get(ShopDb), real = db.$queryRaw.bind(db) as (...a: unknown[]) => Promise<unknown>, seen = { fills: 0, all: 0 }; const spy = vi.spyOn(db, '$queryRaw'); const as = (fill: () => Promise<unknown>) => spy.mockImplementation((async (...a: unknown[]) => { seen.all++; const text = Array.isArray(a[0]) ? a[0].join('') : ''; if (!text.includes('json_build_object')) return real(...a); seen.fills++; await fill(); return real(...a) }) as never); as(async () => undefined); return { seen, as, end: () => spy.mockRestore() } }

let w: World, second: World, me: Client, system: string, size: string, category: string, color: string, brand: string
const make = async (path: string, body: object) => { const r = await me.post(`/admin${path}`, body); expect(r.status, r.text).toBe(201); return r.body }
const goods = (status = 'PUBLISHED', onHand = 5) => w.db.$transaction(async (tx) => {
  const { id } = await tx.product.create({ data: { slug: `k-${uid()}`, name: 'کالا', brandId: brand, sizeSystemId: system, sizeChecked: true }, select: { id: true } }); await tx.productCategory.create({ data: { productId: id, categoryId: category } })
  const m = await tx.mediaAsset.create({ data: { status: 'READY', mime: 'image/webp', bytes: 1, width: 8, height: 8, widths: [320] } }); await tx.productMedia.create({ data: { productId: id, mediaId: m.id, sortOrder: 0 } })
  const v = await tx.productVariant.create({ data: { productId: id, colorId: color, sizeId: size, sizeSystemId: system, sku: `K-${uid()}`.toUpperCase(), priceIrr: 1000n } }); if (onHand) await tx.$executeRaw`INSERT INTO inventory_movements (variant_id, delta, reason, operation_id) VALUES (${v.id}::uuid, ${onHand}, 'INITIAL', ${randomUUID()}::uuid)`
  await tx.product.update({ where: { id }, data: { primaryCategoryId: category, status, ...(status === 'PUBLISHED' && { publishedAt: new Date() }) } }); await renewSearch(tx, id); return { id, variant: v.id }
})
const ask = async (x: World = w, q = '') => { const r = await x.shop().get(`/products?brand=${brandSlug}&facets=true${q}`); expect(r.status, r.text).toBe(200); return r.body as { total: number; facets: FacetsDto | null } }
/** How many goods the list has, and how many the filter of this brand promises. */
const both = async (x: World = w) => { const r = await ask(x); return [r.total, r.facets && (r.facets.brands.find((b) => b.slug === brandSlug)?.count ?? 0)] }

beforeAll(async () => {
  [w, second] = await Promise.all([World.start(), World.start()]); me = (await w.staff('owner')).client; system = (await make('/size-systems', { name: `نظام ${uid()}`, kind: 'AGE' })).id
  size = (await make(`/size-systems/${system}/sizes`, { code: 'A', label: `سایز ${uid()}` })).id; color = (await make('/colors', { code: uid().slice(0, 6).toUpperCase(), name: `رنگ ${uid()}`, hex: '#aabbcc', family: 'سبز' })).id
  category = (await make('/categories', { slug: `k-${uid()}`, name: `دسته ${uid()}` })).id; brand = (await make('/brands', { slug: brandSlug, name: `برند ${uid()}` })).id; await goods()
}, 60_000)
afterEach(() => { vi.restoreAllMocks() }) // also after a failure: a second spy on the first would call itself
afterAll(async () => { await Promise.all([w.app.close(), second.app.close()]) })

describe('filling the memory', () => {
  it('cold: a hundred customers at once are one question; warm: none', async () => {
    forget(w); const s = watch(w); s.as(() => wait(150)); const all = await Promise.all(Array.from({ length: 100 }, () => both())); expect(s.seen.fills).toBe(1); expect(all).toEqual(Array(100).fill([1, 1]))
    await Promise.all(Array.from({ length: 50 }, (_, i) => ask(w, `&minPriceIrr=${i + 1}`))); expect(s.seen.fills).toBe(1); s.end()
  })
  it('from the middle of its life it is renewed while the old one still answers, without anybody waiting', async () => {
    forget(w); await ask(); older(w, MAX_AGE_MS / 2 + 1_000); await goods(); const s = watch(w); let open = () => {}; const gate = new Promise<void>((r) => { open = r }); s.as(() => gate)
    expect(await Promise.all(Array.from({ length: 30 }, () => both()))).toEqual(Array(30).fill([2, 1])); expect(s.seen.fills).toBe(1); open(); await vi.waitFor(async () => expect(await both()).toEqual([2, 2])); expect(s.seen.fills).toBe(1); s.end()
  })
  it('older than 30 seconds it is not used, however long the new one takes', async () => {
    await ask(); older(w, MAX_AGE_MS); await goods(); const s = watch(w); s.as(() => wait(300)); expect(await both()).toEqual([3, 3]); expect(s.seen.fills).toBe(1); s.end()
  })
  it('a slow search beside it does not make it older than 30 seconds: it is taken last', async () => {
    forget(w); await ask(); older(w, MAX_AGE_MS - 300); await goods(); const db = w.app.get(ShopDb), real = db.$queryRaw.bind(db) as (...a: unknown[]) => Promise<unknown>
    vi.spyOn(db, '$queryRaw').mockImplementation((async (...a: unknown[]) => { if (Array.isArray(a[0]) && a[0].join('').includes('array_agg(p.number)')) await wait(500); return real(...a) }) as never)
    const r = await ask(w, `&q=${encodeURIComponent('کالا')}`); expect([r.total, r.facets!.brands.find((b) => b.slug === brandSlug)?.count]).toEqual([4, 4])
  })
  it('its age counts from before the question: a slow answer is not young', async () => { forget(w); const s = watch(w); s.as(() => wait(400)); const before = performance.now(); await ask(); expect(snap(w).now!.at - before).toBeLessThan(300); s.end() })
})

describe('what changes, and when it shows', () => {
  it('the list at once, the counts of every API process within 30 seconds: published, sold out, taken back, in a hidden category', async () => {
    const later = async () => { for (const x of [w, second]) { await ask(x); older(x, MAX_AGE_MS) } }, [n] = await both(), total = n as number; await later()
    const g = await goods('DRAFT'); await later(); for (const x of [w, second]) expect(await both(x)).toEqual([total, total])
    const step = async (status: string) => { const r = await me.put(`/admin/products/${g.id}/status`, { status, version: (await me.get(`/admin/products/${g.id}`)).body.version }); expect(r.status, r.text).toBe(200) }
    await step('PUBLISHED'); for (const x of [w, second]) expect(await both(x)).toEqual([total + 1, total]); await later(); for (const x of [w, second]) expect(await both(x)).toEqual([total + 1, total + 1])
    const stock = async () => { const r = await ask(w, '&inStock=true'); return [r.total, r.facets!.inStock] }, [had] = await stock(); expect((await me.post('/admin/inventory/adjustments', { reason: 'DAMAGE', note: 'آب‌دیده', items: [{ variantId: g.variant, delta: -5 }] }, { 'Idempotency-Key': randomUUID() })).status).toBe(200)
    expect(await stock()).toEqual([had! - 1, had]); await later(); expect(await stock()).toEqual([had! - 1, had! - 1])
    await step('DRAFT'); for (const x of [w, second]) expect((await both(x))[0]).toBe(total); await later(); for (const x of [w, second]) expect(await both(x)).toEqual([total, total])
    const c = (await me.get('/admin/categories')).body.find((x: { id: string }) => x.id === category), hidden = await me.put(`/admin/categories/${category}`, { name: c.name, isVisible: false, version: c.version }); expect(hidden.status, hidden.text).toBe(200); await later(); expect(JSON.stringify((await ask()).facets)).not.toContain(c.slug)
  })
  it('holds no goods that are not published, no code and no buying price', async () => {
    const draft = await goods('DRAFT'); forget(w); await ask(); const s = snap(w).now!, p = await w.db.product.findUniqueOrThrow({ where: { id: draft.id } }), v = await w.db.productVariant.findUniqueOrThrow({ where: { id: draft.variant } })
    expect(s.numbers).not.toContain(p.number); const text = JSON.stringify(s); for (const x of [p.slug, v.sku, v.id, p.id]) expect(text).not.toContain(x)
  })
})

describe('trouble', () => {
  it('the renewal fails: the old one serves until it is too old, then the list comes without counts, and the database is left in peace', async () => {
    forget(w); const [total] = await both(), s = watch(w); s.as(() => Promise.reject(new Error('canceling statement due to statement timeout'))); older(w, MAX_AGE_MS / 2 + 1_000)
    for (let i = 0; i < 10; i++) expect(await both()).toEqual([total, total]); expect(s.seen.fills).toBe(1); older(w, MAX_AGE_MS)
    expect(await Promise.all(Array.from({ length: 50 }, () => both()))).toEqual(Array(50).fill([total, null])); expect(s.seen.fills).toBe(1)
    const kept = await w.shop().get(`/products?brand=${brandSlug}&facets=true`); expect([kept.body.facets, kept.headers['cache-control']]).toEqual([null, 'no-store']); expect((await w.shop().get('/products')).headers['cache-control']).toBe('public, max-age=60')
    snap(w).notBefore = 0; await both(); expect(s.seen.fills).toBe(2); expect(snap(w).notBefore - performance.now()).toBeGreaterThan(5_000) // twice as long as after the first
    s.as(async () => undefined); snap(w).notBefore = 0; expect(await both()).toEqual([total, total]); s.end()
  })
  it('the database is gone: 503 without details, never old goods; back again: right again', async () => {
    const real = new URL(process.env.DATABASE_URL!), pipes = new Set<Socket>(), run = () => createServer((a) => { const b = connect(Number(real.port), real.hostname); for (const [x, y] of [[a, b], [b, a]] as const) { pipes.add(x); x.on('error', () => y.destroy()).on('close', () => y.destroy()); x.pipe(y) } })
    const listen = (s: Server, port: number) => new Promise<number>((r) => s.listen(port, '127.0.0.1', () => r((s.address() as { port: number }).port))); let line = run(); const port = await listen(line, 0), url = new URL(real); url.port = String(port); const x = await World.start({ DATABASE_URL: url.href })
    try {
      const [total] = await both(x); await new Promise<void>((r) => { line.close(() => r()); for (const p of pipes) p.destroy() })
      for (let i = 0; i < 3; i++) { const r = await x.shop().get(`/products?brand=${brandSlug}&facets=true`); expect([r.status, r.body.code]).toEqual([503, 'UNAVAILABLE']); expect(r.text).not.toMatch(/127\.0\.0\.1|ECONN|products/) }
      line = run(); await listen(line, port); await vi.waitFor(async () => expect(await both(x)).toEqual([total, total]), { timeout: 10_000, interval: 300 })
    } finally { await x.app.close(); for (const p of pipes) p.destroy(); line.close() }
  }, 40_000)
  it('a rush of strangers takes only the connections of the shop: staff work on as if nothing happened', async () => {
    const x = await World.start({ SHOP_DB_POOL_MAX: '3', DB_POOL_MAX: '3' }), staff = (await x.staff('owner')).client, db = x.app.get(ShopDb), held: Promise<unknown>[] = []
    const counts = vi.spyOn(x.app.get(CatalogueSnapshot), 'get') // who gets no list costs no count
    try {
      let free = () => {}; const until = new Promise<void>((r) => { free = r }); for (let i = 0; i < 3; i++) held.push(db.$transaction(async (tx) => { await tx.$queryRaw`SELECT 1`; await until }, { timeout: 20_000 })); await wait(200)
      const rush = Array.from({ length: 200 }, (_, i) => x.shop().get(`/products?facets=true&minPriceIrr=${i + 1}`)); await wait(200); const start = performance.now()
      for (let i = 0; i < 10; i++) expect((await staff.get('/admin/products')).status).toBe(200); expect(performance.now() - start).toBeLessThan(2_500) // without a pool of their own they would wait for 3 s and fail
      const ends = (await Promise.all(rush)).map((r) => r.status); expect(ends).toEqual(Array(200).fill(503)); expect(counts).not.toHaveBeenCalled(); free(); await Promise.all(held); forget(x); expect((await ask(x)).facets).not.toBeNull()
    } finally { await x.app.close() }
  }, 40_000)
})

describe('size', () => {
  const lists = (n: number) => ({
    goods: Array.from({ length: n }, (_, i): [number, string | null, string | null, string[], string[], [number, number, string, string, number | null, number | null][]] => [i, (['GIRLS', 'BOYS', 'UNISEX', null] as const)[i % 4]!, `b-${i % 20}`, [`c-${i % 12}`, `c-${i % 7}`], [`FABRIC:${i % 8}`, `SEASON:${i % 4}`], Array.from({ length: 5 }, (_x, k) => [1000 * (1 + (i * 7 + k) % 90), i % 4, `z-${(i + k) % 10}`, `f-${(i + k) % 8}`, k * 3, k * 3 + 3])]),
    categories: Array.from({ length: 12 }, (_, i): [string, string, number] => [`c-${i}`, `c-${i}`, i]), brands: Array.from({ length: 20 }, (_, i): [string, string] => [`b-${i}`, `b-${i}`]), attributes: [], sizes: [], colors: [],
  })
  it.each([5_000, 50_000])('%i products: memory in a fixed measure for each variant, counted in a few milliseconds', (n) => {
    const s = build(lists(n), 0), bytes = Object.values(s).reduce((sum: number, x) => sum + (ArrayBuffer.isView(x) ? x.byteLength : 0), 0), q = { facets: 'true', gender: 'GIRLS', age: [AGES[1]], minPriceIrr: '5000', inStock: 'true' } as ShopQueryDto, times: number[] = []
    for (let i = 0; i < 40; i++) { const t = performance.now(); countFacets(s, q, null); times.push(performance.now() - t) }
    const half = times.sort((a, b) => a - b)[20]!; process.stdout.write(`counts in memory, ${n} products: ${(bytes / 1e6).toFixed(2)} MB, half of the counts in ${half.toFixed(1)} ms\n`); expect(bytes).toBeLessThan(n * 5 * 40); expect(half).toBeLessThan(n / 250)
  })
})
