import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { today } from '../../src/business/days.js'
import { checkLedger } from '../../src/inventory/inventory-jobs.js'
import { asApp } from '../helpers/app.js'
import { type Client, type Person, World } from '../helpers/auth.js'
import { putGoods } from '../helpers/goods.js'

let w: World, owner: Client, store: Person, finance: Person
beforeAll(async () => { w = await World.start(); owner = (await w.staff('owner')).client; store = await w.staff('warehouse'); finance = await w.staff('finance') }, 60_000)
afterAll(() => w.app.close())

const cost = async (v: string) => { const x = await w.db.productVariant.findUniqueOrThrow({ where: { id: v } }); return x.costIrr === null ? null : Number(x.costIrr) }
const stock = async (v: string) => (await w.db.stockLevel.findUniqueOrThrow({ where: { variantId: v } })).onHand
const buy = (c: Client, items: object[], more: object = {}, key: string = randomUUID()) => c.post('/admin/purchases', { boughtOn: today(), items, ...more }, { 'Idempotency-Key': key })
const back = (c: Client, id: string) => c.post(`/admin/purchases/${id}/void`, { reason: 'اشتباه ثبت شد' })

describe('purchases', () => {
  it('raise the stock through the ledger and average the buying price', async () => {
    const g = await putGoods(w.db, [{ onHand: 10, cost: 1_000_000 }, { onHand: 0 }]), [a, b] = g.variants.map((v) => v.id) as [string, string], s = await owner.post('/admin/suppliers', { name: `بنکدار ${randomUUID().slice(0, 6)}`, phone: '۰۲۱-۵۵۶۶۷۷۸۸', isActive: true })
    expect([s.status, s.body.phone]).toEqual([201, '021-55667788'])
    const r = await buy(owner, [{ variantId: a, qty: 10, unitIrr: '2000000' }, { variantId: b, qty: 5, unitIrr: '4000000' }], { supplierId: s.body.id, invoiceNo: '۱۲', extraIrr: '4000000' }); expect(r.status, r.text).toBe(200)
    // Ten per cent on top of the value of the goods.
    expect(r.body).toMatchObject({ supplierName: s.body.name, count: 15, priced: true, voided: false, totalIrr: '44000000', items: [{ variantId: a, unitIrr: '2000000', landedIrr: '2200000' }, { variantId: b, landedIrr: '4400000' }] }); expect(r.body.number).toMatch(/^BUY-\d{4,}$/)
    expect([await stock(a), await cost(a), await stock(b), await cost(b)]).toEqual([20, 1_600_000, 5, 4_400_000])
    expect(await w.db.inventoryMovement.findMany({ where: { operationId: r.body.id }, select: { reason: true, note: true } })).toEqual([1, 2].map(() => ({ reason: 'RECEIPT', note: r.body.number })))
    expect((await w.db.priceHistory.findFirst({ where: { variantId: a }, orderBy: { id: 'desc' } }))).toMatchObject({ reason: 'PURCHASE', costIrr: 1_600_000n })
    const undone = await back(owner, r.body.id); expect(undone.body, undone.text).toMatchObject({ voided: true, voidReason: 'اشتباه ثبت شد' }); expect([await stock(a), await cost(a), await stock(b), await cost(b)]).toEqual([10, 1_000_000, 0, null])
    expect((await back(owner, r.body.id)).body.code).toBe('INVALID_STATE'); expect((await back(owner, randomUUID())).status).toBe(404)
  })
  it('the same request ten times at once is one purchase; the same key for something else is refused', async () => {
    const g = await putGoods(w.db, [{ onHand: 1, cost: 1000 }]), v = g.variants[0]!.id, key = randomUUID(), all = await Promise.all(Array.from({ length: 10 }, () => buy(owner, [{ variantId: v, qty: 1, unitIrr: '3000' }], {}, key)))
    expect(new Set(all.map((r) => `${r.status} ${r.body.number}`)).size).toBe(1); expect([all[0]!.status, await stock(v), await cost(v)]).toEqual([200, 2, 2000])
    expect((await buy(owner, [{ variantId: v, qty: 2, unitIrr: '3000' }], {}, key)).body.code).toBe('KEY_REUSED'); expect((await buy(store.client, [{ variantId: v, qty: 1 }], {}, key)).body.code).toBe('KEY_REUSED')
    const used = randomUUID(); await owner.post('/admin/inventory/adjustments', { reason: 'RECEIPT', items: [{ variantId: v, delta: 1 }] }, { 'Idempotency-Key': used }); expect((await buy(owner, [{ variantId: v, qty: 1 }], {}, used)).body.code).toBe('KEY_REUSED')
    for (const k of ['', 'x']) expect((await buy(owner, [{ variantId: v, qty: 1 }], {}, k)).body.errors[0].field).toBe('Idempotency-Key')
  })
  it('two purchases at once average one after the other, and nobody waits for ever', async () => {
    const g = await putGoods(w.db, [{ onHand: 10, cost: 1000 }, { onHand: 10, cost: 1000 }]), [a, b] = g.variants.map((v) => v.id) as [string, string], line = (variantId: string, unitIrr: string) => ({ variantId, qty: 10, unitIrr })
    const all = await Promise.all([buy(owner, [line(a, '1000'), line(b, '4000')]), buy(owner, [line(b, '4000'), line(a, '1000')]), owner.put('/admin/variants/costs', { items: [{ id: a, version: 99, costIrr: '5' }] }), buy(owner, [line(b, '1000')])])
    expect(all.map((r) => r.status)).toEqual([200, 200, 409, 200]); expect([await stock(a), await stock(b), await cost(a)]).toEqual([30, 40, 1000]); expect(Math.abs((await cost(b))! - 2500)).toBeLessThanOrEqual(20) // rounded to whole tomans at each step
    expect((await checkLedger(w.db)).filter((r) => [a, b].includes(r.variantId))).toEqual([])
  })
  it('without the right to buying prices goods can be received, but no price is written, seen or changed (D-29)', async () => {
    const g = await putGoods(w.db, [{ onHand: 2, cost: 7_654_320 }]), v = g.variants[0]!.id
    expect((await buy(store.client, [{ variantId: v, qty: 3, unitIrr: '1000' }])).status).toBe(403); const r = await buy(store.client, [{ variantId: v, qty: 3 }]); expect(r.status, r.text).toBe(200)
    expect([r.body.priced, 'totalIrr' in r.body, 'unitIrr' in r.body.items[0], await stock(v), await cost(v)]).toEqual([false, false, false, 5, 7_654_320])
    const priced = await buy(finance.client, [{ variantId: v, qty: 5, unitIrr: '1234560' }]); expect(priced.status, priced.text).toBe(200)
    for (const path of [`/admin/purchases/${priced.body.id}`, '/admin/purchases']) { const seen = await store.client.get(path); expect(seen.status).toBe(200); expect(seen.text).not.toMatch(/1234560|Irr/) }
    expect((await back(store.client, priced.body.id)).status).toBe(403); expect((await back(store.client, r.body.id)).status).toBe(200)
    expect(JSON.stringify(await w.db.auditLog.findMany({ where: { entityId: priced.body.id }, select: { before: true, after: true } }))).not.toContain('1234560')
  })
  it('is not taken back when the goods are gone or promised', async () => {
    const g = await putGoods(w.db, [{ onHand: 0 }]), v = g.variants[0]!.id, r = await buy(owner, [{ variantId: v, qty: 5, unitIrr: '1000' }])
    await owner.post('/admin/inventory/adjustments', { reason: 'DAMAGE', note: 'خراب شد', items: [{ variantId: v, delta: -1 }] }, { 'Idempotency-Key': randomUUID() })
    expect((await back(owner, r.body.id)).body).toMatchObject({ status: 409, code: 'NOT_ENOUGH_STOCK' }); expect([await stock(v), await cost(v), (await owner.get(`/admin/purchases/${r.body.id}`)).body.voided]).toEqual([4, 1000, false])
  })
  it('refuses what cannot be meant', async () => {
    const g = await putGoods(w.db, [{}, {}]), [a, b] = g.variants.map((v) => v.id) as [string, string], line = { variantId: a, qty: 1 }, tomorrow = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10)
    const field = async (items: object[], more: object = {}) => { const r = await buy(owner, items, more); expect(r.status, r.text).toBe(422); return r.body.errors[0].field as string }
    expect(await field([{ ...line, unitIrr: '10' }, { variantId: b, qty: 1 }])).toBe('items.1.unitIrr'); expect(await field([line], { extraIrr: '100' })).toBe('extraIrr'); expect(await field([line], { supplierId: randomUUID() })).toBe('supplierId')
    expect(await field([line, line])).toContain('items'); expect(await field([{ variantId: randomUUID(), qty: 1 }])).toBe('items.0.variantId'); expect(await field([])).toContain('items')
    for (const boughtOn of [tomorrow, '2026-02-30', '2019-12-31', 'x', null]) expect(await field([line], { boughtOn })).toBe('boughtOn')
    for (const bad of [{ qty: 0 }, { qty: 1.5 }, { unitIrr: '5' }, { unitIrr: '-10' }, { unitIrr: 10 }]) expect((await buy(owner, [{ ...line, ...bad }])).status, JSON.stringify(bad)).toBe(422)
    expect(await stock(a)).toBe(0)
  })
  it('suppliers: a name once, no lost changes, switched off is not offered for a new purchase', async () => {
    const name = `تأمین ${randomUUID().slice(0, 6)}`, s = (await owner.post('/admin/suppliers', { name, isActive: true })).body, g = await putGoods(w.db, [{}])
    expect((await owner.post('/admin/suppliers', { name, isActive: true })).body.code).toBe('DUPLICATE'); expect((await owner.put(`/admin/suppliers/${s.id}`, { name, isActive: false, version: 9 })).body.code).toBe('VERSION_CONFLICT')
    expect((await owner.put(`/admin/suppliers/${s.id}`, { name, isActive: false, version: 1 })).body).toMatchObject({ isActive: false, version: 2 }); expect((await buy(owner, [{ variantId: g.variants[0]!.id, qty: 1 }], { supplierId: s.id })).body.errors[0].field).toBe('supplierId')
  })
  it('goods are found for a form by name and code; the stock only for those who may see it', async () => {
    const g = await putGoods(w.db, [{ onHand: 4, price: 990_000 }]), by = async (c: Client, q: string) => (await c.get(`/admin/goods?${q}`)).body
    expect(await by(owner, `q=${encodeURIComponent(g.name)}`)).toMatchObject([{ variantId: g.variants[0]!.id, productName: g.name, priceIrr: '990000', available: 4, forSale: true }]); expect(await by(finance.client, `code=${g.variants[0]!.sku.toLowerCase()}`)).toMatchObject([{ available: null }]); expect(await by(owner, 'code=NOTHING')).toEqual([])
  })
})

describe('expenses', () => {
  const spend = (c: Client, more: object = {}, key: string = randomUUID()) => c.post('/admin/expenses', { spentOn: today(), kind: 'RENT', title: 'اجاره‌ی دی', amountIrr: '50000000', ...more }, { 'Idempotency-Key': key })
  it('are recorded once, corrected and taken back; the sum is right', async () => {
    const day = '2021-03-04', key = randomUUID(), sum = async () => (await finance.client.get(`/admin/expenses?from=${day}&to=${day}`)).body
    const all = await Promise.all(Array.from({ length: 5 }, () => spend(finance.client, { spentOn: day }, key))); expect(all.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]); await spend(finance.client, { spentOn: day, kind: 'BILLS', amountIrr: '1000' })
    expect(await sum()).toMatchObject({ total: 2, sumIrr: '50001000' }); expect((await spend(finance.client, { spentOn: day, title: 'چیز دیگر' }, key)).body.code).toBe('KEY_REUSED')
    const e = all[0]!.body, body = { spentOn: day, kind: 'RENT', title: 'اجاره', amountIrr: '40000000' }; expect((await finance.client.put(`/admin/expenses/${e.id}`, { ...body, version: 7 })).body.code).toBe('VERSION_CONFLICT')
    expect((await finance.client.put(`/admin/expenses/${e.id}`, { ...body, version: 1 })).body).toMatchObject({ amountIrr: '40000000', version: 2 }); expect((await sum()).sumIrr).toBe('40001000')
    const v = () => finance.client.post(`/admin/expenses/${e.id}/void`, { reason: 'دو بار ثبت شد', version: 2 }), two = await Promise.all([v(), v()]); expect(two.map((r) => r.status).sort()).toEqual([200, 409]); expect(await sum()).toMatchObject({ total: 2, sumIrr: '1000' })
    expect((await finance.client.put(`/admin/expenses/${e.id}`, { ...body, version: 3 })).body.code).toBe('INVALID_STATE'); expect((await finance.client.get(`/admin/expenses?from=${day}&to=${day}&kind=BILLS`)).body.total).toBe(1)
  })
  it('refuses what cannot be meant', async () => { for (const bad of [{ amountIrr: '0' }, { amountIrr: '15' }, { kind: 'X' }, { title: ' ' }, { spentOn: '2099-01-01' }]) expect((await spend(finance.client, bad)).status, JSON.stringify(bad)).toBe(422) })
})

describe('the rules hold below the program', () => {
  it('nothing recorded is changed or deleted, nor taken back twice', async () => {
    const g = await putGoods(w.db, [{}]), r = await buy(owner, [{ variantId: g.variants[0]!.id, qty: 2, unitIrr: '1000' }]), id = r.body.id as string, no = (sql: string) => expect(asApp((c) => c.query(sql, [id])), sql).rejects.toThrow()
    await no('UPDATE purchases SET goods_irr = 1 WHERE id = $1'); await no('DELETE FROM purchases WHERE id = $1'); await no('UPDATE purchase_items SET qty = 9 WHERE purchase_id = $1'); await no('DELETE FROM purchase_items WHERE purchase_id = $1'); await no(`UPDATE purchases SET void_reason = 'x' WHERE id = $1`); await no('DELETE FROM expenses WHERE id = $1 OR true')
    await back(owner, id); await no(`UPDATE purchases SET void_reason = 'again' WHERE id = $1`)
  })
})
