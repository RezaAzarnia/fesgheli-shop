import { randomBytes, randomUUID } from 'node:crypto'
import { mkdtempSync, readdirSync, rmSync, utimesSync } from 'node:fs'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import { crc32 } from 'node:zlib'
import type { Request } from 'express'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { AppError } from '../../src/common/problem.js'
import { parseEnv } from '../../src/config/env.js'
import { PrismaService } from '../../src/infra/prisma.service.js'
import { cleanMedia, processMedia } from '../../src/media/media-jobs.js'
import { MAX_AT_ONCE, MediaService } from '../../src/media/media.service.js'
import { inspect, isOurFault, MAX_BYTES, MAX_PIXELS, remake } from '../../src/media/picture.js'
import { FolderStorage, incomingKey, MEDIA_STORAGE, type MediaStorage, pictureKey, pictureOf } from '../../src/media/storage.js'
import { asApp, asMigrator, testEnv } from '../helpers/app.js'
import { type Client, World } from '../helpers/auth.js'

const A = '/admin', uid = () => randomBytes(4).toString('hex'), root = mkdtempSync(join(import.meta.dirname, '../../node_modules/.media-test-')), store = new FolderStorage(root), signal = new AbortController().signal
let w: World, me: Client, publisher: Client, system: { id: string; sizes: string[] }, color: { id: string }, category: { id: string }, brand: string
const make = async (path: string, body: object) => { const r = await me.post(A + path, body); expect(r.status, r.text).toBe(201); return r.body }
const photo = (width = 1200, height = 1600) => sharp({ create: { width, height, channels: 3, background: '#c8946a' } }).jpeg().toBuffer()
const send = (data: Buffer, type = 'image/jpeg', c = me) => c.post(`${A}/media`, data, { 'Content-Type': type })
const files = () => (readdirSync(root, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).length
const work = (id: string, s: MediaStorage = store) => processMedia(w.app.get(PrismaService), s, id)
const ready = async () => { const r = await send(await photo()); expect(r.status, r.text).toBe(201); await work(r.body.id); return r.body.id as string }
type P = { id: string; slug: string; version: number; missing: string[]; variants: { id: string; sku: string; version: number }[] } & Record<string, unknown>
const body = (p: P, o: object = {}) => ({ ...Object.fromEntries(['name', 'slug', 'gender', 'brandId', 'sizeSystemId', 'primaryCategoryId', 'categoryIds', 'attributeIds', 'specs', 'version'].map((k) => [k, p[k]])), ...o })
const draft = (): Promise<P> => make('/products', { name: `کالا ${uid()}`, slug: `m-${uid()}` })
const get = async (id: string): Promise<P> => (await me.get(`${A}/products/${id}`)).body
const complete = async (): Promise<P> => {
  const p = await draft(), r = await me.put(`${A}/products/${p.id}`, body(p, { sizeSystemId: system.id, categoryIds: [category.id], primaryCategoryId: category.id })); expect(r.status, r.text).toBe(200)
  await make(`/products/${p.id}/variants`, { colorIds: [color.id], sizeIds: [system.sizes[0]], priceIrr: '1000' })
  const m = await me.put(`${A}/products/${p.id}/media`, { items: [{ mediaId: await ready() }], version: r.body.version }); expect(m.status, m.text).toBe(200); return m.body
}
const status = (p: P, s: string, c = publisher) => c.put(`${A}/products/${p.id}/status`, { status: s, version: p.version })
const publish = async (p: P): Promise<P> => { const r = await status(p, 'PUBLISHED'); expect(r.status, r.text).toBe(200); return r.body }
const problem = (r: { status: number; body: { code?: string; errors?: { field: string; code: string }[] } }) => [r.status, r.body.code, r.body.errors?.map((e) => e.field)]

beforeAll(async () => {
  w = await World.start({ MEDIA_ROOT: root }); me = (await w.staff('catalog')).client; publisher = (await w.staff('manager')).client
  color = await make('/colors', { code: uid().slice(0, 6).toUpperCase(), name: `رنگ ${uid()}`, hex: '#aabbcc', family: 'سبز' }); category = await make('/categories', { slug: `c-${uid()}`, name: `دسته ${uid()}` }); brand = `b-${uid()}`
  const s = await make('/size-systems', { name: `نظام ${uid()}`, kind: 'AGE' }); system = { id: s.id, sizes: [(await make(`/size-systems/${s.id}/sizes`, { code: 'S', label: 'سایز' })).id] }
}, 60_000)
afterAll(async () => { await w.app.close(); rmSync(root, { recursive: true, force: true }) })

describe('an uploaded picture', () => {
  it('is written anew in every size, without a trace of the camera or of hidden data', async () => {
    const secret = `<script>${uid()}</script>`, place = '35/1 41/1 0/1'
    const raw = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#a9b79a' } }).jpeg().withExif({ IFD0: { Artist: secret }, IFD3: { GPSLatitude: place } }).withMetadata({ orientation: 6 }).toBuffer()
    const r = await send(Buffer.concat([raw, Buffer.from(secret)])); expect(r.body).toMatchObject({ status: 'PENDING', sources: [], failure: null })
    const job = await asApp(async (c) => (await c.query(`SELECT data->'data' AS d FROM pgboss.job WHERE name='media.process' AND data->'data'->>'mediaId'=$1`, [r.body.id])).rows); expect(job).toEqual([{ d: { mediaId: r.body.id } }])
    await work(r.body.id); const m = (await me.get(`${A}/media/${r.body.id}`)).body
    expect(m).toMatchObject({ status: 'READY', width: 2000, height: 3000 }); expect(m.sources.map((s: { width: number }) => s.width)).toEqual([320, 640, 1080, 1600, 2000]) // turned as the camera noted
    expect(await store.exists(incomingKey(r.body.id))).toBe(true) // until the cleaning of the next day: a backup of this moment may need it
    for (const s of m.sources) {
      const f = await w.shop().get(s.url.replace('/api/v1', '')), meta = await sharp(f.body as Buffer).metadata()
      expect([f.status, f.headers['content-type'], f.headers['cache-control'], f.headers['cross-origin-resource-policy']]).toEqual([200, 'image/webp', 'public, max-age=31536000, immutable', 'cross-origin'])
      expect([meta.width, meta.format, meta.exif, meta.xmp, meta.orientation]).toEqual([s.width, 'webp', undefined, undefined, undefined]); expect((f.body as Buffer).includes(secret)).toBe(false)
    }
  })
  it('a small one is never enlarged; PNG and WebP work, whatever the browser calls them', async () => {
    const png = await sharp({ create: { width: 500, height: 400, channels: 4, background: '#00000000' } }).png().toBuffer(), webp = await sharp(png).webp().toBuffer()
    for (const data of [png, webp]) { const r = await send(data, 'image/jpeg'); expect(r.status, r.text).toBe(201); await work(r.body.id); expect((await me.get(`${A}/media/${r.body.id}`)).body.sources.map((s: { width: number }) => s.width)).toEqual([320, 500]) }
  })
  it('A-03: whatever is not a picture is refused with the reason, and nothing is stored', async () => {
    const before = files(), rows = await w.db.mediaAsset.count({ where: { uploadedBy: { not: null } } }), png = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#fff' } }).png().toBuffer()
    const claims = (width: number, height: number) => { const b = Buffer.from(png); b.writeUInt32BE(width, 16); b.writeUInt32BE(height, 20); b.writeUInt32BE(crc32(b.subarray(12, 29)), 29); return b }
    const cases: [string, Buffer, number, string, string?][] = [
      ['SVG', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>'), 422, 'NOT_AN_IMAGE'], ['HTML named jpg', Buffer.from('<html><script>1</script></html>'), 422, 'NOT_AN_IMAGE'],
      ['only the first bytes', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]), 422, 'NOT_AN_IMAGE'], ['GIF', Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64'), 422, 'NOT_AN_IMAGE'], ['empty', Buffer.alloc(0), 422, 'NOT_AN_IMAGE'],
      ['bomb of 2.5 thousand megapixels', claims(50_000, 50_000), 422, 'TOO_LARGE'], ['long strip', claims(20_000, 10), 422, 'TOO_LARGE'],
    ]
    for (const [name, data, s, code] of cases) { const r = await send(data); expect([r.status, r.body.errors?.[0]?.code], name).toEqual([s, code]) }
    expect((await send(Buffer.alloc(10 * 1024 * 1024 + 1, 0xff))).status).toBe(413); // the reason arrives, not a broken connection
    expect((await send(await photo(), 'image/svg+xml')).status).toBe(415); expect((await me.post(`${A}/media`, { a: 1 })).status).toBe(415)
    expect((await send(await photo(), 'image/jpeg', (await w.staff('warehouse')).client)).status).toBe(403)
    expect([files(), await w.db.mediaAsset.count({ where: { uploadedBy: { not: null } } })]).toEqual([before, rows])
  })
  it('damage that only decoding shows is reported at the picture', async () => {
    const noise = await sharp(randomBytes(900 * 900 * 3), { raw: { width: 900, height: 900, channels: 3 } }).jpeg().toBuffer(), r = await send(noise.subarray(0, noise.length / 3)); expect(r.status, r.text).toBe(201)
    await work(r.body.id); expect((await me.get(`${A}/media/${r.body.id}`)).body).toMatchObject({ status: 'FAILED', failure: 'NOT_AN_IMAGE', sources: [] })
  })
  it('A-17: a worker that stops half-way starts again and leaves one set of files', async () => {
    const r = await send(await photo()), before = files(); let writes = 0
    const breaking = Object.assign(Object.create(store) as FolderStorage, { put: async (k: string, d: Buffer) => { if (++writes === 3) throw new Error('disk is full'); return store.put(k, d) } })
    await expect(work(r.body.id, breaking)).rejects.toThrow('disk is full'); expect((await me.get(`${A}/media/${r.body.id}`)).body.status).toBe('PENDING')
    await Promise.all([work(r.body.id), work(r.body.id).catch(() => undefined)]); await work(r.body.id); expect((await me.get(`${A}/media/${r.body.id}`)).body.status).toBe('READY'); expect(files()).toBe(before + 4) // 320, 640, 1080, master
  })
  it('a file has an address only under its exact name', async () => {
    const id = await ready(), code = async (p: string) => (await w.shop().get(`/media/products/${p}`)).status
    expect(await code(`${id}/320.webp`)).toBe(200)
    for (const p of [`${id}/321.webp`, `${id}/1600.webp`, `${randomUUID()}/320.webp`, `${id}/..%2f..%2fincoming`, `${id}/320.webp%00`]) expect(await code(p), p).toBe(404)
    for (const k of ['../x', `products/${id}/../../x`, `incoming/../${id}`, `products/${id}/320.jpg`, `incoming/${id}.part`]) { expect(pictureOf(k), k).toBeNull(); await expect(store.get(k), k).rejects.toThrow('not a key') }
  })
})

describe('publishing', () => {
  it('A-10: names everything that is missing, then works; the first date stays', async () => {
    const p = await draft(); expect(p.missing).toEqual(['primaryCategoryId', 'media', 'variants']); expect(problem(await status(p, 'PUBLISHED'))).toEqual([422, 'INCOMPLETE', ['primaryCategoryId', 'media', 'variants']])
    const full = await complete(); expect(full.missing).toEqual([]); expect((await status(full, 'PUBLISHED', me)).status).toBe(200)
    const one = await get(full.id), at = one['publishedAt']; expect(at).toBeTruthy(); expect((await status(one, 'PUBLISHED')).body.code).toBe('INVALID_STATE')
    const back = (await status(one, 'DRAFT')).body, gone = (await status(back, 'ARCHIVED')).body; expect((await status(gone, 'PUBLISHED')).body.code).toBe('INVALID_STATE')
    expect(await publish((await status(gone, 'DRAFT')).body)).toMatchObject({ publishedAt: at })
    expect(await asApp(async (c) => (await c.query('SELECT action FROM audit_logs WHERE entity_id=$1 ORDER BY id', [full.id])).rows.map((r) => r.action).slice(-5))).toEqual(['product.publish', 'product.unpublish', 'product.archive', 'product.restore', 'product.publish'])
  })
  it('a pending or failed picture, a switched-off variant and an unchecked size are not enough', async () => {
    const p = await complete(), pending = (await send(await photo())).body.id, r = await me.put(`${A}/products/${p.id}/media`, { items: [{ mediaId: pending }], version: p.version }); expect(r.body.missing).toEqual(['media'])
    await me.put(`${A}/variants/${p.variants[0]!.id}`, { sku: p.variants[0]!.sku, isActive: false, version: 1 }); const u = await me.put(`${A}/products/${p.id}`, body(r.body, { sizeChecked: false })); expect(problem(await status(u.body, 'PUBLISHED'))).toEqual([422, 'INCOMPLETE', ['media', 'variants', 'sizeChecked']])
    expect((await me.put(`${A}/products/${p.id}`, body(u.body))).body.sizeChecked).toBe(false) // left out: nobody has confirmed it
    await asApp(async (c) => { for (const q of [`UPDATE products SET status='PUBLISHED', published_at=now() WHERE id=$1`]) await expect(c.query(q, [p.id])).rejects.toThrow(/published_size_is_checked/) })
  })
  it('a published product cannot lose what it needs', async () => {
    const p = await publish(await complete()), v = p.variants[0]!
    expect(problem(await me.put(`${A}/products/${p.id}`, body(p, { categoryIds: [], primaryCategoryId: null })))).toEqual([409, 'PUBLISHED_INCOMPLETE', ['primaryCategoryId']])
    expect(problem(await me.put(`${A}/products/${p.id}/media`, { items: [], version: p.version }))).toEqual([409, 'PUBLISHED_INCOMPLETE', ['media']])
    expect(problem(await me.put(`${A}/variants/${v.id}`, { sku: v.sku, isActive: false, version: v.version }))).toEqual([409, 'PUBLISHED_INCOMPLETE', ['variants']])
    expect(await get(p.id)).toMatchObject({ version: p.version, missing: [], status: 'PUBLISHED' })
    expect((await me.put(`${A}/products/${p.id}`, body(p, { name: 'نام تازه' }))).status).toBe(200)
  })
  it('pictures keep their order, text and colour; the first is the main one; unknown ones are refused', async () => {
    const [a, b] = [await ready(), await ready()], p = await draft(), put = (items: object[], version = p.version) => me.put(`${A}/products/${p.id}/media`, { items, version })
    const r = await put([{ mediaId: b, altText: ' رامپر  كرم ', colorId: color.id }, { mediaId: a }]); expect(r.body.media).toMatchObject([{ id: b, altText: 'رامپر کرم', colorId: color.id, status: 'READY' }, { id: a, altText: null }])
    expect((await me.get(`${A}/products?pageSize=100`)).body.items.find((x: { id: string }) => x.id === p.id).imageUrl).toBe(`/api/v1/media/${pictureKey(b, 320)}`)
    expect((await put([{ mediaId: a }])).body.code).toBe('VERSION_CONFLICT'); for (const items of [[{ mediaId: randomUUID() }], [{ mediaId: a, colorId: randomUUID() }], [{ mediaId: a }, { mediaId: a }]]) expect((await put(items, r.body.version)).status).toBe(422)
  })
})

describe('another size system', () => {
  it('replaces the sizes of a product that was never published; its variants stay the same ones', async () => {
    const p = await complete(), url = `${A}/products/${p.id}/size-system`, from = system.sizes[0]!, kept = p.variants[0]!
    const n = await make('/size-systems', { name: `عددی ${uid()}`, kind: 'NUMBER' }), [s40, s45] = [await make(`/size-systems/${n.id}/sizes`, { code: '40', label: '۴۰' }), await make(`/size-systems/${n.id}/sizes`, { code: '45', label: '۴۵' })]
    const change = (sizes: object[], version = p.version, c = me) => c.put(url, { sizeSystemId: n.id, sizes, version })
    expect(problem(await change([{ from: s40.id, to: s40.id }]))).toEqual([422, 'VALIDATION_FAILED', ['sizes']]) // not a size of the product
    expect(problem(await change([{ from, to: s40.id }, { from: s45.id, to: s45.id }]))).toEqual([422, 'VALIDATION_FAILED', ['sizes']])
    expect(problem(await change([{ from, to: from }]))).toEqual([422, 'VALIDATION_FAILED', ['sizes']]) // not a size of the new system
    expect((await change([{ from, to: s40.id }], p.version + 1)).status).toBe(409)
    await me.put(`${A}/products/${p.id}`, body(p, { sizeChecked: true })); const checked = await get(p.id); expect(checked.missing).toEqual([])
    const two = await Promise.all([change([{ from, to: s40.id }], checked.version), change([{ from, to: s45.id }], checked.version)]); expect(two.map((r) => r.status).sort()).toEqual([200, 409])
    const now = await get(p.id); expect([now['sizeSystemId'], now['sizeChecked'], now.missing]).toEqual([n.id, false, ['sizeChecked']]) // the new sizes must be looked at again
    expect(now.variants[0]).toMatchObject({ id: kept.id, sku: kept.sku, version: kept.version + 1, sizeLabel: two[0]!.status === 200 ? '۴۰' : '۴۵' })

    await me.put(`${A}/products/${p.id}`, body(now, { sizeChecked: true })); const out = await publish(await get(p.id)), draftAgain = await status(out, 'DRAFT')
    const back = { sizeSystemId: system.id, sizes: [{ from: (now.variants[0] as unknown as { sizeId: string }).sizeId, to: from }], version: draftAgain.body.version }
    expect(problem(await me.put(url, back))).toEqual([409, 'SIZE_SYSTEM_FIXED', ['sizeSystemId']]) // someone may have bought it by its size
    await expect(asApp((c) => c.query('UPDATE product_variants SET size_id = size_id WHERE id = $1', [kept.id]))).rejects.toMatchObject({ constraint: 'size_is_fixed_once_published' }) // nor by hand
  })
})

describe('old addresses', () => {
  const to = (from: string) => w.db.urlRedirect.findUnique({ where: { fromPath: `/product/${from}` } }).then((r) => r?.toPath ?? null), rename = async (p: P, slug: string) => { const now = await get(p.id); return me.put(`${A}/products/${p.id}`, body(now, { slug })) }
  it('lead to the present one, after two changes and after going back, and belong to the product for ever', async () => {
    const p = await publish(await complete()), [one, two, three] = [p.slug, `${brand}-2-${uid()}`, `${brand}-3-${uid()}`]
    await rename(p, two); await rename(p, three); expect([await to(one), await to(two), await to(three)]).toEqual([`/product/${three}`, `/product/${three}`, null])
    expect((await me.post(`${A}/products`, { name: 'x', slug: one })).body).toMatchObject({ code: 'DUPLICATE', errors: [{ field: 'slug' }] }); expect((await rename(await draft(), two)).body.code).toBe('DUPLICATE')
    expect((await rename(p, one)).status).toBe(200); expect([await to(one), await to(two), await to(three)]).toEqual([null, `/product/${one}`, `/product/${one}`])
  })
  it('a draft that was never published leaves none', async () => { const p = await draft(); await rename(p, `${p.slug}-x`); expect(await to(p.slug)).toBeNull() })
  it('never lead to another site', () => asApp(async (c) => { for (const t of ['//evil.example', 'https://evil.example', '/a?b=1']) await expect(c.query('INSERT INTO url_redirects(from_path,to_path) VALUES ($1,$2)', [`/x-${uid()}`, t]), t).rejects.toThrow(/check constraint/) }))
})

describe('the daily cleaning', () => {
  it('a picture that was let go today stays today, however old it is, and can be put back', async () => {
    const id = await ready(), p = await draft(), put = (items: object[], version: number) => me.put(`${A}/products/${p.id}/media`, { items, version }), rowsLeft = () => w.db.mediaAsset.count({ where: { id } })
    await put([{ mediaId: id }], 1); await asMigrator((c) => c.query(`UPDATE media_assets SET created_at = now() - interval '40 days', unused_since = now() - interval '40 days' WHERE id = $1`, [id]))
    expect((await put([], 2)).status).toBe(200); await cleanMedia(w.db, store, { signal }); expect(await rowsLeft()).toBe(1); expect((await put([{ mediaId: id }], 3)).status).toBe(200)
    await put([], 4); await cleanMedia(w.db, store, { signal }, Date.now() + 25 * 3_600_000); expect(await rowsLeft()).toBe(0)
  })
  it('while pictures are being attached: what is used stays, and an attached one is never without its row', async () => {
    const ids = [await ready(), await ready(), await ready(), await ready()], ps = await Promise.all(ids.map(() => draft())); await asMigrator((c) => c.query(`UPDATE media_assets SET unused_since = now() - interval '2 days' WHERE id = ANY($1)`, [ids]))
    const attach = ps.map((p, i) => me.put(`${A}/products/${p.id}/media`, { items: [{ mediaId: ids[i] }], version: 1 })), clean = Array.from({ length: 3 }, () => cleanMedia(w.db, store, { signal }).catch((e: { code?: string }) => e.code)) // a foreign key may stop one of them; the job then tries again
    const answers = await Promise.all(attach); await Promise.all(clean); for (const [i, r] of answers.entries()) { expect([200, 422]).toContain(r.status); expect(await w.db.mediaAsset.count({ where: { id: ids[i]! } }), String(r.status)).toBe(r.status === 200 ? 1 : 0) }
  })
  it('deletes only what nothing uses: files without a row, then rows, their files a day later', async () => {
    const [used, unused, fresh] = [await ready(), await ready(), await ready()], orphan = randomUUID(), stuck = (await send(await photo())).body.id as string, p = await draft()
    await me.put(`${A}/products/${p.id}/media`, { items: [{ mediaId: used }, { mediaId: stuck }], version: 1 }); await store.put(incomingKey(orphan), Buffer.from('x')); await store.put(pictureKey(orphan, 320), Buffer.from('x')); await store.put(incomingKey(used), Buffer.from('left over'))
    const old = new Date(Date.now() - 25 * 3_600_000), age = (key: string) => utimesSync(join(root, ...key.split('/')), old, old)
    for (const id of [used, unused, orphan]) age(pictureKey(id, 320)); for (const id of [orphan, used, stuck]) age(incomingKey(id))
    await asMigrator((c) => c.query(`UPDATE media_assets SET created_at=$1, unused_since=$1 WHERE id=ANY($2::uuid[])`, [old, [used, unused, stuck]]))
    const has = async () => Promise.all([pictureKey(used, 320), pictureKey(unused, 320), pictureKey(fresh, 320), pictureKey(orphan, 320), incomingKey(orphan), incomingKey(used), incomingKey(stuck)].map((k) => store.exists(k))), rows = async () => (await w.db.mediaAsset.findMany({ where: { id: { in: [used, unused, fresh, stuck] } }, select: { id: true } })).map((r) => r.id).sort()
    await cleanMedia(w.db, store, { signal }); expect(await has()).toEqual([true, true, true, false, false, false, true]); expect(await rows()).toEqual([used, fresh, stuck].sort())
    expect((await me.get(`${A}/media/${stuck}`)).body).toMatchObject({ status: 'FAILED', failure: 'NOT_PROCESSED' })
    await cleanMedia(w.db, store, { signal }); expect(await has()).toEqual([true, false, true, false, false, false, false])
  })
})

describe('findings of the review', () => {
  it('an address that a product is just leaving cannot be taken by another one', async () => {
    for (const q of [null, await draft()]) {
      const p = await publish(await complete()), one = p.slug, taken = await asApp(async (c) => { // the rename is held open until the other request waits for it
        await c.query('BEGIN'); await c.query('UPDATE products SET slug = $2 WHERE id = $1', [p.id, `${one}-new`]); await c.query('INSERT INTO url_redirects(from_path, to_path) VALUES ($1, $2)', [`/product/${one}`, `/product/${one}-new`])
        const other = q ? me.put(`${A}/products/${q.id}`, body(q, { slug: one })) : me.post(`${A}/products`, { name: 'x', slug: one }), me_ = (await c.query('SELECT pg_backend_pid() AS pid')).rows[0].pid
        await vi.waitFor(async () => expect((await asApp((x) => x.query('SELECT 1 FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))', [me_]))).rowCount).toBe(1), 5_000)
        await c.query('COMMIT'); return other
      })
      expect([taken.status, taken.body.code, taken.body.errors?.[0]?.field]).toEqual([409, 'DUPLICATE', 'slug']); expect(await w.db.product.count({ where: { slug: one } })).toBe(0)
    }
  })
  it('the date of the first publication cannot be changed in the database either', async () => {
    const p = await publish(await complete()); for (const at of [null, new Date()]) await expect(w.db.product.update({ where: { id: p.id }, data: { status: 'DRAFT', publishedAt: at } })).rejects.toThrow(/first publication|first_publication_stays/)
  })
  it('only a few pictures at once, and none that the person was told had failed', async () => {
    const media = w.app.get(MediaService), slow = new PassThrough() as unknown as Request, rows = () => w.db.mediaAsset.count(); Object.assign(slow, { is: () => 'image/jpeg', headers: {}, res: { writableEnded: false } })
    const info = { requestId: 't', ip: null, userAgent: null }, actor = { id: null } as never, held = Array.from({ length: MAX_AT_ONCE }, () => media.upload(actor, slow, info).catch((e: AppError) => e.code))
    expect((await send(await photo())).body.code).toBe('BUSY'); const before = await rows(); Object.assign(slow, { res: { writableEnded: true } }); (slow as unknown as PassThrough).end(await photo())
    expect(new Set(await Promise.all(held))).toEqual(new Set(['REQUEST_TIMEOUT'])); expect(await rows()).toBe(before); expect((await send(await photo())).status).toBe(201)
  })
  it('a computer without memory is not a fault of the picture; a file that is too large is one, wherever it comes from', async () => {
    for (const [m, ours] of [['unable to allocate 123 bytes', true], ['timeout: 30% complete', true], ['vips_malloc: out of memory', true], ['VipsJpeg: premature end of JPEG image', false], ['pngload_buffer: libspng read error', false]] as const) expect(isOurFault(new Error(m)), m).toBe(ours)
    await expect(inspect(Buffer.concat([await photo(), Buffer.alloc(MAX_BYTES)]))).rejects.toMatchObject({ fault: 'TOO_LARGE' })
  })
  it('the decoder has its own limit of pixels, also when the header was believed', async () => {
    const big = await sharp({ create: { width: 7000, height: 6000, channels: 3, background: 'red' } }).png().toBuffer(); await expect(sharp(big, { limitInputPixels: MAX_PIXELS }).raw().toBuffer()).rejects.toThrow(/pixel limit/); await expect(remake(big)).rejects.toMatchObject({ fault: 'TOO_LARGE' })
  })
})

describe('the place of the files', () => {
  it('A-18: another storage needs no change in products; without one there is a clear answer', async () => {
    const memory = new Map<string, Buffer>(), other: MediaStorage = { put: async (k, d) => void memory.set(k, d), get: async (k) => memory.get(k) ?? null, exists: async (k) => memory.has(k), delete: async (k) => void memory.delete(k), list: async function* () { for (const key of memory.keys()) yield { key, modifiedAt: new Date() } } }
    const x = await World.start({ MEDIA_BASE_URL: 'https://pictures.example/shop/' }); try {
      const c = (await x.staff('catalog')).client; expect((await send(await photo(), 'image/jpeg', c)).body.code).toBe('MEDIA_UNAVAILABLE')
      Object.assign(x.app.get(MediaService), { storage: other }); expect(x.app.get(MEDIA_STORAGE)).toBeNull()
      const r = await send(await photo(), 'image/jpeg', c); await work(r.body.id, other); expect((await c.get(`${A}/media/${r.body.id}`)).body.sources[0].url).toBe(`https://pictures.example/shop/${pictureKey(r.body.id, 320)}`); expect([...memory.keys()]).toHaveLength(5)
    } finally { await x.app.close() }
  })
  it('production refuses a local folder and plain http', () => {
    const e = { ...testEnv(), NODE_ENV: 'production' } as unknown as Record<string, string>
    for (const [name, value, why] of [['MEDIA_ROOT', root, 'D-19'], ['MEDIA_BASE_URL', 'http://x.example/', 'https']] as const) expect(() => parseEnv({ ...Object.fromEntries(Object.entries(e).map(([k, v]) => [k, String(v)])), [name]: value })).toThrow(new RegExp(`${name}: .*${why}`))
    for (const bad of ['media', 'https://x.example', 'javascript:alert(1)/']) expect(() => testEnv({ MEDIA_BASE_URL: bad }), bad).toThrow('MEDIA_BASE_URL')
  })
})
