import { randomBytes, randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { asApp } from '../helpers/app.js'
import { type Client, World } from '../helpers/auth.js'

const uid = () => randomBytes(4).toString('hex')
let w: World, catalog: Client, store: Client, content: Client
const name = `کالا ${uid()}`
const make = async (path: string, body: object) => { const r = await catalog.post(`/admin${path}`, body); expect(r.status, r.text).toBe(201); return r.body }
const numbers = async (c: Client) => { const r = await c.get('/admin/dashboard'); expect(r.status, r.text).toBe(200); return r.body }
beforeAll(async () => { w = await World.start(); catalog = (await w.staff('catalog')).client; store = (await w.staff('warehouse')).client; content = (await w.staff('content')).client }, 60_000)
afterAll(() => w.app.close())

/** Other files write goods at the same time. The answer is compared with the tables at a moment in which these did not move. */
const TRUTH = `SELECT (SELECT count(*)::int FROM products WHERE status='DRAFT') AS draft, (SELECT count(*)::int FROM products WHERE status='PUBLISHED') AS published, (SELECT count(*)::int FROM products WHERE status='ARCHIVED') AS archived,
  (SELECT sum(on_hand)::int FROM stock_levels s JOIN product_variants v ON v.id=s.variant_id JOIN products p ON p.id=v.product_id WHERE p.status<>'ARCHIVED') AS "onHand",
  (SELECT count(*)::int FROM stock_levels s JOIN product_variants v ON v.id=s.variant_id JOIN products p ON p.id=v.product_id WHERE p.status='PUBLISHED' AND v.is_active AND s.on_hand-s.reserved<=0) AS out,
  (SELECT count(*)::int FROM stock_levels s JOIN product_variants v ON v.id=s.variant_id JOIN products p ON p.id=v.product_id WHERE p.status='PUBLISHED' AND v.is_active AND s.on_hand-s.reserved BETWEEN 1 AND s.low_stock_threshold) AS low,
  (SELECT coalesce(sum(greatest(delta,0)),0)::int FROM inventory_movements WHERE (created_at AT TIME ZONE 'Asia/Tehran')::date=(now() AT TIME ZONE 'Asia/Tehran')::date) AS came, (SELECT coalesce(sum(greatest(-delta,0)),0)::int FROM inventory_movements WHERE (created_at AT TIME ZONE 'Asia/Tehran')::date=(now() AT TIME ZONE 'Asia/Tehran')::date) AS went`
const truth = () => asApp(async (c) => (await c.query(TRUTH)).rows[0])
async function atRest() {
  for (let i = 0; i < 100; i++) {
    const a = await truth(), body = await numbers(store), total = async (state: string) => (await store.get(`/admin/inventory?state=${state}&forSale=true&pageSize=1`)).body.total, lists = { low: await total('LOW'), out: await total('OUT') }
    if (JSON.stringify(a) === JSON.stringify(await truth())) return { a, body, lists }
  }
  throw new Error('the tables never stood still')
}

describe('the first page of the panel', () => {
  it('counts goods and stock as they are, and today\'s movements', async () => {
    const top = await make('/categories', { slug: `t-${uid()}`, name: `دسته ${uid()}` }), sub = await make('/categories', { slug: `s-${uid()}`, name: `زیر ${uid()}`, parentId: top.id })
    const s = await make('/size-systems', { name: `نظام ${uid()}`, kind: 'AGE' }), size = await make(`/size-systems/${s.id}/sizes`, { code: 'A', label: 'سایز' }), color = await make('/colors', { code: uid().slice(0, 6).toUpperCase(), name: `رنگ ${uid()}`, hex: '#aabbcc', family: 'سبز' })
    const p = await make('/products', { name, slug: `d-${uid()}` })
    expect((await catalog.put(`/admin/products/${p.id}`, { name, slug: p.slug, sizeSystemId: s.id, primaryCategoryId: sub.id, categoryIds: [sub.id], attributeIds: [], specs: [], version: 1 })).status).toBe(200)
    const [v] = await make(`/products/${p.id}/variants`, { colorIds: [color.id], sizeIds: [size.id], priceIrr: '1000' })
    const move = (delta: number, reason: string, note: string | null) => store.post('/admin/inventory/adjustments', { reason, note, items: [{ variantId: v.id, delta }] }, { 'Idempotency-Key': randomUUID() })
    expect((await move(50_000, 'INITIAL', null)).status).toBe(200); expect((await move(-20, 'DAMAGE', 'آب‌دیده')).status).toBe(200)
    const { a, body, lists } = await atRest(), days = body.stock.days
    expect(body.products).toEqual({ published: a.published, draft: a.draft, archived: a.archived }); expect(a.draft).toBeGreaterThan(0)
    expect(body.stock).toMatchObject({ onHand: a.onHand, low: a.low, out: a.out }); expect(a.onHand).toBeGreaterThanOrEqual(49_980); expect(body.stock.uncounted).toBeLessThanOrEqual(a.out)
    expect(lists, 'the list behind a figure has as many lines as the figure says').toEqual({ low: a.low, out: a.out })
    expect(days).toHaveLength(30); expect(new Set(days.map((d: { date: string }) => d.date)).size).toBe(30); expect(days.at(-1).date).toBe(new Date(Date.now() + 3.5 * 3_600_000).toISOString().slice(0, 10))
    expect([days.at(-1).in, days.at(-1).out]).toEqual([a.came, a.went]); expect(a.came).toBeGreaterThanOrEqual(50_000)
    expect(body.stock.categories.find((c: { name: string }) => c.name === top.name), 'a subcategory counts for its main category').toEqual({ name: top.name, onHand: 49_980 })
    expect(body.stock.categories.reduce((n: number, c: { onHand: number }) => n + c.onHand, 0), 'the parts are the whole').toBe(a.onHand)
  })
  it('tells stock only to those who may see it, here and in the list of products', async () => {
    const mine = `/admin/products?q=${encodeURIComponent(name)}`
    expect((await numbers(content)).stock).toBeNull()
    expect((await content.get(mine)).body.items[0]).not.toHaveProperty('onHand')
    expect((await store.get(mine)).body.items[0].onHand).toBe(49_980)
  })
  it('names no money', async () => { expect(JSON.stringify(await numbers((await w.staff('owner')).client))).not.toMatch(/irr|price|cost/i) })
})
