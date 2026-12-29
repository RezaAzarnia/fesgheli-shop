import { randomBytes, randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { checkLedger, runInventoryCheck } from '../../src/inventory/inventory-jobs.js'
import { type Movement, moveStock } from '../../src/inventory/ledger.js'
import { asApp, asMigrator } from '../helpers/app.js'
import { type Client, type Person, World } from '../helpers/auth.js'

const A = '/admin', I = `${A}/inventory`, uid = () => randomBytes(4).toString('hex'), up = () => uid().slice(0, 6).toUpperCase()
let w: World, catalog: Client, person: Person, store: Client, other: Client, colors: string[], sizes: string[], system: string, category: { id: string }
const make = async (path: string, body: object) => { const r = await catalog.post(A + path, body); expect(r.status, r.text).toBe(201); return r.body }
type V = { id: string; sku: string; version: number }
type Row = { variantId: string; onHand: number; available: number; state: string; counted: boolean; lowStockThreshold: number; sku: string }
/** Goods of one product: at most nine. */
const goods = async (n = 1): Promise<{ id: string; vs: V[] }> => {
  const p = await make('/products', { name: `کالا ${uid()}`, slug: `s-${uid()}` }), r = await catalog.put(`${A}/products/${p.id}`, { name: p.name, slug: p.slug, sizeSystemId: system, categoryIds: [category.id], attributeIds: [], specs: [], version: 1 }); expect(r.status, r.text).toBe(200)
  const vs = await make(`/products/${p.id}/variants`, { colorIds: n > 3 ? colors : colors.slice(0, 1), sizeIds: n === 1 ? sizes.slice(0, 1) : sizes, priceIrr: '1000' }); return { id: p.id, vs: vs.slice(0, n) }
}
const adjust = (items: Movement[], o: { reason?: string; note?: string | null; key?: string; as?: Client } = {}) => (o.as ?? store).post(`${I}/adjustments`, { reason: o.reason ?? 'ADJUSTMENT', note: o.note === undefined ? 'شمارش دوباره' : o.note, items }, { 'Idempotency-Key': o.key ?? randomUUID() })
const one = (v: V, delta: number, expectedOnHand?: number): Movement => ({ variantId: v.id, delta, ...(expectedOnHand === undefined ? {} : { expectedOnHand }) })
const stock = async (productId: string): Promise<Row[]> => (await store.get(`${I}?productId=${productId}&pageSize=100`)).body.items
const onHand = async (productId: string) => (await stock(productId)).map((r) => r.onHand)
const ledger = (ids: string[]) => asApp(async (c) => (await c.query('SELECT variant_id, delta, reason, balance_after, staff_id FROM inventory_movements WHERE variant_id = ANY($1) ORDER BY id', [ids])).rows)
const problem = (r: { status: number; body: { code?: string; errors?: { field: string; code: string }[] } }) => [r.status, r.body.code, r.body.errors?.map((e) => `${e.field} ${e.code}`)]

beforeAll(async () => {
  w = await World.start(); catalog = (await w.staff('catalog')).client; person = await w.staff('warehouse'); store = person.client; other = (await w.staff('warehouse')).client
  const s = await make('/size-systems', { name: `نظام ${uid()}`, kind: 'AGE' }); system = s.id; category = await make('/categories', { slug: `c-${uid()}`, name: `دسته ${uid()}` }); sizes = []; colors = []
  for (const code of ['A', 'B', 'C']) { sizes.push((await make(`/size-systems/${s.id}/sizes`, { code, label: `سایز ${code}` })).id); colors.push((await make('/colors', { code: up(), name: `رنگ ${uid()}`, hex: '#aabbcc', family: 'سبز' })).id) }
}, 60_000)
afterAll(() => w.app.close())

describe('stock', () => {
  it('begins at zero, uncounted, and every change is a row with person, reason and balance', async () => {
    const { id, vs: [v] } = await goods()
    expect(await stock(id)).toMatchObject([{ variantId: v!.id, onHand: 0, reserved: 0, available: 0, state: 'OUT', counted: false, lowStockThreshold: 3 }])
    const first = await adjust([one(v!, 10)], { reason: 'INITIAL', note: null }); expect(first.status, first.text).toBe(200)
    expect(first.body).toMatchObject({ repeated: false, movements: [{ variantId: v!.id, sku: v!.sku, delta: 10, reason: 'INITIAL', balanceAfter: 10, note: null, staffName: 'Test Person' }] })
    expect((await adjust([one(v!, -7)], { reason: 'DAMAGE', note: 'آب‌دیده' })).body.movements[0]).toMatchObject({ balanceAfter: 3, note: 'آب‌دیده' })
    expect(await stock(id)).toMatchObject([{ onHand: 3, state: 'LOW', counted: true }])
    const m = (await store.get(`${I}/movements?variantId=${v!.id}`)).body; expect(m.total).toBe(2); expect(m.items.map((x: { delta: number }) => x.delta)).toEqual([-7, 10]) // the newest first
    expect((await store.get(`${I}/movements?variantId=${v!.id}&reason=INITIAL`)).body.total).toBe(1)
    expect((await asApp(async (c) => (await c.query(`SELECT after FROM audit_logs WHERE staff_id=$1 AND action='inventory.adjust' ORDER BY id DESC LIMIT 1`, [person.id])).rows))[0].after).toMatchObject({ reason: 'DAMAGE', items: [{ variantId: v!.id, delta: -7 }] })
  })
  it('refuses what makes no sense, naming every line, and then writes nothing', async () => {
    const { id, vs } = await goods(3), [a, b, c] = vs as [V, V, V]; await adjust([one(a, 5), one(b, 5)], { reason: 'RECEIPT', note: null })
    expect(problem(await adjust([one(a, -6), one(c, 1), one(b, -9)]))).toEqual([409, 'NOT_ENOUGH_STOCK', ['items.0 NOT_ENOUGH_STOCK', 'items.2 NOT_ENOUGH_STOCK']])
    expect(problem(await adjust([one(a, 1, 4)]))).toEqual([409, 'STOCK_MOVED', ['items.0 STOCK_MOVED']])
    expect(problem(await adjust([one(a, 1), one(c, 1)], { reason: 'INITIAL' }))).toEqual([409, 'ALREADY_COUNTED', ['items.0 ALREADY_COUNTED']])
    expect(problem(await adjust([one(a, 1), { variantId: randomUUID(), delta: 1 }]))).toEqual([422, 'VALIDATION_FAILED', ['items.1 UNKNOWN']])
    expect(problem(await adjust([one(a, 1)], { reason: 'DAMAGE' }))).toEqual([422, 'VALIDATION_FAILED', ['items.0.delta WRONG_DIRECTION']]); expect(problem(await adjust([one(a, -1)], { reason: 'RECEIPT' }))).toEqual([422, 'VALIDATION_FAILED', ['items.0.delta WRONG_DIRECTION']])
    expect(problem(await adjust([one(a, 1)], { note: null }))).toEqual([422, 'VALIDATION_FAILED', ['note MISSING']])
    for (const items of [[], [one(a, 0)], [one(a, 1.5)], [one(a, 1), one(a, 2)], [{ ...one(a, 1), balanceAfter: 9 }]]) expect((await adjust(items)).status).toBe(422)
    for (const reason of ['SALE', 'COUNT', 'RETURN']) expect((await adjust([one(a, 1)], { reason })).status).toBe(422)
    for (const [h, code] of [[{}, 'MISSING'], [{ 'Idempotency-Key': 'x' }, 'UUID']] as const) expect(problem(await store.post(`${I}/adjustments`, { reason: 'RECEIPT', items: [one(a, 1)] }, h))).toEqual([422, 'VALIDATION_FAILED', [`Idempotency-Key ${code}`]])
    expect(await onHand(id)).toEqual([5, 5, 0]); expect(await ledger(vs.map((v) => v.id))).toHaveLength(2)
  })
  it('A-06: one correction sent twenty times at once is one row; the key belongs to one content and one person', async () => {
    const { id, vs: [v, u] } = await goods(3), key = randomUUID(), all = await Promise.all(Array.from({ length: 20 }, () => adjust([one(v!, 4, 0)], { key })))
    expect(all.map((r) => r.status)).toEqual(Array(20).fill(200)); expect(all.filter((r) => !r.body.repeated)).toHaveLength(1); expect(new Set(all.map((r) => JSON.stringify(r.body.movements))).size).toBe(1)
    expect(await ledger([v!.id])).toHaveLength(1); expect((await onHand(id))[0]).toBe(4)
    for (const [items, o] of [[[one(v!, 5)], {}], [[one(u!, 4)], {}], [[one(v!, 4), one(u!, 1)], {}], [[one(v!, 4)], { note: 'علت دیگر' }], [[one(v!, 4)], { reason: 'RECEIPT' }], [[one(v!, 4)], { as: other }]] as [Movement[], object][]) expect(problem(await adjust(items, { key, ...o }))[1]).toBe('KEY_REUSED')
    expect(await onHand(id)).toEqual([4, 0, 0])
  })
  it('two people at once lose nothing, and the last piece goes only once', async () => {
    const { id, vs: [v] } = await goods(); await adjust([one(v!, 1)], { reason: 'RECEIPT', note: null })
    expect((await Promise.all([store, other, store, other, store].map((as) => adjust([one(v!, -1)], { as })))).map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409]); expect(await onHand(id)).toEqual([0])
    expect((await Promise.all([store, other, store, other].map((as) => adjust([one(v!, 3)], { as })))).map((r) => r.status)).toEqual([200, 200, 200, 200]); expect(await onHand(id)).toEqual([12])
  })
})

describe('lists', () => {
  it('low, out and in stock agree with the numbers; goods for sale come first; a scanned code finds its goods', async () => {
    const { vs } = await goods(9); await adjust(vs.slice(0, 6).map((v, i) => one(v, i + 1)), { reason: 'RECEIPT', note: null }) // 1 to 6, and three times 0
    const by = async (q: string) => { const seen: Row[] = []; for (let page = 1; ; page++) { const r = (await store.get(`${I}?categoryId=${category.id}&pageSize=4&page=${page}${q}`)).body; seen.push(...r.items); if (seen.length >= r.total) { expect(seen.length).toBe(r.total); return seen } } }
    const [all, low, out, fine] = [await by(''), await by('&state=LOW'), await by('&state=OUT'), await by('&state=IN_STOCK')]
    expect(new Set(all.map((r) => r.variantId)).size).toBe(all.length); expect(low.length + out.length + fine.length).toBe(all.length)
    const mine = (l: Row[]) => l.filter((r) => vs.some((v) => v.id === r.variantId)).map((r) => r.onHand).sort(); expect([mine(low), mine(out), mine(fine)]).toEqual([[1, 2, 3], [0, 0, 0], [4, 5, 6]])
    const five = vs[4]!; expect((await store.put(`${I}/thresholds`, { items: [{ variantId: five.id, lowStockThreshold: 5 }] })).body.items).toMatchObject([{ state: 'LOW', lowStockThreshold: 5, onHand: 5 }])
    expect(problem(await store.put(`${I}/thresholds`, { items: [{ variantId: vs[0]!.id, lowStockThreshold: 9 }, { variantId: randomUUID(), lowStockThreshold: 9 }] }))).toEqual([422, 'VALIDATION_FAILED', ['items.1 UNKNOWN']]); expect(mine(await by('&state=LOW'))).toEqual([1, 2, 3, 5])
    expect((await store.get(`${I}?code=${five.sku.toLowerCase()}`)).body.items.map((r: Row) => r.variantId)).toEqual([five.id]); expect((await store.get(`${I}?code=${encodeURIComponent("' OR 1=1 --")}`)).body.total).toBe(0)
    expect((await store.get(`${I}?productId=${randomUUID()}`)).body).toEqual({ items: [], total: 0 })
  })
})

describe('the ledger in the database (ADR 0010)', () => {
  it('A-05: the program can neither write the stock nor change the ledger', async () => {
    const { id, vs: [v] } = await goods(); await adjust([one(v!, 5)], { reason: 'RECEIPT', note: null })
    await asApp(async (c) => {
      const no = (sql: string, why: RegExp) => expect(c.query(sql.replaceAll('$V', `'${v!.id}'`)), sql).rejects.toThrow(why)
      for (const sql of ['UPDATE stock_levels SET on_hand=9 WHERE variant_id=$V', 'UPDATE stock_levels SET reserved=1 WHERE variant_id=$V', 'DELETE FROM stock_levels WHERE variant_id=$V', 'INSERT INTO stock_levels(variant_id) VALUES ($V)', 'UPDATE inventory_movements SET delta=1 WHERE variant_id=$V', 'DELETE FROM inventory_movements WHERE variant_id=$V', 'TRUNCATE inventory_movements',
        `INSERT INTO inventory_movements(variant_id,delta,reason,operation_id,balance_after) VALUES ($V,1,'SALE',gen_random_uuid(),7)`, `SELECT setval('inventory_movements_id_seq', 1)`]) await no(sql, /permission denied/)
      const add = (delta: number, reason: string, more = 'NULL, NULL') => `INSERT INTO inventory_movements(variant_id,delta,reason,operation_id,note,staff_id) VALUES ($V,${delta},'${reason}',gen_random_uuid(),${more})`
      await no(add(-6, 'SALE'), /stock_not_negative|no_oversell/); await no(add(1, 'SALE'), /direction_of_the_reason/); await no(add(-1, 'DAMAGE'), /person_and_note/); await no(add(1, 'INITIAL'), /counted before/); await no(add(0, 'COUNT'), /inventory_movements_delta_check/)
      // Skipping a repeat must not change the stock either.
      const twice = (tail: string) => c.query(`INSERT INTO inventory_movements(variant_id,delta,reason,operation_id) VALUES ($1,-1,'SALE','${'0'.repeat(8)}-0000-4000-8000-${v!.id.slice(-12)}') ${tail}`, [v!.id])
      await twice(''); await expect(twice('ON CONFLICT DO NOTHING')).rejects.toThrow(/already recorded/)
    })
    await expect(asMigrator((c) => c.query('DELETE FROM inventory_movements WHERE variant_id=$1', [v!.id]))).rejects.toThrow() // not even its owner, by mistake
    expect(await onHand(id)).toEqual([4])
  })
  it('A-04: ten thousand random movements over parallel connections leave ledger and stock equal', async () => {
    const vs = [...(await goods(9)).vs, ...(await goods(9)).vs], pick = (n: number) => Math.floor(Math.random() * n); let written = 0, refused = 0
    const operation = async () => {
      const items = [...vs].sort(() => Math.random() - 0.5).slice(0, 1 + pick(7)).map((v) => one(v, (pick(2) ? 1 : -1) * (1 + pick(6))))
      const r = await w.db.$transaction((tx) => moveStock(tx, { id: randomUUID(), reason: 'ADJUSTMENT', note: 'تصادفی', staffId: person.id }, items)); if (r.length) refused++; else written += items.length
    }
    await Promise.all(Array.from({ length: 10 }, async () => { while (written < 10_000) await operation() }))
    const ids = vs.map((v) => v.id), rows = await ledger(ids), sum = new Map<string, number>(); expect(rows).toHaveLength(written); expect(refused).toBeGreaterThan(0)
    for (const m of rows) { const s = (sum.get(m.variant_id) ?? 0) + m.delta; expect(m.balance_after).toBe(s); expect(s).toBeGreaterThanOrEqual(0); sum.set(m.variant_id, s) }
    const now = await asApp(async (c) => (await c.query('SELECT variant_id, on_hand FROM stock_levels WHERE variant_id = ANY($1)', [ids])).rows); expect(now).toHaveLength(18); for (const s of now) expect(s.on_hand).toBe(sum.get(s.variant_id) ?? 0)
    expect((await checkLedger(w.db)).filter((d) => ids.includes(d.variantId))).toEqual([])
  }, 60_000)
  it('the nightly job finds a difference and leaves it to a person', async () => {
    const { vs: [v] } = await goods(); await adjust([one(v!, 5)], { reason: 'RECEIPT', note: null }); expect(await checkLedger(w.db)).toEqual([]); await runInventoryCheck(w.db)
    const force = (n: number) => asMigrator((c) => c.query('UPDATE stock_levels SET on_hand=$1 WHERE variant_id=$2', [n, v!.id]))
    await force(6); try { expect(await checkLedger(w.db)).toEqual([{ variantId: v!.id, onHand: 6, ledger: 5, last: 5 }]); await expect(runInventoryCheck(w.db)).rejects.toThrow('differ for 1 variant') } finally { await force(5) }
    expect(await checkLedger(w.db)).toEqual([])
  })
})

describe('counting', () => {
  type Line = { variantId: string; counted: number; expectedOnHand: number }
  const count = (items: Line[], o: { key?: string; as?: Client; note?: string } = {}) => (o.as ?? store).post(`${I}/counts`, { items, ...(o.note ? { note: o.note } : {}) }, { 'Idempotency-Key': o.key ?? randomUUID() })
  const line = (v: V, counted: number, expectedOnHand: number): Line => ({ variantId: v.id, counted, expectedOnHand }), results = (r: { body: { items: { result: string; onHand: number | null }[] } }) => r.body.items.map((i) => [i.result, i.onHand])
  it('A-16: lines that fit are written, one whose stock moved comes back; no difference counts as counted', async () => {
    const { id, vs } = await goods(3), [a, b, c] = vs as [V, V, V]; await adjust([one(a, 5), one(b, 5)], { reason: 'RECEIPT', note: null }); await asMigrator((x) => x.query('UPDATE stock_levels SET reserved=3 WHERE variant_id=$1', [a.id]))
    const r = await count([line(a, 2, 5), line(b, 7, 5), line(c, 0, 0), { variantId: randomUUID(), counted: 1, expectedOnHand: 1 }], { note: 'قفسه‌ی یک' }); expect(r.status, r.text).toBe(200)
    expect(r.body.repeated).toBe(false); expect(results(r)).toEqual([['RESERVED', 5], ['COUNTED', 7], ['COUNTED', 0], ['UNKNOWN', null]]); expect((await stock(id)).map((s) => [s.onHand, s.counted])).toEqual([[5, true], [7, true], [0, true]])
    expect(await ledger([b.id, c.id])).toMatchObject([{ reason: 'RECEIPT' }, { reason: 'COUNT', delta: 2, balance_after: 7, staff_id: person.id }]); expect(results(await count([line(a, 3, 4), line(b, 6, 7)]))).toEqual([['MOVED', 5], ['COUNTED', 6]])
  })
  it('the same key again changes nothing, also when the stock has moved since; another content or person is refused', async () => {
    const { id, vs } = await goods(2), [a, b] = vs as [V, V], key = randomUUID(), body = [line(a, 4, 0), line(b, 0, 0)], all = await Promise.all(Array.from({ length: 10 }, () => count(body, { key })))
    expect(all.map((r) => r.status)).toEqual(Array(10).fill(200)); expect(all.filter((r) => !r.body.repeated)).toHaveLength(1); await adjust([one(a, -1)])
    const again = await count(body, { key }); expect(again.body.repeated).toBe(true); expect(results(again)).toEqual([['COUNTED', 3], ['COUNTED', 0]]); expect(await onHand(id)).toEqual([3, 0, 0])
    expect(problem(await count([line(a, 9, 3)], { key })).slice(0, 2)).toEqual([409, 'KEY_REUSED']); expect((await adjust([one(a, 1)], { key })).body.code).toBe('KEY_REUSED')
    expect((await count(body, { key, as: other })).body.code).toBe('KEY_REUSED'); expect(await onHand(id)).toEqual([3, 0, 0])
  })
  it('sales during the count: the ledger still adds up, and no movement is overwritten', async () => {
    const { id, vs } = await goods(3); await adjust(vs.map((v) => one(v, 10)), { reason: 'RECEIPT', note: null })
    const [counted] = await Promise.all([count(vs.map((v) => line(v, 20, 10))), ...Array.from({ length: 9 }, (_, i) => adjust([one(vs[i % 3]!, -1)]))]), fits = results(counted!).map(([r]) => r === 'COUNTED')
    expect(await onHand(id)).toEqual(fits.map((f) => (f ? 20 - 3 : 10 - 3))) // before or after a sale, but never instead of it
    const key = randomUUID(), [x] = await stock(id); await count([line(vs[0]!, x!.onHand, x!.onHand)], { key }); expect((await adjust([one(vs[0]!, 1)], { key })).body.code).toBe('KEY_REUSED') // nothing of it is in the ledger
    for (const items of [[], [{ ...line(vs[0]!, 1, 1), counted: -1 }], [line(vs[0]!, 1, 1), line(vs[0]!, 2, 1)], [{ variantId: vs[0]!.id, counted: 1 } as Line]]) expect((await count(items)).status).toBe(422)
  })
})
