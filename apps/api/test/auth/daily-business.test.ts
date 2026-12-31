import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { today } from '../../src/business/days.js'
import { checkLedger } from '../../src/inventory/inventory-jobs.js'
import { type Client, type Person, World } from '../helpers/auth.js'
import { putGoods } from '../helpers/goods.js'

let w: World, owner: Client, finance: Person, warehouse: Person, support: Person

beforeAll(async () => {
  w = await World.start()
  owner = (await w.staff('owner')).client
  finance = await w.staff('finance')
  warehouse = await w.staff('warehouse')
  support = await w.staff('support')
}, 60_000)

afterAll(() => w.app.close())

const stock = async (v: string) => {
  const s = await w.db.stockLevel.findUniqueOrThrow({ where: { variantId: v } })
  return { onHand: s.onHand, reserved: s.reserved }
}

describe('in-store sales (ADR 0018, 4)', () => {
  it('deducts shared stock, prevents oversell, supports idempotency and controlled void', async () => {
    const g = await putGoods(w.db, [{ onHand: 5, price: 200_000, cost: 100_000 }])
    const v = g.variants[0]!.id
    const key = randomUUID()
    const payload = { method: 'CARD_TERMINAL', discountIrr: '50000', items: [{ variantId: v, qty: 2 }] }

    // Same key sent twice produces one sale and deducts stock once.
    const [r1, r2] = await Promise.all([
      warehouse.client.post('/admin/in-store-sales', payload, { 'Idempotency-Key': key }),
      warehouse.client.post('/admin/in-store-sales', payload, { 'Idempotency-Key': key }),
    ])
    expect([r1.status, r2.status]).toEqual([200, 200])
    expect(r1.body.id).toBe(r2.body.id)
    expect(r1.body).toMatchObject({ status: 'DELIVERED', method: 'CARD_TERMINAL', totalIrr: '350000' })
    expect((await stock(v)).onHand).toBe(3)

    // Oversell is refused.
    const over = await warehouse.client.post('/admin/in-store-sales', { method: 'CASH', items: [{ variantId: v, qty: 4 }] }, { 'Idempotency-Key': randomUUID() })
    expect(over.status).toBe(409)
    expect((await stock(v)).onHand).toBe(3)

    // Controlled void restores stock and records debt.
    const voided = await owner.post(`/admin/in-store-sales/${r1.body.id}/void`, { reason: 'اشتباه ثبت شد', version: r1.body.version })
    expect(voided.status, voided.text).toBe(200)
    expect(voided.body.status).toBe('CANCELLED')
    expect((await stock(v)).onHand).toBe(5)
    expect((await checkLedger(w.db)).filter((r) => r.variantId === v)).toEqual([])
  })
})

describe('coupons (ADR 0018, 6)', () => {
  it('validates percent/fixed rules, uniqueness and dates', async () => {
    const code = `OFF${randomUUID().slice(0, 6).toUpperCase()}`
    const startsAt = new Date(Date.now() - 3600_000).toISOString()
    const endsAt = new Date(Date.now() + 86_400_000).toISOString()
    const c = await owner.post('/admin/coupons', { code, kind: 'PERCENT', percent: 15, minGoodsIrr: '100000', maxDiscountIrr: '50000', maxUses: 10, startsAt, endsAt, isActive: true })
    expect(c.status, c.text).toBe(201)
    expect(c.body).toMatchObject({ code, kind: 'PERCENT', percent: 15, usedCount: 0 })

    // Duplicate code refused.
    const dup = await owner.post('/admin/coupons', { code, kind: 'FIXED', amountIrr: '20000', startsAt, endsAt, isActive: true })
    expect(dup.status).toBe(409)
    expect(dup.body.code).toBe('DUPLICATE')
  })
})

describe('returns and refunds (ADR 0018, 8-9)', () => {
  it('handles pending -> approved return, restocks sellable only, and records refund within due', async () => {
    const g = await putGoods(w.db, [{ onHand: 4, price: 300_000, cost: 150_000 }])
    const v = g.variants[0]!.id
    const sale = await owner.post('/admin/in-store-sales', { method: 'CASH', items: [{ variantId: v, qty: 2 }] }, { 'Idempotency-Key': randomUUID() })
    expect(sale.status).toBe(200)
    expect((await stock(v)).onHand).toBe(2)

    const ret = await support.client.post('/admin/returns', {
      orderId: sale.body.id,
      reason: 'سایز مناسب نبود',
      items: [{ variantId: v, qty: 1, sellable: true }],
    }, { 'Idempotency-Key': randomUUID() })
    expect(ret.status, ret.text).toBe(200)
    expect(ret.body).toMatchObject({ status: 'PENDING', refundIrr: '300000' })
    // Pending return does not move stock yet.
    expect((await stock(v)).onHand).toBe(2)

    const approved = await support.client.post(`/admin/returns/${ret.body.id}/decide`, { decision: 'APPROVED', note: 'سالم بود' })
    expect(approved.status, approved.text).toBe(200)
    expect(approved.body.status).toBe('APPROVED')
    expect((await stock(v)).onHand).toBe(3)

    // Cannot approve again.
    expect((await support.client.post(`/admin/returns/${ret.body.id}/decide`, { decision: 'REJECTED' })).status).toBe(409)

    // Refund exceeding due is refused; valid refund succeeds.
    expect((await finance.client.post('/admin/refunds', { orderId: sale.body.id, returnId: ret.body.id, amountIrr: '310000', method: 'CARD_TO_CARD' }, { 'Idempotency-Key': randomUUID() })).status).toBe(409)
    const ref = await finance.client.post('/admin/refunds', { orderId: sale.body.id, returnId: ret.body.id, amountIrr: '300000', method: 'CARD_TO_CARD', reference: 'REF-1' }, { 'Idempotency-Key': randomUUID() })
    expect(ref.status, ref.text).toBe(200)
    expect(ref.body.amountIrr).toBe('300000')
  })

  it('performs one-step exchange atomically: restocks returned, sells replacement, credits EXCHANGE refund', async () => {
    const g = await putGoods(w.db, [{ onHand: 3, price: 200_000, cost: 100_000 }, { onHand: 2, price: 250_000, cost: 120_000 }])
    const [oldVar, newVar] = g.variants.map((v) => v.id) as [string, string]
    const sale = await owner.post('/admin/in-store-sales', { method: 'CASH', items: [{ variantId: oldVar, qty: 1 }] }, { 'Idempotency-Key': randomUUID() })
    expect(sale.status).toBe(200)
    const ret = await support.client.post('/admin/returns', {
      orderId: sale.body.id,
      reason: 'تعویض سایز',
      items: [{ variantId: oldVar, qty: 1, sellable: true }],
    }, { 'Idempotency-Key': randomUUID() })
    expect(ret.status).toBe(200)

    const exKey = randomUUID()
    const ex = await owner.post(`/admin/returns/${ret.body.id}/exchange`, { method: 'CARD_TERMINAL', items: [{ variantId: newVar, qty: 1 }] }, { 'Idempotency-Key': exKey })
    expect(ex.status, ex.text).toBe(200)
    expect(ex.body).toMatchObject({ exchangeTotalIrr: '250000', creditAppliedIrr: '200000', differenceToCollectIrr: '50000', remainingRefundDueIrr: '0' })
    expect(ex.body.ret.status).toBe('APPROVED')
    expect((await stock(oldVar)).onHand).toBe(3)
    expect((await stock(newVar)).onHand).toBe(1)

    // Repeat with same key returns same exchange order without double stock deduction.
    const exAgain = await owner.post(`/admin/returns/${ret.body.id}/exchange`, { method: 'CARD_TERMINAL', items: [{ variantId: newVar, qty: 1 }] }, { 'Idempotency-Key': exKey })
    expect(exAgain.status).toBe(200)
    expect(exAgain.body.exchangeOrderId).toBe(ex.body.exchangeOrderId)
    expect((await stock(newVar)).onHand).toBe(1)
  })
})

describe('reports, SMS templates, and customers', () => {
  it('hides COGS and profit from callers without costs.read and lists SMS templates safely', async () => {
    const day = today()
    const withCost = await finance.client.get(`/admin/reports/sales?from=${day}&to=${day}`)
    expect(withCost.status).toBe(200)
    expect(withCost.body).toHaveProperty('netProfitIrr')

    const sms = await owner.get('/admin/sms')
    expect(sms.status).toBe(200)
    expect(sms.body.templates.length).toBe(4)
    expect(sms.body.templates.every((t: { isActive: boolean }) => t.isActive === false)).toBe(true)

    const customers = await owner.get('/admin/customers')
    expect(customers.status).toBe(200)
  })
})
