import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newToken } from '../../src/common/tokens.js'
import { cleanCarts } from '../../src/orders/order-jobs.js'
import { asApp, asMigrator } from '../helpers/app.js'
import { type Client, World } from '../helpers/auth.js'
import { putGoods } from '../helpers/goods.js'

let w: World
beforeAll(async () => { w = await World.start() }, 60_000)
afterAll(() => w.app.close())
const put = (c: Client, id: string, qty: number) => c.put(`/cart/items/${id}`, { qty })
const shape = (r: { body: { lines: { variantId: string; qty: number; state: string }[] } }) => r.body.lines.map((l) => [l.variantId, l.qty, l.state])
const setPrice = (id: string, price: number) => asApp((c) => c.query('UPDATE product_variants SET price_irr=$2 WHERE id=$1', [id, price]))
const move = (id: string, delta: number, reason: string) => asApp((c) => c.query('INSERT INTO inventory_movements(variant_id, delta, reason, operation_id) VALUES ($1,$2,$3,$4)', [id, delta, reason, randomUUID()]))
const carts = async (where: string, p: unknown[]) => (await asApp((c) => c.query(`SELECT count(*)::int n FROM carts WHERE ${where}`, p))).rows[0].n as number
const pair = (c: Client) => c.extras.get('__Host-fcart') ?? ''

describe('the cart', () => {
  it('of a guest: looking writes nothing, the first line begins it, and names, price and total are those of the database', async () => {
    const g = await putGoods(w.db, [{ price: 900_000, former: 1_000_000, cost: 123_457, onHand: 7 }]), c = w.shop(), [v] = g.variants
    const empty = await c.get('/cart'); expect([empty.status, empty.body, pair(c)]).toEqual([200, { lines: [], count: 0, grossIrr: '0', discountIrr: '0', totalIrr: '0', ready: false }, ''])
    const r = await put(c, v!.id, 3); expect(r.status, r.text).toBe(200)
    expect(r.body).toMatchObject({ count: 3, grossIrr: '3000000', discountIrr: '300000', totalIrr: '2700000', ready: true, lines: [{ variantId: v!.id, slug: g.slug, name: g.name, qty: 3, state: 'OK', most: 7, priceIrr: '900000', compareAtIrr: '1000000', earlierPriceIrr: null, picture: { width: 800 } }] })
    const cookie = String(r.headers['set-cookie']); for (const f of ['__Host-fcart=', 'HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/']) expect(cookie).toContain(f)
    for (const secret of ['123457', v!.sku]) expect(r.text).not.toContain(secret)
    expect(shape(await put(c, v!.id, 3))).toEqual([[v!.id, 3, 'OK']]) // the same request again is the same cart
    expect((await c.get('/cart')).body).toEqual(r.body)
    expect((await c.del(`/cart/items/${v!.id}`)).body.lines).toEqual([]); expect((await c.del(`/cart/items/${v!.id}`)).status).toBe(200)
    const stored = await asApp(async (d) => (await d.query(`SELECT encode(guest_token_hash,'hex') h FROM carts`)).rows.map((x) => x.h)); expect(stored).not.toContain(pair(c).split('=')[1])
  })
  it('believes nothing from the browser: no price, no foreign token, no odd quantity', async () => {
    const g = await putGoods(w.db, [{ onHand: 50 }]), v = g.variants[0]!, c = w.shop()
    for (const body of [{ qty: 0 }, { qty: 11 }, { qty: 1.5 }, { qty: '2' }, {}, { qty: 1, priceIrr: '1' }, { qty: -1 }]) expect((await c.put(`/cart/items/${v.id}`, body)).status, JSON.stringify(body)).toBe(422)
    expect((await c.send('put', `/cart/items/${v.id}`, { qty: 1 }, { Origin: 'https://evil.example' })).body.code).toBe('ORIGIN_REFUSED')
    expect(pair(c)).toBe(''); await put(c, v.id, 1)
    const stranger = w.shop(); stranger.extras.set('__Host-fcart', `__Host-fcart=${newToken()}`); expect((await stranger.get('/cart')).body.lines).toEqual([])
    const broken = w.shop(); broken.extras.set('__Host-fcart', `__Host-fcart=x' OR 1=1`); expect((await broken.get('/cart')).body.lines).toEqual([]); expect((await put(broken, v.id, 1)).status).toBe(200); expect(pair(broken)).toMatch(/=[\w-]{43}$/)
  })
  it('refuses what cannot be bought and says how many there are', async () => {
    const g = await putGoods(w.db, [{ onHand: 2 }, {}]), draft = await putGoods(w.db, [{ onHand: 2 }], { status: 'DRAFT' }), c = w.shop()
    expect((await put(c, g.variants[0]!.id, 3)).body).toMatchObject({ status: 409, code: 'NOT_ENOUGH_STOCK', most: 2 })
    expect((await put(c, g.variants[1]!.id, 1)).body.code).toBe('OUT_OF_STOCK')
    for (const id of [draft.variants[0]!.id, randomUUID()]) expect((await put(c, id, 1)).body.code).toBe('NOT_FOR_SALE')
  })
  it('shows what changed since: price, fewer, sold out, withdrawn; the last two do not count', async () => {
    const g = await putGoods(w.db, [{ price: 100, onHand: 5 }, { price: 200, onHand: 5 }, { price: 400, onHand: 5 }]), [a, b, d] = g.variants, c = w.shop(); for (const v of g.variants) await put(c, v.id, 4)
    await setPrice(a!.id, 150); await move(b!.id, -3, 'SALE'); await move(d!.id, -5, 'SALE')
    const r = await c.get('/cart'); expect(shape(r)).toEqual([[a!.id, 4, 'OK'], [b!.id, 4, 'FEWER'], [d!.id, 4, 'OUT']])
    expect(r.body).toMatchObject({ ready: false, count: 12, totalIrr: String(4 * 150 + 4 * 200) }); expect(r.body.lines[0]).toMatchObject({ priceIrr: '150', earlierPriceIrr: '100' }); expect(r.body.lines.map((l: { most: number }) => l.most)).toEqual([5, 2, 0])
    expect((await put(c, a!.id, 4)).body.lines[0].earlierPriceIrr).toBeNull()
    await asApp((x) => x.query(`UPDATE products SET status='ARCHIVED' WHERE id=$1`, [g.productId]))
    expect((await c.get('/cart')).body).toMatchObject({ ready: false, totalIrr: '0', lines: [{ state: 'GONE' }, { state: 'GONE' }, { state: 'GONE' }] })
  })
  it('goes along with the sign-in, once: the larger quantity, the own lines first, and the browser forgets the token', async () => {
    const g = await putGoods(w.db, Array.from({ length: 3 }, () => ({ onHand: 9 }))), [a, b, d] = g.variants, me = await w.customer()
    await put(me.client, a!.id, 2); await put(me.client, b!.id, 5)
    const guest = w.shop(); await put(guest, a!.id, 4); await put(guest, b!.id, 1); await put(guest, d!.id, 1); const token = pair(guest)
    me.client.extras.set('__Host-fcart', token)
    const all = await Promise.all(Array.from({ length: 5 }, () => me.client.copy().get('/cart'))); for (const r of all) expect(r.status).toBe(200)
    const r = await me.client.get('/cart'); expect(shape(r).sort()).toEqual([[a!.id, 4, 'OK'], [b!.id, 5, 'OK'], [d!.id, 1, 'OK']].sort()); expect(pair(me.client)).toBe('__Host-fcart=')
    expect((await guest.get('/cart')).body.lines).toEqual([]) // the old token opens nothing any more
  })
  it('a full cart takes only what fits, and signing in still works', async () => {
    const g = await putGoods(w.db, Array.from({ length: 33 }, () => ({ onHand: 9 }))), me = await w.customer(), guest = w.shop()
    for (const v of g.variants.slice(0, 29)) await put(me.client, v.id, 1); for (const v of g.variants.slice(29, 32)) await put(guest, v.id, 1)
    me.client.extras.set('__Host-fcart', pair(guest)); const r = await me.client.get('/cart'); expect(r.body.lines).toHaveLength(30); expect(shape(r).map((l) => l[0])).toContain(g.variants[31]!.id)
    expect((await put(me.client, g.variants[32]!.id, 1)).body.code).toBe('CART_FULL'); expect((await put(me.client, g.variants[0]!.id, 2)).status).toBe(200)
  }, 60_000)
  it('is one per customer in every browser, also when it begins ten times at once, and nobody sees another one', async () => {
    const g = await putGoods(w.db, [{ onHand: 50 }]), me = await w.customer(), other = await w.customer(), v = g.variants[0]!
    const all = await Promise.all(Array.from({ length: 10 }, (_, i) => put(me.client, v.id, i + 1))); expect(all.every((r) => r.status === 200)).toBe(true)
    expect(await carts('customer_id=$1', [me.id])).toBe(1); expect((await other.client.get('/cart')).body.lines).toEqual([]); expect(pair(me.client)).toBe('')
    const noToken = me.client.copy(); noToken.csrf = ''; expect((await put(noToken, v.id, 1)).body.code).toBe('CSRF_REFUSED')
  })
  it('old ones are cleaned away: a guest after 30 days, a customer after 180', async () => {
    const g = await putGoods(w.db, [{ onHand: 9 }]), v = g.variants[0]!, me = await w.customer(), guest = w.shop(); await put(me.client, v.id, 1); await put(guest, v.id, 1)
    const old = (days: number) => asMigrator((c) => c.query(`UPDATE carts SET updated_at = now() - make_interval(days => $2) WHERE id IN (SELECT cart_id FROM cart_items WHERE variant_id=$1)`, [v.id, days])), left = () => carts('id IN (SELECT cart_id FROM cart_items WHERE variant_id=$1)', [v.id]), run = () => cleanCarts(w.db, { signal: new AbortController().signal })
    await old(29); await run(); expect(await left()).toBe(2); await old(31); await run(); expect(await left()).toBe(1); await old(181); await run(); expect(await left()).toBe(0)
  })
  it('the database keeps it too', async () => {
    const no = (sql: string, re: RegExp) => expect(asMigrator((c) => c.query(sql))).rejects.toThrow(re)
    await no('INSERT INTO carts DEFAULT VALUES', /one_owner/); await expect(asApp((c) => c.query(`UPDATE carts SET customer_id = gen_random_uuid()`))).rejects.toThrow(/permission denied/)
  })
})

describe('the profile', () => {
  it('holds the names a customer writes, cleaned, and only the own ones', async () => {
    const a = await w.customer(), b = await w.customer()
    expect((await a.client.get('/me')).body).toMatchObject({ id: a.id, firstName: null, lastName: null, memberSince: expect.any(String) })
    const r = await a.client.put('/me', { firstName: '  علي ', lastName: 'كريمي' }); expect([r.status, r.body.firstName, r.body.lastName]).toEqual([200, 'علی', 'کریمی'])
    expect((await a.client.get('/auth/session')).body.customer).toMatchObject({ firstName: 'علی' }); expect((await b.client.get('/me')).body.firstName).toBeNull()
    for (const body of [{ firstName: '', lastName: 'x' }, { firstName: 'x' }, { firstName: 'x', lastName: 'y', phone: '09120000000' }, { firstName: 'x'.repeat(61), lastName: 'y' }]) expect((await a.client.put('/me', body)).status).toBe(422)
  })
})
