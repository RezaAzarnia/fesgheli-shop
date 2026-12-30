import { randomBytes, randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { PROVINCES } from '../../src/orders/delivery.dto.js'
import { reaches, shippingPrice } from '../../src/orders/delivery.service.js'
import { asApp } from '../helpers/app.js'
import { type Client, World } from '../helpers/auth.js'

let w: World, owner: Client
beforeAll(async () => { w = await World.start(); owner = (await w.staff('owner')).client }, 60_000)
afterAll(() => w.app.close())
const address = (o: object = {}) => ({ title: 'خانه', recipient: 'مریم کریمی', phone: '09121112233', province: 'یزد', city: 'میبد', street: 'خیابان بهار، پلاک ۴', postalCode: '1234567890', ...o })
const A = '/me/addresses', S = '/admin/shipping-methods', name = () => `روش ${randomBytes(3).toString('hex')}`
const method = (o: object = {}) => ({ name: name(), priceIrr: '450000', sortOrder: 1, isActive: true, ...o })

describe('addresses', () => {
  it('are written clean, read back, changed and deleted; one is always the default', async () => {
    const { client: c } = await w.customer(), one = await c.post(A, address({ recipient: ' مريم  كريمي ', phone: '۰۹۱۲ ۱۱۱ ۲۲۳۳', postalCode: '۱۲۳۴۵۶۷۸۹۰', lat: 31.9, lng: 54.36, note: '' }))
    expect(one.status, one.text).toBe(201); expect(one.body).toMatchObject({ recipient: 'مریم کریمی', phone: '+989121112233', postalCode: '1234567890', lat: 31.9, note: null, isDefault: true })
    const two = (await c.post(A, address({ title: 'کار' }))).body; expect(two.isDefault).toBe(false)
    expect((await c.put(`${A}/${two.id}`, address({ title: 'کار', isDefault: true }))).body.isDefault).toBe(true)
    expect((await c.get(A)).body.map((a: { id: string; isDefault: boolean }) => [a.id, a.isDefault])).toEqual([[two.id, true], [one.body.id, false]])
    expect((await c.put(`${A}/${two.id}`, address({ isDefault: false }))).body.isDefault).toBe(true) // there is always one
    expect((await c.del(`${A}/${two.id}`)).status).toBe(204); expect((await c.get(A)).body).toMatchObject([{ id: one.body.id, isDefault: true }]); expect((await c.del(`${A}/${two.id}`)).status).toBe(404)
  })
  it('of somebody else do not exist', async () => {
    const a = await w.customer(), b = await w.customer(), mine = (await a.client.post(A, address())).body
    expect((await b.client.get(A)).body).toEqual([]); expect((await b.client.put(`${A}/${mine.id}`, address({ title: 'دزدی' }))).status).toBe(404); expect((await b.client.del(`${A}/${mine.id}`)).status).toBe(404)
    expect((await a.client.get(A)).body).toEqual([mine]); expect((await b.client.post(A, address({ customerId: a.id }))).status).toBe(422)
  })
  it.each([{ phone: '02112345678' }, { province: 'تگزاس' }, { postalCode: '123' }, { street: 'کوتاه' }, { recipient: 'م' }, { lat: 35 }, { lat: 35, lng: 0 }, { city: '' }, { title: null }])('refuses %j', async (o) => { const { client } = await w.customer(); expect((await client.post(A, address(o))).status).toBe(422) })
  it('at most 20, also with 30 requests at once, and exactly one default', async () => {
    const { client: c, id } = await w.customer(), all = await Promise.all(Array.from({ length: 30 }, () => c.post(A, address({ isDefault: true }))))
    expect(all.filter((r) => r.status === 201)).toHaveLength(20); expect(all.filter((r) => r.body.code === 'TOO_MANY_ADDRESSES')).toHaveLength(10)
    expect((await asApp((d) => d.query('SELECT count(*)::int n FROM customer_addresses WHERE customer_id=$1 AND is_default', [id]))).rows[0].n).toBe(1)
  })
  it('the provinces of the program are those of the database', async () => expect((await asApp((c) => c.query('SELECT name FROM provinces'))).rows.map((r) => r.name).sort()).toEqual([...PROVINCES].sort()))
})

describe('ways of sending', () => {
  it('are made and changed by the settings right only, with a record, and a stale page is refused', async () => {
    const made = await owner.post(S, method({ note: 'دو تا چهار روز', freeOverIrr: '20000000', province: 'یزد', city: 'ميبد' })); expect(made.status, made.text).toBe(201)
    expect(made.body).toMatchObject({ priceIrr: '450000', freeOverIrr: '20000000', province: 'یزد', city: 'میبد', version: 1 })
    const next = { ...method(), name: made.body.name, priceIrr: '500000', isActive: false }
    expect((await owner.put(`${S}/${made.body.id}`, { ...next, version: 1 })).body).toMatchObject({ priceIrr: '500000', freeOverIrr: null, province: null, isActive: false, version: 2 })
    expect((await owner.put(`${S}/${made.body.id}`, { ...next, version: 1 })).body.code).toBe('VERSION_CONFLICT'); expect((await owner.post(S, method({ name: made.body.name }))).body.code).toBe('NAME_TAKEN'); expect((await owner.put(`${S}/${randomUUID()}`, { ...method(), version: 1 })).status).toBe(404)
    const support = (await w.staff('support')).client; expect((await support.get(S)).body.some((m: { id: string }) => m.id === made.body.id)).toBe(true); expect((await support.post(S, method())).status).toBe(403)
    expect((await asApp((c) => c.query(`SELECT action, before->>'priceIrr' b, after->>'priceIrr' a FROM audit_logs WHERE entity_id=$1 ORDER BY id`, [made.body.id]))).rows).toEqual([{ action: 'shipping.create', b: null, a: '450000' }, { action: 'shipping.update', b: '450000', a: '500000' }])
  })
  it.each([{ priceIrr: '-10' }, { priceIrr: '15' }, { priceIrr: 450000 }, { freeOverIrr: '0' }, { city: 'یزد' }, { province: 'نیست' }, { priceIrr: '9999999999990' }])('refuses %j', async (o) => expect((await owner.post(S, method(o))).status).toBe(422))
  it('reach a place however it is written; the price ends at the free limit', () => {
    const yazd = { province: 'اصفهان', city: 'نجف‌آباد' }
    expect(reaches({ province: null, city: null }, yazd)).toBe(true); expect(reaches({ province: 'اصفهان', city: 'نجف آباد' }, yazd)).toBe(true); expect(reaches({ province: 'یزد', city: null }, yazd)).toBe(false); expect(reaches({ province: 'اصفهان', city: 'کاشان' }, yazd)).toBe(false)
    const m = { priceIrr: 500n, freeOverIrr: 1000n }; expect([999n, 1000n, 1001n].map((g) => shippingPrice(m, g))).toEqual([500n, 0n, 0n]); expect(shippingPrice({ priceIrr: 500n, freeOverIrr: null }, 10n ** 12n)).toBe(500n)
  })
})
