import { randomBytes } from 'node:crypto'
import { execFile, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { RouteRules } from '../../src/access/access.js'
import { AuditService } from '../../src/audit/audit.service.js'
import { fillStarterData } from '../../src/catalog/starter.js'
import { CATEGORIES, COLORS } from '../../src/catalog/starter-data.js'
import { ENV, type Env } from '../../src/config/env.js'
import { PrismaService } from '../../src/infra/prisma.service.js'
import { JobQueue } from '../../src/jobs/job-queue.js'
import { MediaService } from '../../src/media/media.service.js'
import { FolderStorage } from '../../src/media/storage.js'
import { type ImportProduct, importFile, importProducts } from '../../src/products/import.js'
import { asApp, asMigrator } from '../helpers/app.js'
import { type Client, World } from '../helpers/auth.js'

let w: World, me: Client, firstFill: boolean[]
const A = '/admin'
const uid = () => randomBytes(4).toString('hex'), up = () => uid().slice(0, 6).toUpperCase()
const NOBODY = '3f0c2a52-6b1e-4d1c-9a51-0f5b7a3f8f11'
const make = async (path: string, body: object) => { const r = await me.post(A + path, body); expect(r.status, r.text).toBe(201); return r.body }
const category = (o: object = {}) => { const u = uid(); return make('/categories', { slug: `c-${u}`, name: `دسته ${u}`, ...o }) }
const system = (o: object = {}) => make('/size-systems', { name: `نظام ${uid()}`, kind: 'AGE', ...o })
const catUpdate = (c: Record<string, unknown>, o: object = {}) => ({ name: c['name'], parentId: c['parentId'], isVisible: c['isVisible'], version: c['version'], ...o })
const auditOf = (id: string) => asApp(async (c) => (await c.query('SELECT action, before, after, staff_id FROM audit_logs WHERE entity_id=$1 ORDER BY id', [id])).rows)

beforeAll(async () => {
  w = await World.start()
  firstFill = await Promise.all([1, 2, 3].map(() => fillStarterData(w.db, w.app.get(AuditService))))
  me = (await w.staff('catalog')).client
}, 60_000)
afterAll(() => w.app.close())

describe('starter data', () => {
  it('is written once, also by three commands at the same moment', async () => {
    expect(firstFill.filter(Boolean)).toHaveLength(1)
    const all = (await me.get(`${A}/categories`)).body as { slug: string; id: string; parentId: string | null }[], by = new Map(all.map((c) => [c.slug, c]))
    for (const [slug, , children = []] of CATEGORIES) { expect(by.get(slug)!.parentId).toBeNull(); for (const [s] of children) expect(by.get(s)!.parentId).toBe(by.get(slug)!.id) }
    expect((await me.get(`${A}/colors`)).body.filter((c: { code: string }) => COLORS.some((x) => x[0] === c.code))).toHaveLength(COLORS.length)
  })
  it('keeps the sizes 30 to 50 as numbers, without an invented age', async () => {
    const s = (await me.get(`${A}/size-systems`)).body.find((x: { name: string }) => x.name === 'عددی')
    expect(s.sizes.map((x: { label: string }) => x.label)).toEqual(['۳۰', '۳۵', '۴۰', '۴۵', '۵۰'])
    expect(s.sizes.every((x: { minAgeMonths: unknown }) => x.minAgeMonths === null)).toBe(true)
  })
})

describe('the starter command', () => {
  it('says that a second run changed nothing', () => {
    const { MIGRATE_DATABASE_URL: _drop, ...env } = process.env // the command refuses the migration role, as on a server
    const r = spawnSync(process.execPath, ['dist/catalog/starter-cli.js'], { env, encoding: 'utf8' })
    expect([r.status, r.stdout, r.stderr]).toEqual([0, 'starter data was written before; nothing changed\n', ''])
  })
  it('writes nothing when an entry made by hand is in the way', async () => {
    const u = uid(), taken = await make('/attributes', { group: 'FABRIC', code: `t-${u}`, label: `پارچه ${u}` })
    // Everything before the last entry fits, so it has been written when the last one fails.
    const data = { categories: [[`p-${u}`, `والد ${u}`, [[`k-${u}`, `فرزند ${u}`]]]], colors: [[up(), `رنگ ${u}`, '#AABBCC', 'سبز']], sizeSystems: [{ name: `نظام ${u}`, kind: 'TEXT', sizes: [['S', 'کوچک']] }], attributes: [['FABRIC', taken.code, `دیگر ${u}`]] }
    const left = async () => [await w.db.category.count({ where: { slug: { endsWith: u } } }), await w.db.color.count({ where: { name: { endsWith: u } } }), await w.db.sizeSystem.count({ where: { name: { endsWith: u } } })]
    // The mark of the first run cannot be removed, so this run is told that there is none.
    const forgetful = { $transaction: (f: (tx: object) => unknown, o: object) => w.db.$transaction((tx) => f(new Proxy(tx, { get: (t, k) => (k === 'auditLog' ? { count: async () => 0, create: (q: never) => t.auditLog.create(q) } : t[k as never]) })) as Promise<unknown>, o) }
    await expect(fillStarterData(forgetful as never, w.app.get(AuditService), data as never)).rejects.toMatchObject({ code: 'P2002' })
    expect(await left()).toEqual([0, 0, 0])
    data.attributes[0]![1] = `free-${u}`; expect(await fillStarterData(forgetful as never, w.app.get(AuditService), data as never)).toBe(true); expect(await left()).toEqual([2, 1, 1]) // only the last entry was in the way
  })
})

describe('every list: create, change, hide', () => {
  const lists: [string, () => object, object][] = [
    ['/brands', () => ({ slug: `b-${uid()}`, name: `برند ${uid()}` }), { name: 'x' }],
    ['/colors', () => ({ code: up(), name: `رنگ ${uid()}`, hex: '#aabbcc', family: 'سبز' }), { name: 'x', hex: '#112233', family: 'آبی' }],
    ['/size-guides', () => ({ name: `راهنما ${uid()}`, columns: ['سایز', 'قد'], rows: [['۳۰', '۵۰']], note: '' }), { name: 'x', columns: ['سایز'], rows: [['۳۵']], note: 'یادداشت' }],
    ['/size-systems', () => ({ name: `نظام ${uid()}`, kind: 'TEXT' }), { name: 'x' }],
    ['/attributes', () => ({ group: 'FABRIC', code: `f-${uid()}`, label: `پارچه ${uid()}` }), { label: 'x' }],
    ['/categories', () => ({ slug: `c-${uid()}`, name: `دسته ${uid()}` }), { name: 'x', seoTitle: 'عنوان' }],
  ]
  it.each(lists)('%s', async (path, body, change) => {
    const sent = body(), row = await make(path, sent), flag = path === '/categories' ? 'isVisible' : 'isActive'
    expect(row).toMatchObject({ version: 1, [flag]: true })
    const next = { ...change, ...('name' in change ? { name: `نو ${uid()}` } : { label: `نو ${uid()}` }), [flag]: false, version: 1 }
    const changed = await me.put(`${A}${path}/${row.id}`, next)
    expect(changed.status, changed.text).toBe(200); expect(changed.body).toMatchObject({ ...next, version: 2 })
    expect((await me.get(A + path)).body.find((x: { id: string }) => x.id === row.id)).toMatchObject({ ...next, version: 2 })
    // an old version, an unknown entry, a repeated create, an unknown field
    expect((await me.put(`${A}${path}/${row.id}`, next)).body.code).toBe('VERSION_CONFLICT')
    expect((await me.put(`${A}${path}/${NOBODY}`, next)).status).toBe(404)
    const key = ['slug', 'code'].find((k) => k in sent)
    const again = await me.post(A + path, { ...sent, ...(key ? { [key === 'slug' || key === 'code' ? ('label' in sent ? 'label' : 'name') : key]: `دیگر ${uid()}` } : { name: next['name' as never] }) })
    expect([again.status, again.body.code, again.body.errors[0]]).toEqual([409, 'DUPLICATE', { field: key ?? 'name', code: 'DUPLICATE' }])
    expect((await me.put(`${A}${path}/${row.id}`, { ...next, version: 2, slug: 'new', kind: 'AGE' })).body.errors.map((e: { code: string }) => e.code)).toContain('UNKNOWN_FIELD')
    expect((await me.put(`${A}${path}/${String(row.id).toUpperCase()}`, { ...next, [flag]: true, version: 2 })).body).toMatchObject({ id: row.id, [flag]: true, version: 3 })
    const log = await auditOf(row.id)
    expect(log.map((l) => l.action.split('.')[2])).toEqual(['create', 'update', 'update'])
    expect(log[1]!.after).toMatchObject({ [flag]: false }); expect(log[1]!.before).toMatchObject({ [flag]: true }); expect(log[1]!.staff_id).toBeTruthy()
  })
  it('makes Arabic letters Persian, so the same name cannot exist twice', async () => {
    const u = uid(), b = await make('/brands', { slug: `b-${u}`, name: `  كيان  ${u}` })
    expect(b.name).toBe(`کیان ${u}`)
    expect((await me.post(`${A}/brands`, { slug: `z-${u}`, name: `کیان ${u}` })).body.errors[0].field).toBe('name')
  })
  it('refuses bad input with the name of the field', async () => {
    for (const [path, body, field] of [
      ['/brands', { slug: 'Bad Slug', name: 'x' }, 'slug'], ['/brands', { slug: `b-${uid()}`, name: ' \u200c ' }, 'name'], ['/colors', { code: 'abc', name: 'x', hex: '#aabbcc', family: 'x' }, 'code'], ['/colors', { code: up(), name: 'x', hex: 'red', family: 'x' }, 'hex'],
      ['/size-guides', { name: 'x', columns: ['a', 'b'], rows: [['1']] }, 'rows'], ['/size-guides', { name: 'x', columns: ['a'], rows: [[{ a: 1 }]] }, 'rows'], ['/size-guides', { name: 'x', columns: [' '], rows: [['1']] }, 'columns'],
      ['/size-systems', { name: 'x', kind: 'SHOE' }, 'kind'], ['/size-systems', { name: 'x', kind: 'AGE', brandId: NOBODY }, 'brandId'], ['/size-systems', { name: 'x', kind: 'AGE', sizeGuideId: NOBODY }, 'sizeGuideId'],
      ['/attributes', { group: 'GENDER', code: 'girl', label: 'x' }, 'group'], ['/categories', { slug: `c-${uid()}`, name: 'x', parentId: NOBODY }, 'parentId'],
    ] as const) { const r = await me.post(A + path, body); expect([r.status, r.body.errors?.[0]?.field], `${path} ${JSON.stringify(body)}`).toEqual([422, field]) }
  })
  it('20 equal requests at once make one entry', async () => {
    const body = { slug: `b-${uid()}`, name: `هم‌زمان ${uid()}` }, codes = (await Promise.all(Array.from({ length: 20 }, () => me.post(`${A}/brands`, body)))).map((r) => r.status)
    expect(codes.filter((c) => c === 201)).toHaveLength(1); expect(codes.filter((c) => c === 409)).toHaveLength(19)
  })
  it('of 10 people who change one entry at once, one succeeds', async () => {
    const b = await make('/brands', { slug: `b-${uid()}`, name: `رقابت ${uid()}` })
    const r = await Promise.all(Array.from({ length: 10 }, () => me.put(`${A}/brands/${b.id}`, { name: `برنده ${uid()}`, isActive: true, version: 1 })))
    expect(r.filter((x) => x.status === 200)).toHaveLength(1); expect(r.filter((x) => x.body.code === 'VERSION_CONFLICT')).toHaveLength(9)
  })
  it('a change without its audit entry does not happen', async () => {
    const slug = `b-${uid()}`; vi.spyOn(w.app.get(AuditService), 'staff').mockRejectedValueOnce(new Error('audit failed'))
    expect((await me.post(`${A}/brands`, { slug, name: `ردپا ${uid()}` })).status).toBe(500); expect(await w.db.brand.count({ where: { slug } })).toBe(0)
  })
  it('the audit trail keeps Persian text as it was typed', async () => {
    const s = await system(), z = await make(`/size-systems/${s.id}/sizes`, { code: 'A', label: '۳ تا ۶ ماه' }); expect((await auditOf(z.id))[0]!.after.label).toBe('۳ تا ۶ ماه')
  })
  it('every read asks for catalog.read, every write for catalog.write', () => {
    const rules = w.app.get(RouteRules).list().filter((r) => r.name.startsWith('CatalogController.')); expect(rules).toHaveLength(25)
    for (const r of rules) expect(r.rule, r.name).toEqual({ kind: 'staff', permission: /\.(create|update|order)/.test(r.name) ? 'catalog.write' : 'catalog.read' })
  })
  it('who may read but not write changes nothing', async () => {
    const support = (await w.staff('support')).client
    expect((await support.get(`${A}/categories`)).status).toBe(200)
    expect((await support.post(`${A}/categories`, { slug: `c-${uid()}`, name: 'x' })).status).toBe(403)
  })
})

describe('sizes', () => {
  it('every kind, also one of a brand; ages and heights in every kind', async () => {
    const brand = await make('/brands', { slug: `b-${uid()}`, name: `برند ${uid()}` })
    for (const kind of ['AGE', 'NUMBER', 'TEXT', 'HEIGHT', 'FREE']) expect((await system({ kind })).kind).toBe(kind)
    const s = await system({ kind: 'HEIGHT', brandId: brand.id }); expect(s.brandId).toBe(brand.id)
    expect(await make(`/size-systems/${s.id}/sizes`, { code: '62', label: '۶۲', minHeightCm: 57, maxHeightCm: 62, minAgeMonths: 3, maxAgeMonths: 6 })).toMatchObject({ systemId: s.id, minAgeMonths: 3, maxHeightCm: 62 })
    expect((await me.post(`${A}/size-systems/${NOBODY}/sizes`, { code: '62', label: '۶۲' })).status).toBe(404)
  })
  it('a range has two ends in the right order', async () => {
    const s = await system()
    for (const o of [{ minAgeMonths: 3 }, { maxAgeMonths: 3 }, { minAgeMonths: 6, maxAgeMonths: 6 }, { minHeightCm: 70, maxHeightCm: 60 }]) expect((await me.post(`${A}/size-systems/${s.id}/sizes`, { code: 'A', label: 'الف', ...o })).body.errors[0].code, JSON.stringify(o)).toBe('RANGE')
  })
  it('one code in one system once, in another system again; and ranges can be removed', async () => {
    const [a, b] = [await system(), await system()], body = { code: 'S', label: 'کوچک', minAgeMonths: 0, maxAgeMonths: 3 }
    const s = await make(`/size-systems/${a.id}/sizes`, body); await make(`/size-systems/${b.id}/sizes`, body)
    expect((await me.post(`${A}/size-systems/${a.id}/sizes`, { ...body, label: 'دیگر' })).body.errors[0].field).toBe('code')
    expect((await me.post(`${A}/size-systems/${a.id}/sizes`, { ...body, code: 'M' })).body.errors[0].field).toBe('label')
    expect((await me.put(`${A}/sizes/${s.id}`, { label: 'کوچک', isActive: true, version: 1 })).body).toMatchObject({ minAgeMonths: null, maxAgeMonths: null })
  })
})

describe('order', () => {
  it('sizes: the new order is kept; a missing, foreign or doubled id is refused', async () => {
    const s = await system(), ids: string[] = []
    for (const c of ['A', 'B', 'C']) ids.push((await make(`/size-systems/${s.id}/sizes`, { code: c, label: `س ${c}` })).id)
    const url = `${A}/size-systems/${s.id}/sizes/order`, want = [ids[2]!, ids[0]!, ids[1]!]
    expect((await me.put(url, { ids: want })).status).toBe(204)
    expect((await me.get(`${A}/size-systems`)).body.find((x: { id: string }) => x.id === s.id).sizes.map((x: { id: string }) => x.id)).toEqual(want)
    expect((await me.put(url, { ids: ids.slice(1) })).body.code).toBe('VERSION_CONFLICT')
    expect((await me.put(url, { ids: [...ids.slice(1), NOBODY] })).body.code).toBe('VERSION_CONFLICT')
    expect((await me.put(url, { ids: [ids[0], ids[0], ids[1]] })).status).toBe(422)
    expect((await auditOf(s.id)).at(-1)).toMatchObject({ action: 'catalog.size.order', after: { ids: want } })
  })
  it('a full list takes no more, can still be ordered, and is not filled by a move', async () => {
    const s = await system(), top = await category(), other = await category(), child = await category({ parentId: other.id }), u = uid()
    await asApp(async (c) => {
      await c.query(`INSERT INTO sizes(system_id,code,label,sort_order) SELECT $1, 'N'||i, 'n'||i, i FROM generate_series(0,499) i`, [s.id])
      await c.query(`INSERT INTO categories(parent_id,slug,name,sort_order) SELECT $1, $2||'-'||i, 'n'||i, i FROM generate_series(0,499) i`, [top.id, u])
    })
    expect((await me.post(`${A}/size-systems/${s.id}/sizes`, { code: 'X', label: 'x' })).body.code).toBe('LIST_FULL')
    expect((await me.put(`${A}/categories/${child.id}`, catUpdate(child, { parentId: top.id }))).body.code).toBe('LIST_FULL')
    const ids = (await w.db.size.findMany({ where: { systemId: s.id }, orderBy: { sortOrder: 'desc' } })).map((x) => x.id)
    expect((await me.put(`${A}/size-systems/${s.id}/sizes/order`, { ids: ids.map((i) => i.toUpperCase()) })).status).toBe(204)
    expect((await w.db.size.findMany({ where: { systemId: s.id }, orderBy: { sortOrder: 'asc' } })).map((x) => x.id)).toEqual(ids)
  })
  it('categories: only among the children of one parent', async () => {
    const top = await category(), a = await category({ parentId: top.id }), b = await category({ parentId: top.id })
    expect([a.sortOrder, b.sortOrder]).toEqual([0, 1])
    expect((await me.put(`${A}/categories/order`, { parentId: top.id, ids: [b.id, a.id] })).status).toBe(204)
    expect((await me.put(`${A}/categories/order`, { ids: [b.id, a.id] })).body.code).toBe('VERSION_CONFLICT')
  })
  it('the other ordered lists', async () => {
    for (const [path, extra, pick] of [['/colors', {}, () => true], ['/size-systems', {}, () => true], ['/attributes', { group: 'OCCASION' }, (x: { group: string }) => x.group === 'OCCASION']] as [string, object, (x: never) => boolean][]) {
      if (path === '/attributes') for (let i = 0; i < 2; i++) await make(path, { group: 'OCCASION', code: `o-${uid()}`, label: `مناسبت ${uid()}` })
      const read = async () => ((await me.get(A + path)).body as { id: string }[]).filter(pick as never).map((x) => x.id), want = (await read()).reverse()
      expect((await me.put(`${A}${path}/order`, { ...extra, ids: want })).status, path).toBe(204); expect(await read()).toEqual(want)
    }
  })
})

describe('two levels of categories', () => {
  it('refuses a third level from both sides, and itself as parent', async () => {
    const top = await category(), child = await category({ parentId: top.id }), other = await category()
    expect((await me.post(`${A}/categories`, { slug: `c-${uid()}`, name: 'x', parentId: child.id })).body.code).toBe('CATEGORY_LEVELS')
    expect((await me.put(`${A}/categories/${top.id}`, catUpdate(top, { parentId: other.id }))).body.code).toBe('CATEGORY_LEVELS')
    for (const itself of [other.id, other.id.toUpperCase()]) expect((await me.put(`${A}/categories/${other.id}`, catUpdate(other, { parentId: itself }))).body.code).toBe('CATEGORY_LEVELS')
    expect((await me.put(`${A}/categories/${child.id}`, catUpdate(child, { parentId: other.id }))).body).toMatchObject({ parentId: other.id, version: 2, sortOrder: 0 })
    expect((await me.put(`${A}/categories/${child.id}`, catUpdate(child, { parentId: null, version: 2 }))).body.parentId).toBeNull()
  })
  it('two moves at the same moment that would make a circle: one is refused', async () => {
    for (let i = 0; i < 10; i++) {
      const [a, b] = [await category(), await category()]
      const r = await Promise.all([me.put(`${A}/categories/${a.id}`, catUpdate(a, { parentId: b.id })), me.put(`${A}/categories/${b.id}`, catUpdate(b, { parentId: a.id }))])
      expect(r.map((x) => x.status).sort()).toEqual([200, 409])
    }
  })
  it('the trigger alone keeps the rule, also for two connections at once', async () => {
    const [a, b] = [await category(), await category()]
    await asApp((one) => asApp(async (two) => {
      await one.query('BEGIN'); await one.query('UPDATE categories SET parent_id=$1 WHERE id=$2', [b.id, a.id])
      const late = two.query('UPDATE categories SET parent_id=$1 WHERE id=$2', [a.id, b.id]).then(() => 'saved', (e: { constraint: string }) => e.constraint)
      await new Promise((r) => setTimeout(r, 200)); await one.query('COMMIT')
      expect(await late).toBe('category_two_levels')
    }))
  })
})

describe('rules of the database, whatever the code does', () => {
  it('the application cannot delete, empty or re-address anything', () => asApp(async (c) => {
    for (const t of ['brands', 'colors', 'size_guides', 'size_systems', 'sizes', 'filter_values', 'categories']) { await expect(c.query(`DELETE FROM ${t}`), t).rejects.toThrow(/permission denied/); await expect(c.query(`TRUNCATE ${t}`), t).rejects.toThrow(/permission denied/) }
    for (const [t, col] of [['brands', 'slug'], ['colors', 'code'], ['size_systems', 'kind'], ['size_systems', 'brand_id'], ['sizes', 'code'], ['sizes', 'system_id'], ['filter_values', 'code'], ['filter_values', 'group_code'], ['categories', 'slug']]) await expect(c.query(`UPDATE ${t} SET ${col}=${col}`), `${t}.${col}`).rejects.toThrow(/permission denied/)
  }))
  it('names, codes and ranges', () => asMigrator(async (c) => {
    for (const name of ['', ' x', 'x ', 'a  b', 'كيان', 'پـتو', 'a\tb', 'x'.repeat(81)]) await expect(c.query('INSERT INTO brands(slug,name) VALUES ($1,$2)', [`b-${uid()}`, name]), JSON.stringify(name)).rejects.toThrow(/check constraint/)
    for (const slug of ['', 'A', 'a--b', '-a', 'a b', 'a/b', 'لباس']) await expect(c.query('INSERT INTO brands(slug,name) VALUES ($1,$2)', [slug, uid()]), slug).rejects.toThrow(/check constraint/)
    const s = await system()
    for (const r of ['3,NULL', 'NULL,3', '3,3', '-1,3', '0,217']) await expect(c.query(`INSERT INTO sizes(system_id,code,label,sort_order,min_age_months,max_age_months) VALUES ($1,'X','x',0,${r})`, [s.id]), r).rejects.toThrow(/size_age_range/)
    const u = uid(), top = (slug: string) => c.query('INSERT INTO categories(slug,name,sort_order) VALUES ($1,$2,0)', [slug, `هم‌نام ${u}`])
    try { await top(`t1-${u}`); await expect(top(`t2-${u}`)).rejects.toThrow(/categories_parent_id_name_key/) } finally { await c.query('DELETE FROM categories WHERE slug=$1', [`t1-${u}`]) }
  }))
})

describe('the goods of the sample catalogue (A-02)', () => {
  const root = mkdtempSync(join(import.meta.dirname, '../../node_modules/.media-test-')); afterAll(() => rmSync(root, { recursive: true, force: true }))
  const goods = () => { const db = w.app.get(PrismaService), audit = w.app.get(AuditService); return { db, audit, media: new MediaService(db, audit, w.app.get(JobQueue), new FolderStorage(root), w.app.get<Env>(ENV)) } }
  const photo = () => sharp({ create: { width: 400, height: 500, channels: 3, background: '#c8946a' } }).jpeg().toBuffer()
  it('come in as drafts, once, with their addresses and exactly ten times the toman', async () => {
    const run = promisify(execFile), repo = join(import.meta.dirname, '../../../..'), raw = JSON.parse((await run(process.execPath, [join(repo, 'scripts/storefront-products.mjs')])).stdout) as ImportProduct[]
    expect([raw.length, raw.reduce((n, p) => n + p.colors.length * p.sizes.length, 0)]).toEqual([35, 115])
    const { db } = goods(), mark = `-${uid()}`
    // Addresses of this run only: the test database is used again.
    const list = importFile.parse(raw.map((p) => ({ ...p, slug: p.slug + mark }))), small = await photo(), broken = list[3]!.pictures[0]!
    const picture = async (name: string) => { if (name === broken) return Buffer.from('not a picture'); return small }
    const d = goods(), first = await importProducts(d, list, picture)
    expect(first).toMatchObject({ created: 35, variants: 115, existed: [], pictures: raw.flatMap((p) => p.pictures).length - 1 }); expect(first.notes).toEqual([`${list[3]!.slug}: picture ${broken} was left out (NOT_AN_IMAGE)`])
    const rows = await db.product.findMany({ where: { slug: { endsWith: mark } }, include: { variants: true, media: true }, orderBy: { number: 'desc' } })
    expect(rows.map((p) => p.slug)).toEqual(list.map((p) => p.slug)) // the newest first, as today
    for (const [i, p] of rows.entries()) {
      expect([p.status, p.sizeChecked, p.name, p.variants.length]).toEqual(['DRAFT', false, list[i]!.name, list[i]!.colors.length * list[i]!.sizes.length])
      for (const v of p.variants) expect([v.priceIrr, v.compareAtIrr, v.costIrr]).toEqual([BigInt(list[i]!.priceToman) * 10n, list[i]!.compareAtToman === null ? null : BigInt(list[i]!.compareAtToman!) * 10n, null])
    }
    expect((await db.$queryRaw<{ reason: string }[]>`SELECT DISTINCT h.reason FROM price_history h JOIN product_variants v ON v.id = h.variant_id WHERE v.product_id = ${rows[0]!.id}::uuid`)).toEqual([{ reason: 'IMPORT' }])
    expect((await me.get(`${A}/products/${rows[0]!.id}`)).body.missing).toContain('sizeChecked')

    // Someone has worked on one of them since. The second run brings nothing new and changes nothing.
    await db.product.update({ where: { id: rows[1]!.id }, data: { name: 'نام دیگر' } })
    expect(await importProducts(d, list, picture)).toMatchObject({ created: 0, variants: 0, pictures: 0, existed: expect.objectContaining({ length: 35 }) })
    expect(await db.product.count({ where: { slug: { endsWith: mark } } })).toBe(35); expect((await db.product.findUniqueOrThrow({ where: { id: rows[1]!.id } })).name).toBe('نام دیگر')
  }, 60_000)
  it('are refused whole when something is unknown, and never name a path', async () => {
    const good = { slug: `i-${uid()}`, name: 'کالا', subtitle: null, description: null, gender: null, categories: ['no-such-category'], attributes: [], priceToman: 1000, compareAtToman: null, colors: ['#FAF5EC'], sizes: ['تک‌سایز'], pictures: [] }
    const { db } = goods()
    await expect(importProducts(goods(), importFile.parse([good]), () => photo())).rejects.toThrow(`${good.slug}: category no-such-category is not in the shop`)
    expect(await db.product.count({ where: { slug: good.slug } })).toBe(0)
    // a wrong folder of pictures, a hidden category, two colours that both fit
    const cat = await category(), right = { ...good, categories: [cat.slug], colors: ['#FAF5EC'], sizes: [] as string[] }, sys = await system(), label = `یکتا ${uid()}`; await make(`/size-systems/${sys.id}/sizes`, { code: 'U', label }); right.sizes = [label]
    const go = (o: object, picture = () => photo()) => importProducts(goods(), importFile.parse([{ ...right, ...o }]), picture)
    await expect(go({ pictures: ['a.jpg'] }, async () => { throw Object.assign(new Error('no file'), { code: 'ENOENT' }) })).rejects.toThrow('there is no picture a.jpg')
    const hex = `#${up()}`; for (let i = 0; i < 2; i++) await make('/colors', { code: up(), name: `رنگ ${uid()}`, hex, family: 'سبز' }); await expect(go({ colors: [hex] })).rejects.toThrow('fits several entries')
    const twin = await system(); await make(`/size-systems/${twin.id}/sizes`, { code: 'U', label }); await expect(go({})).rejects.toThrow('several size systems')
    expect((await me.put(`${A}/categories/${cat.id}`, catUpdate(cat, { isVisible: false }))).status).toBe(200); await expect(go({})).rejects.toThrow('or hidden')
    expect(await db.product.count({ where: { slug: good.slug } })).toBe(0)
    for (const bad of [[good, good], [{ ...good, pictures: ['../secret.jpg'] }], [{ ...good, compareAtToman: 1000 }], [{ ...good, rating: 5 }], [{ ...good, priceToman: 10.5 }]]) expect(importFile.safeParse(bad).success).toBe(false)
  })
})
