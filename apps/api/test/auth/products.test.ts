import { randomBytes } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { AuditService } from '../../src/audit/audit.service.js'
import { isSuspicious } from '../../src/products/variant-view.js'
import { asApp, asMigrator, capture } from '../helpers/app.js'
import { type Client, type Person, World } from '../helpers/auth.js'

const A = '/admin', NOBODY = '3f0c2a52-6b1e-4d1c-9a51-0f5b7a3f8f11', COST = '6543210'
const logs = capture(), uid = () => randomBytes(4).toString('hex'), up = () => uid().slice(0, 6).toUpperCase()
let w: World, me: Client, owner: Person, finance: Person, warehouse: Person
interface Id { id: string }
let red: Id & { code: string }, blue: Id & { code: string }, age: Id, sizes: Id[]
const make = async (path: string, body: object, c = me) => { const r = await c.post(A + path, body); expect(r.status, r.text).toBe(201); return r.body }
const color = () => make('/colors', { code: up(), name: `رنگ ${uid()}`, hex: '#aabbcc', family: 'سبز' })
const system = async (codes: [string, number?, number?][], o: object = {}) => {
  const s = await make('/size-systems', { name: `نظام ${uid()}`, kind: 'AGE', ...o }), list: Id[] = []
  for (const [code, minAgeMonths, maxAgeMonths] of codes) list.push(await make(`/size-systems/${s.id}/sizes`, { code, label: `سایز ${code}`, minAgeMonths, maxAgeMonths }))
  return { ...s, sizes: list } as Id & { sizes: Id[] }
}
const category = (parentId?: string) => make('/categories', { slug: `c-${uid()}`, name: `دسته ${uid()}`, parentId })
type P = Id & { version: number; number: number; variants: V[] } & Record<string, unknown>
type V = Id & { sku: string; version: number; priceIrr: string } & Record<string, unknown>
const body = (p: P, o: object = {}) => ({ ...Object.fromEntries(['name', 'slug', 'subtitle', 'description', 'gender', 'brandId', 'sizeSystemId', 'sizeGuideId', 'primaryCategoryId', 'categoryIds', 'attributeIds', 'specs', 'seoTitle', 'seoDescription', 'version'].map((k) => [k, p[k]])), ...o })
const product = async (o: object = {}): Promise<P> => {
  const p = await make('/products', { name: `کالا ${uid()}`, slug: `p-${uid()}` }), r = await me.put(`${A}/products/${p.id}`, body(p, { sizeSystemId: age.id, ...o }))
  expect(r.status, r.text).toBe(200); return r.body
}
const variants = async (p: P, colorIds = [red.id], sizeIds = [sizes[0]!.id], price = '3900000') => (await make(`/products/${p.id}/variants`, { colorIds, sizeIds, priceIrr: price })) as V[]
const auditOf = (id: string) => asApp(async (c) => (await c.query('SELECT action, before, after FROM audit_logs WHERE entity_id=$1 ORDER BY id', [id])).rows)
const code = (r: { body: { code?: string; errors?: { field: string; code: string }[] } }) => [r.body.code, r.body.errors?.[0]?.field]

beforeAll(async () => {
  w = await World.start({}, { logStream: logs.stream })
  ;[owner, finance, warehouse] = [await w.staff('owner'), await w.staff('finance'), await w.staff('warehouse')]; me = (await w.staff('catalog')).client
  red = await color(); blue = await color(); const s = await system([['0003', 0, 3], ['0306', 3, 6], ['0612', 6, 12]]); age = s; sizes = s.sizes
}, 60_000)
afterAll(() => w.app.close())

describe('product', () => {
  it('begins as an empty draft and keeps everything that is entered', async () => {
    const [top, sub] = [await category(), await category()], brand = await make('/brands', { slug: `b-${uid()}`, name: `برند ${uid()}` }), wool = await make('/attributes', { group: 'FABRIC', code: `f-${uid()}`, label: `پارچه ${uid()}` })
    const p = await make('/products', { name: 'رامپر  كاراملي', slug: `p-${uid()}` })
    expect(p).toMatchObject({ name: 'رامپر کاراملی', status: 'DRAFT', version: 1, variants: [], categoryIds: [], publishedAt: null })
    const all = { subtitle: 'زیرنویس', description: 'بند یک\r\n\r\n\r\nبند  دو ', gender: 'UNISEX', brandId: brand.id, sizeSystemId: age.id, categoryIds: [top.id, sub.id], primaryCategoryId: sub.id, attributeIds: [wool.id], specs: [{ label: 'شست‌وشو', value: 'آب سرد' }], seoTitle: 'عنوان' }
    const r = await me.put(`${A}/products/${p.id}`, body(p, all)); expect(r.status, r.text).toBe(200)
    expect(r.body).toMatchObject({ ...all, description: 'بند یک\n\nبند دو', categoryIds: expect.arrayContaining([top.id, sub.id]), version: 2 })
    // the main category moves to another one while the old one is taken away
    const moved = await me.put(`${A}/products/${p.id}`, body(r.body, { categoryIds: [top.id], primaryCategoryId: top.id, attributeIds: [] })); expect(moved.body).toMatchObject({ categoryIds: [top.id], primaryCategoryId: top.id, attributeIds: [] })
    const log = await auditOf(p.id); expect(log.map((l) => l.action)).toEqual(['product.create', 'product.update', 'product.update']); expect(Object.keys(log[2].after).sort()).toEqual(['attributeIds', 'categoryIds', 'primaryCategoryId'])
  })
  it('refuses what does not fit, with the field', async () => {
    const p = await product(), other = await make('/brands', { slug: `b-${uid()}`, name: `برند ${uid()}` }), theirs = await system([['S']], { kind: 'TEXT', brandId: other.id }), cat = await category()
    for (const [o, field] of [[{ brandId: NOBODY }, 'brandId'], [{ categoryIds: [NOBODY] }, 'categoryIds'], [{ primaryCategoryId: cat.id }, 'primaryCategoryId'], [{ attributeIds: [NOBODY] }, 'attributeIds'], [{ sizeSystemId: NOBODY }, 'sizeSystemId'], [{ sizeSystemId: theirs.id }, 'sizeSystemId'], [{ sizeGuideId: NOBODY }, 'sizeGuideId'], [{ gender: 'MALE' }, 'gender'], [{ status: 'PUBLISHED' }, 'status'], [{ specs: [{ label: 'x', value: 'y', z: 1 }] }, 'specs.0.z']] as const) {
      const r = await me.put(`${A}/products/${p.id}`, body(p, o)); expect([r.status, r.body.errors?.[0]?.field], JSON.stringify(o)).toEqual([422, field])
    }
    expect((await me.put(`${A}/products/${p.id}`, body(p, { sizeSystemId: theirs.id, brandId: other.id }))).status).toBe(200)
  })
  it('of ten edits at once one is saved; a used address is refused', async () => {
    const p = await product(), q = await product(), r = await Promise.all(Array.from({ length: 10 }, (_, i) => me.put(`${A}/products/${p.id}`, body(p, { name: `نام ${i}` }))))
    expect(r.filter((x) => x.status === 200)).toHaveLength(1); expect(r.filter((x) => x.body.code === 'VERSION_CONFLICT')).toHaveLength(9)
    expect(code(await me.put(`${A}/products/${q.id}`, body(q, { slug: p['slug'] })))).toEqual(['DUPLICATE', 'slug'])
  })
  it('is archived and comes back as a draft; an archived one is not edited, and nobody can publish yet', async () => {
    const p = await product(), [v] = await variants(p), put = (o: object) => me.put(`${A}/products/${p.id}/status`, o)
    expect(code(await put({ status: 'DRAFT', version: p.version }))[0]).toBe('INVALID_STATE'); expect((await put({ status: 'PUBLISHED', version: p.version })).status).toBe(422)
    const a = await put({ status: 'ARCHIVED', version: p.version }); expect(a.body.status).toBe('ARCHIVED')
    expect(code(await me.put(`${A}/products/${p.id}`, body(a.body)))[0]).toBe('INVALID_STATE')
    expect(code(await me.post(`${A}/products/${p.id}/variants`, { colorIds: [blue.id], sizeIds: [sizes[0]!.id], priceIrr: '10' }))[0]).toBe('INVALID_STATE')
    expect(code(await me.put(`${A}/variants/${v!.id}`, { sku: v!.sku, isActive: true, version: 1 }))[0]).toBe('INVALID_STATE')
    expect((await put({ status: 'DRAFT', version: a.body.version })).body.status).toBe('DRAFT')
  })
  it('the list filters, sorts and counts', async () => {
    const top = await category(), sub = await category(top.id), one = await product({ categoryIds: [sub.id], primaryCategoryId: sub.id, gender: 'GIRLS' }), two = await product({ categoryIds: [top.id], gender: 'BOYS' })
    await variants(one, [red.id], [sizes[0]!.id], '1000'); await variants(one, [blue.id], [sizes[0]!.id], '2000')
    const get = async (q: string) => (await me.get(`${A}/products?categoryId=${top.id.toUpperCase()}${q}`)).body
    expect((await get('')).items.map((x: Id) => x.id)).toEqual([two.id, one.id]); expect((await get('&sort=oldest&pageSize=1&page=2'))).toMatchObject({ total: 2, items: [{ id: two.id }] })
    expect((await get('&gender=GIRLS')).items).toMatchObject([{ id: one.id, variantCount: 2, minPriceIrr: '1000', maxPriceIrr: '2000' }]); expect((await get('&status=ARCHIVED')).total).toBe(0)
    for (const q of ['pageSize=101', 'page=0', 'sort=price', 'x=1', 'brandId=1']) expect((await me.get(`${A}/products?${q}`)).status, q).toBe(422)
  })
})

describe('variants', () => {
  it('two colours and three sizes make six, with SKUs; again makes none, also twenty times at once', async () => {
    const p = await product(), ids = sizes.map((s) => s.id), first = await variants(p, [red.id, blue.id], ids)
    expect(first.map((v) => v.sku)).toEqual([red, blue].flatMap((c) => ['0003', '0306', '0612'].map((s) => `FES-${p.number}-${c.code}-${s}`)))
    expect(await variants(p, [red.id, blue.id], ids)).toEqual([])
    const q = await product(), r = await Promise.all(Array.from({ length: 20 }, () => me.post(`${A}/products/${q.id}/variants`, { colorIds: [red.id], sizeIds: ids, priceIrr: '1000' })))
    expect(r.every((x) => x.status === 201)).toBe(true); expect(r.flatMap((x) => x.body)).toHaveLength(3); expect((await me.get(`${A}/products/${q.id}`)).body.variants).toHaveLength(3)
  })
  it('an automatic SKU gives way to one written by hand', async () => {
    const p = await product(), other = await product(), [v] = await variants(other), wanted = `FES-${p.number}-${red.code}-0003`
    expect((await me.put(`${A}/variants/${v!.id}`, { sku: ` ${wanted.toLowerCase()} `, isActive: true, version: 1 })).body.sku).toBe(wanted)
    expect((await variants(p))[0]!.sku).toBe(`${wanted}-2`)
  })
  it('the same SKU or barcode is taken once, also at the same moment', async () => {
    const vs = await variants(await product(), [red.id, blue.id], sizes.map((s) => s.id)), n = String(randomBytes(4).readUInt32BE()).padStart(12, '1')
    const put = (v: V, o: object) => me.put(`${A}/variants/${v.id}`, { sku: v.sku, isActive: true, version: v.version, ...o })
    const bar = await Promise.all(vs.map((v) => put(v, { barcode: n }))); expect(bar.filter((r) => r.status === 200)).toHaveLength(1); for (const r of bar.filter((x) => x.status !== 200)) expect(code(r)).toEqual(['DUPLICATE', 'barcode'])
    const free = vs.filter((_, i) => bar[i]!.status !== 200), sku = `HAND-${up()}`, r = await Promise.all(free.map((v) => put(v, { sku }))); expect(r.filter((x) => x.status === 200)).toHaveLength(1); expect(code(r.find((x) => x.status !== 200)!)).toEqual(['DUPLICATE', 'sku'])
  })
  it('a barcode: Persian digits, wrong check digit, empty', async () => {
    const [v] = await variants(await product()), put = async (version: number, barcode: unknown) => (await me.put(`${A}/variants/${v!.id}`, { sku: v!.sku, isActive: true, version, barcode })).body, last = String(randomBytes(3).readUIntBE(0, 3)).padStart(9, '0')
    const twelve = `626${last}`, check = Array.from({ length: 10 }, (_, i) => String(i)).find((d) => !isSuspicious(twelve + d))!, good = twelve + check
    expect(await put(1, good.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]!))).toMatchObject({ barcode: good, barcodeSuspicious: false })
    expect(await put(2, twelve + ((Number(check) + 1) % 10))).toMatchObject({ barcodeSuspicious: true }); expect(await put(3, ' ')).toMatchObject({ barcode: null, barcodeSuspicious: false })
    expect([isSuspicious('4006381333931'), isSuspicious('4006381333932')]).toEqual([false, true])
  })
  it('sizes of another system are refused, also by the database; the system is fixed after the first size', async () => {
    const p = await product(), foreign = await system([['S', 0, 3]]), [v] = await variants(p)
    expect(code(await me.post(`${A}/products/${p.id}/variants`, { colorIds: [red.id], sizeIds: [foreign.sizes[0]!.id], priceIrr: '1000' }))).toEqual(['VALIDATION_FAILED', 'sizeIds'])
    expect(code(await me.put(`${A}/products/${p.id}`, body(p, { sizeSystemId: foreign.id })))).toEqual(['SIZE_SYSTEM_FIXED', 'sizeSystemId'])
    expect(code(await me.post(`${A}/products/${(await product({ sizeSystemId: null })).id}/variants`, { colorIds: [red.id], sizeIds: [sizes[0]!.id], priceIrr: '1000' }))).toEqual(['VALIDATION_FAILED', 'sizeIds'])
    await asApp(async (c) => {
      const add = (size: string, sys: string) => c.query(`INSERT INTO product_variants(product_id,color_id,size_id,size_system_id,sku,price_irr) VALUES ($1,$2,$3,$4,$5,1000)`, [p.id, blue.id, size, sys, `X-${up()}`])
      await expect(add(foreign.sizes[0]!.id, age.id)).rejects.toThrow(/size_of_the_system/); await expect(add(foreign.sizes[0]!.id, foreign.id)).rejects.toThrow(/system_of_the_product/)
      await expect(c.query('UPDATE products SET size_system_id=$1 WHERE id=$2', [foreign.id, p.id])).rejects.toThrow(/system_of_the_product/); for (const col of ['color_id', 'product_id']) await expect(c.query(`UPDATE product_variants SET ${col}=${col} WHERE id=$1`, [v!.id]), col).rejects.toThrow(/permission denied/)
      // The size may only change together with the system of the product (changeSizeSystem).
      await expect(c.query('UPDATE product_variants SET size_id=$1 WHERE id=$2', [foreign.sizes[0]!.id, v!.id])).rejects.toThrow(/size_of_the_system/); await expect(c.query('UPDATE product_variants SET size_id=$1, size_system_id=$2 WHERE id=$3', [foreign.sizes[0]!.id, foreign.id, v!.id])).rejects.toThrow(/system_of_the_product/)
    })
  })
})

describe('prices', () => {
  const refsOf = (vs: V[], priceIrr: string, o: object = {}) => ({ items: vs.map((v) => ({ id: v.id, version: v.version, priceIrr, compareAtIrr: null, ...o })) })
  it('many at once, all or nothing, with history: who, why, how much', async () => {
    const vs = await variants(await product(), [red.id, blue.id], sizes.map((s) => s.id)), put = (b: object) => me.put(`${A}/variants/prices`, b)
    const r = await put(refsOf(vs, '4200000', { compareAtIrr: '5000000' })); expect(r.body.map((v: V) => [v.priceIrr, v['compareAtIrr'], v.version])).toEqual(vs.map(() => ['4200000', '5000000', 2]))
    const mixed = refsOf(r.body, '1000'); mixed.items[3]!.version = 1; expect((await put(mixed)).body.code).toBe('VERSION_CONFLICT'); mixed.items[3] = { ...mixed.items[3]!, id: NOBODY }; expect((await put(mixed)).status).toBe(404)
    const h = (await me.get(`${A}/variants/${vs[0]!.id}/price-history`)).body; expect(h.map((x: V & { reason: string }) => [x.priceIrr, x['compareAtIrr'], x.reason, x['staffName']])).toEqual([['4200000', '5000000', 'BULK', 'Test Person'], ['3900000', null, 'MANUAL', 'Test Person']])
    expect((await put(refsOf([r.body[0]], '4200000', { compareAtIrr: '5000000' }))).status).toBe(200); expect((await me.get(`${A}/variants/${vs[0]!.id}/price-history`)).body).toHaveLength(2) // the same price is no change
  })
  it('refuses impossible prices with their place in the list', async () => {
    const [v] = await variants(await product())
    for (const [o, field] of [[{ priceIrr: '0' }, 'items.0.priceIrr'], [{ priceIrr: '1005' }, 'items.0.priceIrr'], [{ priceIrr: '-10' }, 'items.0.priceIrr'], [{ priceIrr: 1000 }, 'items.0.priceIrr'], [{ priceIrr: '999999999990' }, 'items.0.priceIrr'], [{ priceIrr: '1000', compareAtIrr: '1000' }, 'items.0.compareAtIrr'], [{ priceIrr: '1000', compareAtIrr: '1001' }, 'items.0.compareAtIrr']] as const) {
      const r = await me.put(`${A}/variants/prices`, { items: [{ id: v!.id, version: 1, compareAtIrr: null, ...o }] }); expect([r.status, r.body.errors?.[0]?.field], JSON.stringify(o)).toEqual([422, field])
    }
    const twice = { id: v!.id, version: 1, priceIrr: '1000', compareAtIrr: null }; expect((await me.put(`${A}/variants/prices`, { items: [twice, twice] })).status).toBe(422)
  })
  it('two people who change the same goods in opposite order never block each other', async () => {
    const vs = await variants(await product(), [red.id, blue.id], sizes.map((s) => s.id)); let now = vs
    for (let i = 1; i <= 8; i++) {
      const r = await Promise.all([refsOf(now, String(i * 1000)), refsOf([...now].reverse(), String(i * 2000))].map((b) => me.put(`${A}/variants/prices`, b))); expect(r.map((x) => x.status).sort()).toEqual([200, 409])
      const won = r.find((x) => x.status === 200)!.body as V[]; now = vs.map((v) => won.find((x) => x.id === v.id)!)
    }
  })
  it('who may write goods but not prices cannot make variants; an unknown error writes nothing', async () => {
    const p = await product(), perms = vi.spyOn(w.app.get(AuditService), 'staff').mockRejectedValueOnce(new Error('audit failed'))
    expect((await me.post(`${A}/products/${p.id}/variants`, { colorIds: [red.id], sizeIds: [sizes[0]!.id], priceIrr: '1000' })).status).toBe(500); perms.mockRestore()
    expect((await me.get(`${A}/products/${p.id}`)).body.variants).toEqual([])
    // A role of its own with only catalog.write: both rights are needed, and the refusal is on record.
    const role = `t_${randomBytes(5).toString('hex').replace(/[0-9]/g, (d) => 'ghijklmnop'[Number(d)]!)}`; await asMigrator(async (c) => { await c.query('INSERT INTO roles(code,name) VALUES ($1,$1)', [role]); await c.query(`INSERT INTO role_permissions(role_code,permission_code) VALUES ($1,'catalog.write')`, [role]) })
    const writer = await w.staff(role), r = await writer.client.post(`${A}/products/${p.id}/variants`, { colorIds: [red.id], sizeIds: [sizes[0]!.id], priceIrr: '1000' }); expect(r.status).toBe(403)
    expect(await asApp(async (c) => (await c.query(`SELECT entity_id FROM audit_logs WHERE staff_id=$1 AND action='access.denied'`, [writer.id])).rows)).toEqual([{ entity_id: 'prices.write' }])
    // Exactly this role goes again (its rights with it): other tests compare the list of roles.
    await asMigrator(async (c) => { await c.query(`UPDATE staff_users SET role_code='warehouse' WHERE id=$1`, [writer.id]); await c.query('DELETE FROM roles WHERE code=$1', [role]) })
  })
})

describe('buying prices (A-12)', () => {
  it('are seen and written only with the right: in no answer, history, audit entry, error or log', async () => {
    const p = await product(), [v] = await variants(p), url = `${A}/variants/costs`
    for (const c of [me, warehouse.client]) expect((await c.put(url, { items: [{ id: v!.id, version: 1, costIrr: COST }] })).status).toBe(403)
    const set = await finance.client.put(url, { items: [{ id: v!.id, version: 1, costIrr: COST }] }); expect(set.status, set.text).toBe(200); expect(set.body[0].costIrr).toBe(COST)
    for (const c of [owner.client, finance.client]) { expect((await c.get(`${A}/products/${p.id}`)).body.variants[0].costIrr).toBe(COST); expect((await c.get(`${A}/variants/${v!.id}/price-history`)).body.map((h: { costIrr: string | null }) => h.costIrr)).toEqual([COST, null]) }
    const seen = [await me.get(`${A}/products/${p.id}`), await warehouse.client.get(`${A}/products/${p.id}`), await me.get(`${A}/variants/${v!.id}/price-history`), await me.put(`${A}/variants/${v!.id}`, { sku: v!.sku, isActive: true, version: 2 }), await me.put(`${A}/variants/prices`, { items: [{ id: v!.id, version: 3, priceIrr: '1000', compareAtIrr: null }] }), await me.get(`${A}/products`)]
    for (const r of seen) { expect(r.status, r.text).toBe(200); expect(r.text).not.toContain(COST); expect(r.text).not.toContain('costIrr') }
    expect(seen[2]!.body).toHaveLength(1) // not even that something was changed
    expect(JSON.stringify(await auditOf(v!.id))).not.toContain(COST); expect((await auditOf(v!.id)).map((l) => l.action)).toContain('variant.costs')
    expect((await finance.client.put(url, { items: [{ id: v!.id, version: 4, costIrr: '999999999999' }] })).text).not.toContain('999999999999')
    // The database refuses the row and repeats it in its error; the log must not.
    const bad = await w.db.productVariant.update({ where: { id: v!.id }, data: { costIrr: -6543210n } }).then(() => null, (e: Error) => e); expect(bad).toBeTruthy()
    const { redact } = await import('../../src/common/redact.js'); expect(JSON.stringify(redact(bad))).not.toContain(COST); expect(logs.text()).not.toContain(COST)
  })
  it('unknown stays unknown: never zero', async () => {
    const [v] = await variants(await product()), set = async (version: number, costIrr: string | null) => (await finance.client.put(`${A}/variants/costs`, { items: [{ id: v!.id, version, costIrr }] })).body[0].costIrr
    expect([await set(1, '0'), await set(2, null)]).toEqual(['0', null])
  })
})

describe('found by the independent review', () => {
  const hide = async (path: string, row: Record<string, unknown>, flag = 'isActive') => { const r = await me.put(`${A}${path}/${row['id']}`, { ...Object.fromEntries(['name', 'hex', 'family', 'label', 'parentId', 'columns', 'rows'].filter((k) => k in row).map((k) => [k, row[k]])), [flag]: false, version: row['version'] }); expect(r.status, r.text).toBe(200) }
  it('hidden entries are not given to anything new, and stay where they are', async () => {
    const c = await color(), other = await color(), cat = await category(), brand = await make('/brands', { slug: `b-${uid()}`, name: `برند ${uid()}` }), wool = await make('/attributes', { group: 'FABRIC', code: `f-${uid()}`, label: `پارچه ${uid()}` }), guide = await make('/size-guides', { name: `راهنما ${uid()}`, columns: ['سایز'], rows: [['۳۰']], note: '' })
    const all = { categoryIds: [cat.id], brandId: brand.id, attributeIds: [wool.id], sizeGuideId: guide.id }, has = await product(all), empty = await product(); await variants(has, [c.id])
    await hide('/colors', c); await hide('/colors', other); await hide('/categories', cat, 'isVisible'); await hide('/brands', brand); await hide('/attributes', wool); await hide('/size-guides', guide)
    expect((await me.put(`${A}/products/${has.id}`, body(has, { name: 'هنوز هست' }))).status).toBe(200); for (const [k, v] of Object.entries(all)) { const r = await me.put(`${A}/products/${empty.id}`, body(empty, { [k]: v })); expect([r.status, r.body.errors], k).toEqual([422, [{ field: k, code: 'HIDDEN' }]]) }
    const add = (p: P, id: string) => me.post(`${A}/products/${p.id}/variants`, { colorIds: [id], sizeIds: [sizes[1]!.id], priceIrr: '1000' }); expect((await add(has, c.id)).status).toBe(201); expect((await add(has, other.id)).body.errors).toEqual([{ field: 'colorIds', code: 'HIDDEN' }])
  })
  it('prices and buying prices of an archived product stay as they are, also when it is archived at that moment', async () => {
    const p = await product(), [v] = await variants(p), a = await me.put(`${A}/products/${p.id}/status`, { status: 'ARCHIVED', version: p.version }); expect(a.status).toBe(200)
    expect((await me.put(`${A}/variants/prices`, { items: [{ id: v!.id, version: 1, priceIrr: '1000', compareAtIrr: null }] })).body.code).toBe('INVALID_STATE'); expect((await finance.client.put(`${A}/variants/costs`, { items: [{ id: v!.id, version: 1, costIrr: '1' }] })).body.code).toBe('INVALID_STATE')
    for (let i = 0; i < 5; i++) { const q = await product(), [x] = await variants(q); const [s, r] = await Promise.all([me.put(`${A}/products/${q.id}/status`, { status: 'ARCHIVED', version: q.version }), me.put(`${A}/variants/prices`, { items: [{ id: x!.id, version: 1, priceIrr: '1000', compareAtIrr: null }] })]); expect(s.status).toBe(200); expect([200, 409]).toContain(r.status) }
  })
  it('a forgotten field erases nothing', async () => {
    const [v] = await variants(await product()); expect(code(await me.put(`${A}/variants/prices`, { items: [{ id: v!.id, version: 1, priceIrr: '1000' }] }))).toEqual(['VALIDATION_FAILED', 'items.0.compareAtIrr']); expect(code(await finance.client.put(`${A}/variants/costs`, { items: [{ id: v!.id, version: 1 }] }))).toEqual(['VALIDATION_FAILED', 'items.0.costIrr'])
  })
  it('two variants that swap their SKUs at the same moment never give an error of the server', async () => {
    let [a, b] = await variants(await product(), [red.id, blue.id])
    for (let i = 0; i < 12; i++) { const put = (v: V, sku: string) => me.put(`${A}/variants/${v.id}`, { sku, isActive: true, version: v.version }), r = await Promise.all([put(a!, b!.sku), put(b!, a!.sku)]); for (const x of r) expect([200, 409], x.text).toContain(x.status); const now = await Promise.all([a!, b!].map(async (v) => (await w.db.productVariant.findUniqueOrThrow({ where: { id: v.id }, select: { id: true, sku: true, version: true } })))); a = { ...a!, ...now[0]! }; b = { ...b!, ...now[1]! } }
  })
  it('a transaction that PostgreSQL ended for another one is done again, three times at most', async () => {
    const [one, two] = [(await variants(await product()))[0]!, (await variants(await product()))[0]!]; let runs = 0
    const step = (first: string, second: string) => w.db.change(async (tx) => { runs++; for (const id of [first, second]) { await tx.$executeRaw`SELECT 1 FROM product_variants WHERE id=${id}::uuid FOR UPDATE`; await new Promise((r) => setTimeout(r, 200)) } return 'done' })
    expect(await Promise.all([step(one.id, two.id), step(two.id, one.id)])).toEqual(['done', 'done']); expect(runs).toBe(3) // one of them needed a second turn
    runs = 0; await expect(w.db.change(async () => { runs++; throw Object.assign(new Error('again'), { code: 'P2034' }) })).rejects.toThrow('again'); expect(runs).toBe(3); runs = 0; await expect(w.db.change(async () => { runs++; throw new Error('other') })).rejects.toThrow('other'); expect(runs).toBe(1)
  })
  it('an archived product keeps its place in a hand-made collection while others are ordered', async () => {
    const c = await make('/collections', { slug: `k-${uid()}`, name: `کالکشن ${uid()}`, isAutomatic: false }), [x, y, z] = [await product(), await product(), await product()], url = `${A}/collections/${c.id}/products`, ids = async () => (await me.get(url)).body.items.map((p: Id) => p.id)
    await me.put(url, { productIds: [x.id, y.id, z.id], version: 1 }); await me.put(`${A}/products/${x.id}/status`, { status: 'ARCHIVED', version: x.version }); expect(await ids()).toEqual([y.id, z.id])
    expect((await me.put(url, { productIds: [z.id, y.id], version: 2 })).status).toBe(200); await me.put(`${A}/products/${x.id}/status`, { status: 'DRAFT', version: x.version + 1 }); expect(await ids()).toEqual([z.id, y.id, x.id])
  })
})

describe('price history in the database', () => {
  it('the application can read it, and nobody can write or change it', async () => {
    const [v] = await variants(await product())
    await asApp(async (c) => { for (const q of ['UPDATE price_history SET price_irr=1', 'DELETE FROM price_history', 'TRUNCATE price_history', `INSERT INTO price_history(variant_id,price_irr,reason) VALUES ('${v!.id}',1,'MANUAL')`, 'DELETE FROM products', 'DELETE FROM product_variants', 'UPDATE products SET number=number', 'UPDATE products SET created_at=now()']) await expect(c.query(q), q).rejects.toThrow(/permission denied|can only be updated to DEFAULT/) })
    await asMigrator(async (c) => { for (const q of ['UPDATE price_history SET price_irr=1', 'DELETE FROM price_history', 'TRUNCATE price_history']) await expect(c.query(q), q).rejects.toThrow(/append-only/) })
  })
  it('a change past the API is written too, without a name', async () => {
    const [v] = await variants(await product()); await asApp((c) => c.query('UPDATE product_variants SET price_irr=5000 WHERE id=$1', [v!.id]))
    expect((await me.get(`${A}/variants/${v!.id}/price-history`)).body[0]).toMatchObject({ priceIrr: '5000', staffName: null, reason: 'MANUAL' })
  })
})

describe('collections', () => {
  const auto = (rules: object) => make('/collections', { slug: `k-${uid()}`, name: `کالکشن ${uid()}`, isAutomatic: true, rules: { attributeIds: [], ...rules } }), idsIn = async (id: string) => (await me.get(`${A}/collections/${id}/products?pageSize=100`)).body.items.map((p: Id) => p.id) as string[]
  it('an automatic one follows gender, age, category, brand and attributes as the goods change', async () => {
    const top = await category(), sub = await category(top.id), brand = await make('/brands', { slug: `b-${uid()}`, name: `برند ${uid()}` }), attr = (group: string) => make('/attributes', { group, code: `a-${uid()}`, label: `ویژگی ${uid()}` })
    const [cotton, linen, winter] = [await attr('FABRIC'), await attr('FABRIC'), await attr('SEASON')], base = { categoryIds: [sub.id], brandId: brand.id }
    const girl = await product({ ...base, gender: 'GIRLS', attributeIds: [cotton.id, winter.id] }), boy = await product({ ...base, gender: 'BOYS', attributeIds: [linen.id] }), both = await product({ ...base, gender: 'UNISEX', attributeIds: [winter.id] })
    await variants(girl, [red.id], [sizes[0]!.id]); await variants(boy, [red.id], [sizes[2]!.id])
    const rule = async (r: object) => { const x = await me.post(`${A}/collections/preview?pageSize=100`, { attributeIds: [], categoryId: top.id, ...r }); expect(x.status, x.text).toBe(200); return x.body.items.map((p: Id) => p.id).sort() }, set = (...p: P[]) => p.map((x) => x.id).sort()
    expect(await rule({})).toEqual(set(girl, boy, both)); expect(await rule({ gender: 'GIRLS' })).toEqual(set(girl, both)); expect(await rule({ gender: 'BOYS' })).toEqual(set(boy, both)); expect(await rule({ gender: 'UNISEX' })).toEqual(set(both))
    expect(await rule({ minAgeMonths: 0, maxAgeMonths: 6 })).toEqual(set(girl)); expect(await rule({ minAgeMonths: 3, maxAgeMonths: 6 })).toEqual([]); expect(await rule({ minAgeMonths: 11, maxAgeMonths: 24 })).toEqual(set(boy))
    expect(await rule({ attributeIds: [cotton.id, linen.id] })).toEqual(set(girl, boy)); expect(await rule({ attributeIds: [cotton.id, linen.id, winter.id] })).toEqual(set(girl)); expect(await rule({ brandId: brand.id, gender: 'BOYS', attributeIds: [winter.id] })).toEqual(set(both))
    const c = await auto({ gender: 'BOYS', categoryId: top.id }); expect((await idsIn(c.id)).sort()).toEqual(set(boy, both))
    await me.put(`${A}/products/${girl.id}`, body(girl, { gender: 'UNISEX' })); expect((await idsIn(c.id)).sort()).toEqual(set(girl, boy, both))
    await me.put(`${A}/products/${boy.id}/status`, { status: 'ARCHIVED', version: boy.version }); expect((await idsIn(c.id)).sort()).toEqual(set(girl, both))
  })
  it('a hand-made one keeps its order; the kinds do not mix, also not in the database', async () => {
    const c = await make('/collections', { slug: `k-${uid()}`, name: `کالکشن ${uid()}`, isAutomatic: false }), [a, b] = [await product(), await product()], url = `${A}/collections/${c.id}/products`
    expect((await me.put(url, { productIds: [b.id, a.id], version: 1 })).body.version).toBe(2); expect(await idsIn(c.id)).toEqual([b.id, a.id]); expect((await me.put(url, { productIds: [a.id], version: 1 })).body.code).toBe('VERSION_CONFLICT')
    expect(code(await me.put(url, { productIds: [NOBODY], version: 2 }))).toEqual(['VALIDATION_FAILED', 'productIds'])
    const f = await auto({ gender: 'GIRLS' }); expect(code(await me.put(`${A}/collections/${f.id}/products`, { productIds: [a.id], version: 1 }))[0]).toBe('INVALID_STATE'); expect(code(await me.put(`${A}/collections/${c.id}`, { name: c.name, rules: { gender: 'GIRLS', attributeIds: [] }, version: 2 }))).toEqual(['VALIDATION_FAILED', 'rules'])
    await asApp(async (db) => {
      await expect(db.query('INSERT INTO collection_products(collection_id,product_id,sort_order) VALUES ($1,$2,0)', [f.id, a.id])).rejects.toThrow(/foreign key/); await expect(db.query('INSERT INTO collection_products(collection_id,is_automatic,product_id,sort_order) VALUES ($1,true,$2,0)', [f.id, a.id])).rejects.toThrow(/check constraint/)
      await expect(db.query(`UPDATE collections SET gender='GIRLS' WHERE id=$1`, [c.id])).rejects.toThrow(/rules_only_if_automatic/)
    })
  })
  it('states, dates and empty rules', async () => {
    const c = await auto({ gender: 'GIRLS' }), put = (status: string, version: number) => me.put(`${A}/collections/${c.id}/status`, { status, version })
    expect((await put('PUBLISHED', 1)).body.status).toBe('PUBLISHED'); expect((await put('PUBLISHED', 2)).body.code).toBe('INVALID_STATE'); expect((await put('ARCHIVED', 2)).body.status).toBe('ARCHIVED'); expect((await put('PUBLISHED', 3)).body.code).toBe('INVALID_STATE')
    expect((await me.put(`${A}/collections/${c.id}`, { name: 'x', rules: { gender: 'BOYS', attributeIds: [] }, version: 3 })).body.code).toBe('INVALID_STATE'); expect((await put('DRAFT', 3)).body.status).toBe('DRAFT')
    const bad = (o: object) => me.post(`${A}/collections`, { slug: `k-${uid()}`, name: `ک ${uid()}`, isAutomatic: true, rules: { gender: 'GIRLS', attributeIds: [] }, ...o })
    for (const [o, field] of [[{ rules: { attributeIds: [] } }, 'rules'], [{ rules: null }, 'rules'], [{ rules: { minAgeMonths: 3, attributeIds: [] } }, 'rules.maxAgeMonths'], [{ rules: { brandId: NOBODY, attributeIds: [] } }, 'rules.brandId'], [{ startsAt: '2027-01-02T00:00:00Z', endsAt: '2027-01-01T00:00:00Z' }, 'endsAt'], [{ startsAt: 'tomorrow' }, 'startsAt']] as const) { const r = await bad(o); expect([r.status, r.body.errors?.[0]?.field], JSON.stringify(o)).toEqual([422, field]) }
    expect((await bad({ startsAt: '2027-01-01T00:00:00Z', endsAt: '2027-02-01T00:00:00Z' })).body.endsAt).toBe('2027-02-01T00:00:00.000Z')
  })
})
