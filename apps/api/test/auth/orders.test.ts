import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { checkLedger, checkReservations } from '../../src/inventory/inventory-jobs.js'
import { JobQueue } from '../../src/jobs/job-queue.js'
import { ask, type Gateway, GATEWAY } from '../../src/orders/gateway.js'
import { settleOrder } from '../../src/orders/order-jobs.js'
import { PaymentsService } from '../../src/orders/payments.service.js'
import { asApp, asMigrator } from '../helpers/app.js'
import { type Client, World } from '../helpers/auth.js'
import { putGoods } from '../helpers/goods.js'
import { rowsOf } from '../helpers/jobs.js'

let w: World, owner: Client, method: string
const MIN = 60_000, SHIPPING = 450_000
beforeAll(async () => {
  w = await World.start(); owner = (await w.staff('owner')).client
  method = (await owner.post('/admin/shipping-methods', { name: `پست ${randomUUID().slice(0, 6)}`, priceIrr: String(SHIPPING), sortOrder: 1, isActive: true })).body.id
}, 60_000)
afterAll(() => w.app.close())

const ADDRESS = { title: 'خانه', recipient: 'مریم کریمی', phone: '09121112233', province: 'یزد', city: 'میبد', street: 'خیابان بهار، پلاک ۴', postalCode: '1234567890' }
interface Buyer { client: Client; id: string; address: string }
async function buyer(...lines: [string, number][]): Promise<Buyer> {
  const { client, id } = await w.customer(), address = (await client.post('/me/addresses', ADDRESS)).body.id as string
  for (const [v, qty] of lines) { const r = await client.put(`/cart/items/${v}`, { qty }); if (r.status !== 200) throw new Error(r.text) }
  return { client, id, address }
}
const order = (b: Buyer, total: number, key: string = randomUUID(), more: object = {}) => b.client.post('/checkout/orders', { addressId: b.address, methodId: method, expectedTotalIrr: String(total), termsAccepted: true, ...more }, { 'Idempotency-Key': key })
/** A customer with an order for this many pieces of new goods. */
async function placed(o: { onHand?: number; qty?: number; price?: number } = {}) {
  const { onHand = 5, qty = 2, price = 1_000_000 } = o, g = await putGoods(w.db, [{ onHand, price, cost: 600_000 }]), v = g.variants[0]!.id, b = await buyer([v, qty]), r = await order(b, price * qty + SHIPPING)
  if (r.status !== 200) throw new Error(r.text)
  const number = r.body.number as string, token = (r.body.payUrl as string).split('/').pop()!, { id } = await w.db.order.findUniqueOrThrow({ where: { number } })
  return { ...b, v, number, token, orderId: id, path: `/me/orders/${number}`, total: price * qty + SHIPPING }
}
const bank = (token: string, outcome: string) => w.shop().post(`/payments/test-gateway/${token}`, { outcome })
/** Past the page of the bank: what a real gateway may do on its own. */
const says = (token: string, outcome: string, received: number | null = null) => asApp((c) => c.query('UPDATE test_gateway_payments SET outcome=$2, received_irr=$3 WHERE token=$1', [token, outcome, received]))
const stock = async (v: string) => { const s = await w.db.stockLevel.findUniqueOrThrow({ where: { variantId: v } }); return [s.onHand, s.reserved] }
const sales = (id: string) => w.db.inventoryMovement.count({ where: { operationId: id, reason: 'SALE' } })
const row = (id: string) => w.db.order.findUniqueOrThrow({ where: { id }, include: { payments: true } })
const pay = () => w.app.get(PaymentsService)
const later = (minutes: number) => Date.now() + minutes * MIN
const staffOrder = async (id: string) => (await owner.get(`/admin/orders/${id}`)).body

describe('from the cart to the paid order', () => {
  it('quote, order, payment, invoice: every number is the server’s, and the cart is empty afterwards', async () => {
    const g = await putGoods(w.db, [{ price: 900_000, former: 1_000_000, cost: 543_217, onHand: 4 }]), v = g.variants[0]!, b = await buyer([v.id, 3]), total = 2_700_000 + SHIPPING
    expect((await b.client.get('/checkout')).body).toMatchObject({ open: true, methods: [], totalIrr: null, cart: { totalIrr: '2700000', ready: true } })
    const quote = await b.client.get(`/checkout?addressId=${b.address}&methodId=${method}`); expect(quote.body).toMatchObject({ open: true, shippingIrr: String(SHIPPING), totalIrr: String(total) }); expect(quote.body.methods.some((m: { id: string }) => m.id === method)).toBe(true); expect(await stock(v.id)).toEqual([4, 0])
    const place = (await b.client.get(`/checkout?province=${encodeURIComponent('یزد')}&methodId=${method}`)).body; expect([place.provider, place.totalIrr]).toEqual(['sandbox', String(total)]); expect((await b.client.get('/checkout?province=x')).status).toBe(422)
    const r = await order(b, total); expect(r.status, r.text).toBe(200); expect(r.body.number).toMatch(/^FES-\d{6,}$/); expect(await stock(v.id)).toEqual([4, 3]); expect((await b.client.get('/cart')).body.lines).toEqual([])
    const token = r.body.payUrl.split('/').pop(); expect((await w.shop().get(`/payments/test-gateway/${token}`)).body).toEqual({ amountIrr: String(total), orderNumber: r.body.number, outcome: 'PENDING', open: true })
    const path = `/me/orders/${r.body.number}`; expect((await b.client.get(path)).body).toMatchObject({ status: 'PENDING_PAYMENT', canPay: true, awaiting: false, payOpen: true, canCancel: true, payment: null })
    expect((await bank(token, 'PAID')).status).toBe(204); expect((await bank(token, 'FAILED')).body.code).toBe('INVALID_STATE')
    expect((await b.client.get(path)).body.status).toBe('PENDING_PAYMENT') // until the server itself has asked
    const done = await b.client.post(`${path}/payment/check`); expect(done.status, done.text).toBe(200)
    expect(done.body).toMatchObject({ status: 'PAID', canPay: false, canCancel: false, itemsGrossIrr: '3000000', discountIrr: '300000', shippingIrr: String(SHIPPING), totalIrr: String(total), refundDueIrr: '0', count: 3, shipTo: { recipient: 'مریم کریمی', city: 'میبد' }, items: [{ slug: g.slug, name: g.name, qty: 3, unitPriceIrr: '900000', unitGrossIrr: '1000000', lineTotalIrr: '2700000', picture: { width: 800 } }], payment: { provider: 'sandbox' }, steps: [{ status: 'PENDING_PAYMENT' }, { status: 'PAID' }] })
    expect(done.text).not.toContain('543217'); expect(await stock(v.id)).toEqual([1, 0])
    expect((await b.client.get('/me/orders')).body).toMatchObject({ total: 1, items: [{ number: r.body.number, status: 'PAID' }] })
    expect((await b.client.post(`${path}/cancel`)).body.code).toBe('INVALID_STATE')
  })
  it('believes nothing from the browser (criterion 10)', async () => {
    const g = await putGoods(w.db, [{ price: 1_000_000, onHand: 5 }]), v = g.variants[0]!.id, b = await buyer([v, 1])
    expect((await order(b, 1000)).body).toMatchObject({ status: 409, code: 'PRICE_CHANGED', totalIrr: String(1_000_000 + SHIPPING) })
    for (const more of [{ termsAccepted: false }, { totalIrr: '1' }, { items: [] }, { expectedTotalIrr: 1 }, { methodId: 'x' }]) expect((await order(b, 1_450_000, randomUUID(), more)).status, JSON.stringify(more)).toBe(422)
    for (const key of ['', 'abc']) expect((await order(b, 1_450_000, key)).body.errors[0].field).toBe('Idempotency-Key')
    await asApp((c) => c.query('UPDATE product_variants SET price_irr=1200000 WHERE id=$1', [v])); expect((await order(b, 1_450_000)).body.code).toBe('PRICE_CHANGED')
    expect((await order(b, 1_650_000, randomUUID(), { methodId: randomUUID() })).body.code).toBe('METHOD_UNAVAILABLE')
    expect([await stock(v), await w.db.order.count({ where: { customerId: b.id } })]).toEqual([[5, 0], 0])
    expect((await order(await buyer(), SHIPPING)).body.code).toBe('CART_EMPTY')
    await asApp((c) => c.query(`UPDATE products SET status='ARCHIVED' WHERE id=$1`, [g.productId])); expect((await order(b, 1_650_000)).body).toMatchObject({ code: 'NOT_FOR_SALE', errors: [{ field: v, code: 'GONE' }] })
  })
  it('without a gateway the checkout is closed and the test gateway does not exist', async () => {
    const none = await World.start({ PAYMENT_PROVIDER: 'none' })
    try {
      const { client } = await none.customer(); expect((await client.get('/checkout')).body.open).toBe(false)
      expect((await client.post('/checkout/orders', { addressId: randomUUID(), methodId: method, expectedTotalIrr: '1', termsAccepted: true }, { 'Idempotency-Key': randomUUID() })).body.code).toBe('CHECKOUT_CLOSED'); expect((await client.get('/payments/test-gateway/x')).status).toBe(404)
    } finally { await none.app.close() }
  }, 60_000)
})

describe('at the same moment', () => {
  it('ten customers for the last piece: one order, nine refusals (criterion 1)', async () => {
    const g = await putGoods(w.db, [{ onHand: 1, price: 1_000_000 }]), v = g.variants[0]!.id, all: Buyer[] = []; for (let i = 0; i < 10; i++) all.push(await buyer([v, 1]))
    const r = await Promise.all(all.map((b) => order(b, 1_450_000))); expect(r.filter((x) => x.status === 200)).toHaveLength(1)
    for (const x of r.filter((y) => y.status !== 200)) expect(x.body).toMatchObject({ status: 409, code: 'OUT_OF_STOCK', errors: [{ field: v }] })
    expect(await stock(v)).toEqual([1, 1])
  }, 60_000)
  it('the same request twenty times: one order and one attempt; the key with other content is refused (criterion 2)', async () => {
    const g = await putGoods(w.db, [{ onHand: 50, price: 1_000_000 }]), v = g.variants[0]!.id, b = await buyer([v, 2]), key = randomUUID()
    const r = await Promise.all(Array.from({ length: 20 }, () => order(b, 2_450_000, key))); for (const x of r) expect(x.status, x.text).toBe(200)
    expect(new Set(r.map((x) => x.body.number)).size).toBe(1); expect(new Set(r.map((x) => x.body.payUrl)).size).toBe(1); expect(await stock(v)).toEqual([50, 2])
    const o = await w.db.order.findMany({ where: { customerId: b.id }, include: { payments: true } }); expect([o.length, o[0]!.payments.length]).toEqual([1, 1])
    expect((await order(b, 2_450_001, key)).body.code).toBe('KEY_REUSED')
  })
  it('twenty returns from the bank: one success and one sale (criterion 3)', async () => {
    const p = await placed(); await bank(p.token, 'PAID')
    const r = await Promise.all(Array.from({ length: 20 }, () => p.client.copy().post(`${p.path}/payment/check`))); for (const x of r) expect(x.body.status, x.text).toBe('PAID')
    expect([await stock(p.v), await sales(p.orderId)]).toEqual([[3, 0], 1]); const o = await row(p.orderId); expect([o.receivedIrr, o.refundDueIrr]).toEqual([BigInt(p.total), 0n])
  })
  it('the end of the time, the customer’s cancel and the confirmed payment together: one result, nothing lost', async () => {
    for (let i = 0; i < 5; i++) {
      const p = await placed({ onHand: 2 }); await says(p.token, 'PAID')
      await Promise.all([pay().settle(p.orderId, later(16)), p.client.post(`${p.path}/cancel`), p.client.post(`${p.path}/payment/check`), pay().settle(p.orderId, later(16))])
      expect([(await row(p.orderId)).status, await stock(p.v), await sales(p.orderId)]).toEqual(['PAID', [0, 0], 1])
    }
  })
  it('at most three unpaid orders', async () => {
    const g = await putGoods(w.db, [{ onHand: 50, price: 1_000_000 }]), v = g.variants[0]!.id, b = await buyer(); let made = 0
    for (let i = 0; i < 4; i++) { await b.client.put(`/cart/items/${v}`, { qty: 1 }); const r = await order(b, 1_450_000); if (r.status === 200) made++; else expect(r.body.code).toBe('TOO_MANY_UNPAID') }
    expect([made, await stock(v)]).toEqual([3, [50, 3]])
  })
})

describe('the job that looks after an order', () => {
  it('is written together with the order, and each look writes the next one once', async () => {
    const p = await placed(), of = async () => (await rowsOf('orders.settle')).filter((r) => JSON.stringify(r.data).includes(p.orderId)); expect(await of()).toHaveLength(1)
    const run = () => settleOrder(w.db, pay(), w.app.get(JobQueue), { orderId: p.orderId, turn: 0 }, { requestId: 'test' }); await run(); await run()
    const rows = await of(); expect(rows).toHaveLength(2); expect(Math.max(...rows.map((r) => +r.start_after))).toBe(+(await row(p.orderId)).expiresAt + 30_000)
  })
  it('finishes the order of a customer who paid and closed the browser (criterion 4)', async () => {
    const p = await placed(); await bank(p.token, 'PAID'); expect(await pay().settle(p.orderId)).toBeNull(); expect([(await row(p.orderId)).status, await stock(p.v)]).toEqual(['PAID', [3, 0]])
  })
  it('frees the goods when nobody pays, and not a moment earlier (criterion 5)', async () => {
    const p = await placed(); await pay().settle(p.orderId, later(14)); expect(await stock(p.v)).toEqual([5, 2])
    await pay().settle(p.orderId, later(16)); expect([(await row(p.orderId)).status, await stock(p.v), await sales(p.orderId)]).toEqual(['EXPIRED', [5, 0], 0])
    expect((await p.client.post(`${p.path}/payment`)).body.code).toBe('INVALID_STATE'); expect(await pay().settle(p.orderId, later(80))).toBeNull()
  })
  it('keeps the goods while the gateway is silent, and shows the order to a person after an hour (criterion 6)', async () => {
    const p = await placed(); await bank(p.token, 'SILENT')
    expect((await p.client.post(`${p.path}/cancel`)).body.code).toBe('PAYMENT_UNKNOWN'); expect(await pay().settle(p.orderId, later(16))).not.toBeNull(); expect([(await row(p.orderId)).status, await stock(p.v)]).toEqual(['PENDING_PAYMENT', [5, 2]])
    expect(await pay().settle(p.orderId, later(76))).not.toBeNull(); expect([(await row(p.orderId)).status, await stock(p.v)]).toEqual(['PAYMENT_REVIEW', [5, 2]]); expect(await pay().settle(p.orderId, later(60 * 25))).toBeNull()
    const { version } = await staffOrder(p.orderId), no = { reason: 'مشتری منصرف شد', version }; expect((await owner.post(`/admin/orders/${p.orderId}/cancel`, no)).body.code).toBe('PAYMENT_UNKNOWN')
    await says(p.token, 'PAID'); const r = await owner.post(`/admin/orders/${p.orderId}/payment/check`); expect(r.body.status, r.text).toBe('PAID'); expect([await stock(p.v), await sales(p.orderId)]).toEqual([[3, 0], 1])
  })
  it('a person may let the goods go without an answer, expressly; money that comes later is seen', async () => {
    const p = await placed(); await bank(p.token, 'SILENT'); const { version } = await staffOrder(p.orderId)
    expect((await owner.post(`/admin/orders/${p.orderId}/cancel`, { reason: 'درگاه جواب نمی‌دهد', version, withoutAnswer: true })).body).toMatchObject({ status: 'CANCELLED', payments: [{ status: 'CANCELLED', endedByUs: true }] }); expect(await stock(p.v)).toEqual([5, 0])
    await says(p.token, 'PAID'); await pay().settle(p.orderId, later(80)); const o = await row(p.orderId); expect([o.status, o.receivedIrr]).toEqual(['PAYMENT_REVIEW', BigInt(p.total)])
  })
  it('a gateway that is still silent after the end is asked for a day, also when the looks of the order were over; then a person gets it, once', async () => {
    const p = await placed(); await bank(p.token, 'SILENT'); expect(await pay().settle(p.orderId, later(76))).not.toBeNull(); expect(await pay().settle(p.orderId, later(60 * 25))).toBeNull(); expect((await row(p.orderId)).status).toBe('PAYMENT_REVIEW')
    const { version } = await staffOrder(p.orderId); expect((await owner.post(`/admin/orders/${p.orderId}/cancel`, { reason: 'درگاه جواب نمی‌دهد', version, withoutAnswer: true })).body.status).toBe('CANCELLED')
    const jobs = await asApp((c) => c.query(`SELECT data->'data'->>'turn' AS turn FROM pgboss.job WHERE name = 'orders.settle' AND data->'data'->>'orderId' = $1`, [p.orderId])); expect(jobs.rows.map((r) => r.turn)).toContain('500')
    expect(await pay().settle(p.orderId, later(70))).toEqual(expect.any(Date)); expect(await pay().settle(p.orderId, later(60 * 20))).toEqual(expect.any(Date)); expect((await row(p.orderId)).status).toBe('CANCELLED')
    await says(p.token, 'PAID'); await pay().settle(p.orderId, later(60 * 21)); const o = await row(p.orderId); expect([o.status, o.receivedIrr]).toEqual(['PAYMENT_REVIEW', BigInt(p.total)])
  })
  it('an expired order whose gateway never answers again is shown to a person after a day', async () => {
    const p = await placed(); expect(await pay().settle(p.orderId, later(16))).not.toBeNull(); expect((await row(p.orderId)).status).toBe('EXPIRED'); await says(p.token, 'SILENT')
    expect(await pay().settle(p.orderId, later(80))).toEqual(expect.any(Date)); expect((await row(p.orderId)).status).toBe('EXPIRED'); expect(await pay().settle(p.orderId, later(60 * 25))).toBeNull(); expect((await row(p.orderId)).status).toBe('PAYMENT_REVIEW')
    const { version } = await staffOrder(p.orderId); expect((await owner.post(`/admin/orders/${p.orderId}/cancel`, { reason: 'پولی نرسیده', version, withoutAnswer: true })).body.status).toBe('CANCELLED'); expect(await pay().settle(p.orderId, later(60 * 26))).toBeNull(); expect([(await row(p.orderId)).status, await stock(p.v)]).toEqual(['CANCELLED', [5, 0]])
  })
  it('cancelling out of such a review needs the express word too, and begins a new day of looking', async () => {
    const p = await placed(), turns = async () => (await asApp((c) => c.query(`SELECT (data->'data'->>'turn')::int AS turn FROM pgboss.job WHERE name = 'orders.settle' AND data->'data'->>'orderId' = $1 ORDER BY 1`, [p.orderId]))).rows.map((r) => r.turn as number)
    const cancel = async (more: object = {}) => owner.post(`/admin/orders/${p.orderId}/cancel`, { reason: 'پولی نرسیده', version: (await staffOrder(p.orderId)).version, ...more })
    expect((await cancel()).body.status).toBe('CANCELLED'); await says(p.token, 'SILENT'); await pay().settle(p.orderId, later(60 * 25)); expect((await row(p.orderId)).status).toBe('PAYMENT_REVIEW')
    expect((await cancel()).body.code).toBe('PAYMENT_UNKNOWN'); expect((await cancel({ withoutAnswer: true })).body.status).toBe('CANCELLED'); expect(await turns()).toEqual([0, 500, 550])
    await says(p.token, 'PAID'); await pay().settle(p.orderId, later(80)); expect((await row(p.orderId)).status).toBe('PAYMENT_REVIEW')
  })
  it('a customer who paid in the last second is told to wait, not to buy again', async () => {
    const p = await placed(); await asMigrator(async (c) => { await c.query('BEGIN'); await c.query('ALTER TABLE orders DISABLE TRIGGER orders_rules'); await c.query(`UPDATE orders SET expires_at = now() - interval '1 second' WHERE id=$1`, [p.orderId]); await c.query('ALTER TABLE orders ENABLE TRIGGER orders_rules'); await c.query('COMMIT') })
    expect((await p.client.post(`${p.path}/payment/check`)).body).toMatchObject({ status: 'PENDING_PAYMENT', awaiting: true, payOpen: false, canPay: false })
    await bank(p.token, 'PAID'); expect((await p.client.post(`${p.path}/payment/check`)).body).toMatchObject({ status: 'PAID', awaiting: false })
  })
  it('says whether a payment page can be gone on with, or whether nobody knows', async () => {
    const p = await placed(), see = async () => { const { awaiting, payOpen, canPay } = (await p.client.post(`${p.path}/payment/check`)).body; return [awaiting, payOpen, canPay] }
    expect(await see()).toEqual([false, true, true]); await bank(p.token, 'SILENT'); expect(await see()).toEqual([true, false, true])
  })
})

describe('money that does not fit', () => {
  it('late: a person decides, the stock is untouched until then (criterion 7)', async () => {
    const p = await placed({ onHand: 2 }); await pay().settle(p.orderId, later(16)); await says(p.token, 'PAID'); expect(await pay().settle(p.orderId, later(77))).toBeNull() // found although nobody came back
    const s = await staffOrder(p.orderId); expect([s.status, s.receivedIrr, await stock(p.v), await sales(p.orderId)]).toEqual(['PAYMENT_REVIEW', String(p.total), [2, 0], 0])
    const other = await buyer([p.v, 1]); const o = await order(other, 1_450_000); expect(o.status).toBe(200) // the goods are free: somebody else takes one
    expect((await owner.post(`/admin/orders/${p.orderId}/accept`, { version: s.version })).body.code).toBe('OUT_OF_STOCK'); expect(await stock(p.v)).toEqual([2, 1])
    await other.client.post(`/me/orders/${o.body.number}/cancel`); const yes = await owner.post(`/admin/orders/${p.orderId}/accept`, { version: s.version }); expect(yes.body.status, yes.text).toBe('PAID'); expect(await stock(p.v)).toEqual([0, 0])
  })
  it('another amount never pays the order; all of it is owed', async () => {
    const p = await placed(); await says(p.token, 'PAID', 1000); expect((await p.client.post(`${p.path}/payment/check`)).body).toMatchObject({ status: 'PAYMENT_REVIEW', refundDueIrr: '1000', payment: null }); expect(await stock(p.v)).toEqual([5, 2])
    const s = await staffOrder(p.orderId); expect((await owner.post(`/admin/orders/${p.orderId}/accept`, { version: s.version })).body.code).toBe('INVALID_STATE')
    expect((await owner.post(`/admin/orders/${p.orderId}/cancel`, { reason: 'مبلغ نادرست', version: s.version })).body).toMatchObject({ status: 'CANCELLED', refundDueIrr: '1000' }); expect(await stock(p.v)).toEqual([5, 0])
    expect((await owner.get(`/admin/orders?owed=true&q=${p.number}`)).body.items).toHaveLength(1)
  })
  it('another amount after the end is shown to a person as well', async () => {
    const p = await placed(); await pay().settle(p.orderId, later(16)); await says(p.token, 'PAID', 1000); await pay().settle(p.orderId, later(77)); const o = await row(p.orderId); expect([o.status, o.refundDueIrr]).toEqual(['PAYMENT_REVIEW', 1000n])
  })
  it('a second payment of one order is owed; a failed attempt may be followed by a new one', async () => {
    const p = await placed(); await bank(p.token, 'FAILED'); expect((await p.client.post(`${p.path}/payment/check`)).body).toMatchObject({ status: 'PENDING_PAYMENT', canPay: true, awaiting: false })
    const again = await p.client.post(`${p.path}/payment`), t2 = again.body.payUrl.split('/').pop(); expect(t2).not.toBe(p.token); expect((await p.client.post(`${p.path}/payment`)).body.payUrl).toBe(again.body.payUrl)
    await bank(t2, 'PAID'); expect((await p.client.post(`${p.path}/payment/check`)).body.status).toBe('PAID'); const [first] = (await row(p.orderId)).payments.filter((a) => a.token === p.token)
    await says(p.token, 'PAID'); await pay()['record'](first!, await ask(w.app.get<Gateway>(GATEWAY), p.token, { warn: vi.fn() } as never))
    const o = await row(p.orderId); expect([o.status, o.receivedIrr, o.refundDueIrr]).toEqual(['PAID', BigInt(p.total * 2), BigInt(p.total)]); expect(await sales(p.orderId)).toBe(1)
  })
  it('a gateway that cannot be reached: the order stands and can be paid afterwards', async () => {
    const g = await putGoods(w.db, [{ onHand: 3, price: 1_000_000 }]), b = await buyer([g.variants[0]!.id, 1]), gw = w.app.get<Gateway>(GATEWAY), broken = vi.spyOn(gw, 'start').mockRejectedValue(new Error('down'))
    let r; try { r = await order(b, 1_450_000) } finally { broken.mockRestore() }
    expect([r.status, r.body.payUrl]).toEqual([200, null]); expect((await b.client.post(`/me/orders/${r.body.number}/payment`)).body.payUrl).toContain('/payment/test/')
  })
})

describe('the shop', () => {
  it('sends an order step by step, only forward, never from a stale page, with a record', async () => {
    const p = await placed(), P = `/admin/orders/${p.orderId}`, step = (to: string, version: number, more: object = {}) => owner.post(`${P}/steps`, { to, version, ...more }); let v = (await staffOrder(p.orderId)).version
    expect((await step('PROCESSING', v)).body.code).toBe('INVALID_STATE'); await bank(p.token, 'PAID'); await p.client.post(`${p.path}/payment/check`); expect((await step('PROCESSING', v)).body.code).toBe('VERSION_CONFLICT'); v = (await staffOrder(p.orderId)).version
    expect((await step('SHIPPED', v)).body.code).toBe('INVALID_STATE'); v = (await step('PROCESSING', v)).body.version; v = (await step('SHIPPED', v, { trackingCode: '123456789012345678901234' })).body.version
    const fixed = await step('SHIPPED', v, { trackingCode: '999' }); expect(fixed.body, fixed.text).toMatchObject({ status: 'SHIPPED', trackingCode: '999' }); expect((await p.client.get(p.path)).body.trackingCode).toBe('999')
    expect((await owner.post(`${P}/cancel`, { reason: 'دیر شد', version: fixed.body.version })).body.code).toBe('INVALID_STATE'); const end = await step('DELIVERED', fixed.body.version); expect(end.body.steps.map((s: { status: string; staffName: string | null }) => [s.status, s.staffName !== null])).toEqual([['PENDING_PAYMENT', false], ['PAID', false], ['PROCESSING', true], ['SHIPPED', true], ['DELIVERED', true]])
    expect(await w.db.auditLog.count({ where: { entityId: p.orderId, action: 'order.step' } })).toBe(4)
  })
  it('cancels a paid order: the goods come back once, the money is owed (criterion 8)', async () => {
    const p = await placed(); await bank(p.token, 'PAID'); await p.client.post(`${p.path}/payment/check`); const { version } = await staffOrder(p.orderId), body = { reason: 'کالا آسیب دیده بود', version }
    expect((await owner.post(`/admin/orders/${p.orderId}/cancel`, { version, reason: '' })).status).toBe(422)
    const r = await Promise.all(Array.from({ length: 6 }, () => owner.post(`/admin/orders/${p.orderId}/cancel`, body))); expect(r.filter((x) => x.status === 200)).toHaveLength(1)
    expect(await stock(p.v)).toEqual([5, 0]); expect((await p.client.get(p.path)).body).toMatchObject({ status: 'CANCELLED', refundDueIrr: String(p.total) })
    expect((await w.db.auditLog.findFirstOrThrow({ where: { entityId: p.orderId, action: 'order.cancel' } })).reason).toBe(body.reason)
  })
  it('the customer’s own cancel frees the goods, twice is once', async () => { const p = await placed(); for (let i = 0; i < 2; i++) expect((await p.client.post(`${p.path}/cancel`)).body.status).toBe('CANCELLED'); expect(await stock(p.v)).toEqual([5, 0]) })
  it('shows phone, address and payments only to those who may see them, and finds orders', async () => {
    const p = await placed(), P = `/admin/orders/${p.orderId}`; expect((await owner.get(P)).body).toMatchObject({ phone: '+989121112233', shipTo: { street: ADDRESS.street }, payments: [{ provider: 'sandbox' }] })
    for (const role of ['warehouse', 'support', 'content']) {
      const c = (await w.staff(role)).client, r = await c.get(P); if (r.status === 403) continue
      const me = (await c.get('/admin/me')).body.permissions as string[]; expect(r.text.includes('9121112233'), role).toBe(me.includes('customers.pii')); expect(r.text.includes(ADDRESS.street), role).toBe(me.includes('customers.pii')); expect(r.body.payments !== null, role).toBe(me.includes('payments.read'))
    }
    const found = await owner.get(`/admin/orders?q=${p.number}&status=PENDING_PAYMENT`); expect(found.body).toMatchObject({ total: 1, items: [{ number: p.number, count: 2 }] }); expect((await owner.get(`/admin/orders?q=${p.number}&status=PAID`)).body.total).toBe(0); expect((await owner.get('/admin/orders?status=NONE')).status).toBe(422)
  })
})

describe('the rules hold below the program', () => {
  it('an order, address or payment of somebody else does not exist (criterion 9)', async () => {
    const p = await placed(), x = await buyer([p.v, 1]); expect((await x.client.get(p.path)).status).toBe(404)
    for (const a of ['payment', 'payment/check', 'cancel']) expect((await x.client.post(`${p.path}/${a}`)).status, a).toBe(404)
    expect((await order({ ...x, address: p.address }, 1_450_000)).status).toBe(404); expect((await x.client.get(`/checkout?addressId=${p.address}`)).status).toBe(404); expect((await x.client.get('/me/orders')).body.total).toBe(0); expect((await row(p.orderId)).status).toBe('PENDING_PAYMENT')
  })
  it.each([
    ['PAID without a payment', `UPDATE orders SET status='PAID' WHERE id=$1`], ['EXPIRED with held goods', `UPDATE orders SET status='EXPIRED' WHERE id=$1`], ['a step that does not exist', `UPDATE orders SET status='DELIVERED' WHERE id=$1`], ['another total', `UPDATE orders SET total_irr=1 WHERE id=$1`], ['another price of a line', `UPDATE order_items SET unit_price_irr=1 WHERE order_id=$1`],
    ['deleting an order', `DELETE FROM orders WHERE id=$1`], ['deleting history', `DELETE FROM order_status_history WHERE order_id=$1`], ['a smaller reservation', `UPDATE stock_reservations SET qty=1 WHERE order_id=$1`], ['writing "reserved"', `UPDATE stock_levels SET reserved=0 WHERE variant_id IN (SELECT variant_id FROM order_items WHERE order_id=$1)`], ['another amount of a payment', `UPDATE payment_attempts SET amount_irr=1 WHERE order_id=$1`],
  ])('the database refuses %s', async (_n, sql) => { const p = await placed(); await expect(asApp((c) => c.query(sql, [p.orderId]))).rejects.toThrow() })
  it('ledger, reservations and orders agree after a random mix (criterion 11)', async () => {
    const g = await putGoods(w.db, [{ onHand: 12, price: 1_000_000 }, { onHand: 6, price: 1_000_000 }]), ids = g.variants.map((v) => v.id), at = <T>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)]!
    const people = []; for (let i = 0; i < 8; i++) people.push(await buyer())
    await Promise.all(people.map(async (b) => {
      for (let n = 0; n < 3; n++) {
        const v = at(ids), qty = at([1, 2, 3]); if ((await b.client.put(`/cart/items/${v}`, { qty })).status !== 200) continue
        const r = await order(b, qty * 1_000_000 + SHIPPING); if (r.status !== 200) { expect(r.status, r.text).toBe(409); await b.client.del(`/cart/items/${v}`); continue }
        const { id } = await w.db.order.findUniqueOrThrow({ where: { number: r.body.number } }), token = r.body.payUrl.split('/').pop(), P = `/me/orders/${r.body.number}`
        await says(token, at(['PAID', 'PAID', 'FAILED', 'PENDING', 'SILENT'])); await Promise.all([b.client.post(`${P}/payment/check`), at([() => b.client.post(`${P}/cancel`), () => pay().settle(id, later(16)), () => pay().settle(id, later(90))])()])
        if (Math.random() < 0.4) { const s = await staffOrder(id); await owner.post(`/admin/orders/${id}/cancel`, { reason: 'آزمون درهم', version: s.version, withoutAnswer: true }) }
      }
    }))
    const all = await w.db.order.findMany({ where: { customerId: { in: people.map((b) => b.id) } }, include: { items: true, payments: true } }); expect(all.length).toBeGreaterThan(5)
    for (const [i, v] of ids.entries()) {
      const of = (s: string[]) => all.filter((o) => s.includes(o.status)).flatMap((o) => o.items).filter((x) => x.variantId === v).reduce((n, x) => n + x.qty, 0), [onHand, reserved] = await stock(v)
      expect([i, onHand]).toEqual([i, [12, 6][i]! - of(['PAID'])]); expect(reserved! <= of(['PENDING_PAYMENT', 'PAYMENT_REVIEW'])).toBe(true); expect(onHand! >= reserved!).toBe(true)
    }
    for (const o of all) expect(o.receivedIrr, o.number).toBe(o.payments.reduce((n, a) => n + (a.receivedIrr ?? 0n), 0n))
    expect((await checkReservations(w.db)).differs.filter((d) => ids.includes(d.variantId))).toEqual([]); expect((await checkLedger(w.db)).filter((d) => ids.includes(d.variantId))).toEqual([])
  }, 90_000)
})
