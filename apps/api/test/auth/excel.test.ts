import { randomBytes, randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { StaffActor } from '../../src/access/access.js'
import { ALL_PERMISSIONS } from '../../src/access/permissions.js'
import { ExcelService } from '../../src/excel/excel.service.js'
import { NAMES } from '../../src/excel/plan.js'
import { MAX_FILE, readWorkbook, type SheetRow, writeWorkbook, XLSX } from '../../src/excel/workbook.js'
import { moveStock } from '../../src/inventory/ledger.js'
import { lockVariants } from '../../src/products/variants.service.js'
import { asApp } from '../helpers/app.js'
import { age, type Client, newIp, type Person, World } from '../helpers/auth.js'

const A = '/admin', X = `${A}/excel/products`, uid = () => randomBytes(4).toString('hex'), COST = '7770010'
let w: World, owner: Person, boss: Client, catalog: Client, store: Client, colors: string[], sizes: string[], system: string, category: { id: string }
type V = { id: string; sku: string; version: number }
type Report = { mark: string; applied: boolean; repeated: boolean; rows: number; changed: number; faulty: number; ignoredColumns: string[]; lines: { row: number; sku: string; changes: { field: string; before: string | null; after: string | null; jump: boolean }[]; faults: { column: string; code: string }[] }[] }
type Cells = Partial<Record<keyof typeof NAMES, string | number>>
const ok = (r: { status: number; text: string; body: unknown }, status = 200) => { expect(r.status, r.text).toBe(status); return r.body as never }
const make = async (path: string, body: object): Promise<{ id: string; slug: string; name: string }> => ok(await boss.post(A + path, body), 201)
/** One product with three variants at 100,000 tomans, five of each in stock. */
const goods = async (in_ = category): Promise<{ id: string; vs: [V, V, V] }> => {
  const p = await make('/products', { name: `کالا ${uid()}`, slug: `x-${uid()}` }); ok(await boss.put(`${A}/products/${p.id}`, { name: p.name, slug: p.slug, sizeSystemId: system, categoryIds: [in_.id], attributeIds: [], specs: [], version: 1 }))
  const vs = await make(`/products/${p.id}/variants`, { colorIds: colors, sizeIds: sizes, priceIrr: '1000000' }) as unknown as [V, V, V]; await add(vs.map((v) => [v, 5])); return { id: p.id, vs }
}
const add = async (items: [V, number][]) => ok(await store.post(`${A}/inventory/adjustments`, { reason: 'ADJUSTMENT', note: 'برای آزمون', items: items.map(([v, delta]) => ({ variantId: v.id, delta })) }, { 'Idempotency-Key': randomUUID() }))
const file = (rows: Cells[], extra: string[] = []) => { const used = (Object.keys(NAMES) as (keyof typeof NAMES)[]).filter((k) => k === 'sku' || rows.some((r) => k in r)); return writeWorkbook('a', [...used.map((k) => NAMES[k]), ...extra].map((name) => ({ name, width: 9 })), rows.map((r) => used.map((k) => r[k] ?? null))) }
const send = (path: string, data: Buffer, c = boss, type = XLSX) => c.post(`${X}/${path}`, data, { 'Content-Type': type })
const check = async (data: Buffer, c = boss): Promise<Report> => ok(await send('check', data, c))
const apply = async (data: Buffer, mark: string, c = boss): Promise<Report> => ok(await send(`apply?mark=${mark}`, data, c))
const faults = (r: Report) => r.lines.map((l) => [l.row, l.faults.map((f) => `${f.column} ${f.code}`).join(', ')])
const now = async (vs: V[]) => (await w.db.productVariant.findMany({ where: { id: { in: vs.map((v) => v.id) } }, select: { id: true, priceIrr: true, compareAtIrr: true, costIrr: true, barcode: true, stock: { select: { onHand: true } } } })).sort((a, b) => vs.findIndex((v) => v.id === a.id) - vs.findIndex((v) => v.id === b.id)).map((v) => ({ price: Number(v.priceIrr) / 10, former: v.compareAtIrr && Number(v.compareAtIrr) / 10, cost: v.costIrr && Number(v.costIrr) / 10, barcode: v.barcode, stock: v.stock!.onHand }))
const exported = async (c: Client, query = ''): Promise<{ data: Buffer; rows: SheetRow[] }> => { const r = await c.get(X + query); expect(r.status).toBe(200); expect(r.headers['content-type']).toBe(XLSX); const data = r.body as Buffer; return { data, rows: await readWorkbook(data) } }

beforeAll(async () => {
  w = await World.start(); owner = await w.staff('owner'); boss = owner.client; catalog = (await w.staff('catalog')).client; store = (await w.staff('warehouse')).client
  const s = await make('/size-systems', { name: `نظام ${uid()}`, kind: 'AGE' }); system = s.id; category = await make('/categories', { slug: `c-${uid()}`, name: `دسته ${uid()}` }); sizes = []
  for (const code of ['A', 'B', 'C']) sizes.push((await make(`/size-systems/${s.id}/sizes`, { code, label: `سایز ${code}` })).id)
  colors = [(await make('/colors', { code: uid().slice(0, 6).toUpperCase(), name: `رنگ ${uid()}`, hex: '#aabbcc', family: 'سبز' })).id]
}, 60_000)
afterAll(() => w.app.close())
beforeEach(() => { boss.ip = newIp() }) // the limit of 20 files a minute belongs to an address

describe('Excel', () => {
  it('the check writes nothing; applying writes exactly what it showed, with history, ledger and audit; again it changes nothing', async () => {
    const { vs } = await goods(), [a, b, c] = vs, code = `62600${uid().toUpperCase()}`
    const data = await file([{ sku: a.sku, price: '۱۲۰٬۰۰۰', former: 150000, cost: 70000 }, { sku: b.sku.toLowerCase(), barcode: code, stock: '۷', stockAtExport: 5 }, { sku: c.sku, price: 100000 }], ['یادداشت من'])
    const seen = await check(data); expect(seen).toMatchObject({ applied: false, rows: 3, changed: 2, faulty: 0, ignoredColumns: ['یادداشت من'] })
    expect(seen.lines).toMatchObject([{ row: 2, sku: a.sku, changes: [{ field: 'price', before: '1000000', after: '1200000', jump: false }, { field: 'former', before: null, after: '1500000' }, { field: 'cost', before: null, after: '700000' }] }, { row: 3, sku: b.sku, changes: [{ field: 'barcode', before: null, after: code }, { field: 'stock', before: '5', after: '7' }] }])
    const same = { price: 100000, former: null, cost: null, barcode: null, stock: 5 }; expect(await now(vs)).toEqual([same, same, same])
    expect(await apply(data, seen.mark)).toMatchObject({ applied: true, repeated: false, changed: 2 })
    const after = [{ price: 120000, former: 150000, cost: 70000, barcode: null, stock: 5 }, { ...same, barcode: code, stock: 7 }, same]; expect(await now(vs)).toEqual(after)
    expect(await apply(data, seen.mark)).toMatchObject({ applied: true, repeated: true, changed: 2, lines: [] }); expect(await now(vs)).toEqual(after)
    const rows = await asApp(async (c) => [(await c.query(`SELECT reason, changed_by FROM price_history WHERE variant_id=$1 ORDER BY id DESC LIMIT 1`, [a.id])).rows[0], (await c.query('SELECT delta, reason, operation_id, staff_id FROM inventory_movements WHERE variant_id=$1 ORDER BY id DESC LIMIT 1', [b.id])).rows[0], (await c.query(`SELECT after FROM audit_logs WHERE action='product.excel' AND entity_id=$1`, [seen.mark])).rows])
    expect(rows[0]).toEqual({ reason: 'IMPORT', changed_by: owner.id }); expect(rows[1]).toEqual({ delta: 2, reason: 'COUNT', operation_id: seen.mark, staff_id: owner.id }); expect(rows[2]).toHaveLength(1)
    expect(JSON.stringify(rows[2])).not.toContain('70000'); expect((rows[2] as { after: { fields: object } }[])[0]!.after.fields).toEqual([{ sku: a.sku, fields: ['price', 'former', 'cost'] }, { sku: b.sku, fields: ['barcode', 'stock'] }])
    const free = await file([{ sku: a.sku, former: 0 }]) /* one file: a second one has another time in it, and so another mark */; expect((await apply(free, (await check(free)).mark)).applied).toBe(true); expect((await now([a]))[0]!.former).toBeNull() // 0 takes the former price away
  })
  it('applying needs a proof of identity of the last ten minutes, because one file can change the whole shop; the export and the check do not', async () => {
    const { vs: [a] } = await goods(), p = await w.staff('catalog'), data = await file([{ sku: a.sku, price: 95000 }]); await age('staff_sessions', 'mfa_verified_at', p.id, '11 minutes')
    await exported(p.client); const seen = await check(data, p.client), r = await send(`apply?mark=${seen.mark}`, data, p.client); expect([r.status, (r.body as { code: string }).code]).toEqual([403, 'REAUTH_REQUIRED']); expect((await now([a]))[0]!.price).toBe(100000)
    const single: unknown[] = ok(await p.client.put(`${A}/variants/prices`, { items: [{ id: a.id, priceIrr: '960000', compareAtIrr: null, version: a.version }] })); expect(single).toHaveLength(1); expect((await now([a]))[0]!.price).toBe(96000) // an ordinary price stays without the code
  })
  it('A-15: every broken row is named and left out, the good ones are applied', async () => {
    const { vs: [a, b, c] } = await goods(), other = await goods(), { vs: [old], id } = await goods(), taken = `T-${uid().toUpperCase()}`
    ok(await boss.put(`${A}/variants/${other.vs[0].id}`, { sku: other.vs[0].sku, barcode: taken, isActive: true, version: other.vs[0].version })); const product = await w.db.product.findUniqueOrThrow({ where: { id } }); ok(await boss.put(`${A}/products/${id}/status`, { status: 'ARCHIVED', version: product.version }))
    const bad: [Cells, string][] = [[{ sku: 'NO-SUCH' }, 'sku UNKNOWN'], [{ price: 5 }, 'sku NO_SKU'], [{ sku: old.sku, price: 5 }, 'sku ARCHIVED'], [{ sku: b.sku, price: 1 }, 'sku DUPLICATE'], [{ sku: b.sku, price: 2 }, 'sku DUPLICATE'],
      [{ sku: other.vs[0].sku, price: 'گران', former: -1, cost: 1.5, stock: 'x', stockAtExport: 5 }, 'price NOT_A_NUMBER, former NOT_A_NUMBER, cost NOT_A_NUMBER, stock NOT_A_NUMBER'],
      [{ sku: other.vs[1].sku, price: 0, former: 90000, barcode: taken, stock: 3 }, 'price RANGE, former FORMER_NOT_HIGHER, barcode BARCODE_TAKEN, stockAtExport NO_STOCK_AT_EXPORT'], [{ sku: other.vs[2].sku, barcode: 'a b', stock: 1, stockAtExport: 4 }, 'barcode BARCODE, stock MOVED']]
    const data = await file([{ sku: a.sku, price: 110000 }, ...bad.map(([x]) => x), { sku: c.sku, price: 1000000 }]), seen = await check(data)
    expect(faults(seen)).toEqual([[2, ''], ...bad.map(([, f], i) => [i + 3, f]), [bad.length + 3, '']]); expect(seen).toMatchObject({ changed: 2, faulty: bad.length }); expect(seen.lines.at(-1)!.changes[0]!.jump).toBe(true)
    expect(await apply(data, seen.mark)).toMatchObject({ applied: true, changed: 2, faulty: bad.length }); expect((await now([a, b, c, ...other.vs, old])).map((v) => [v.price, v.stock])).toEqual([[110000, 5], [100000, 5], [1000000, 5], ...Array(4).fill([100000, 5])])
  })
  it('A-16: when anything has changed since the check, nothing is written and the new report comes back', async () => {
    const { vs } = await goods(), [a, b] = vs, data = await file([{ sku: a.sku, price: 90000 }, { sku: b.sku, stock: 9, stockAtExport: 5 }]), seen = await check(data)
    await add([[b, -1]]); const again = await apply(data, seen.mark); expect(again).toMatchObject({ applied: false, changed: 1, faulty: 1 }); expect(faults(again)).toEqual([[2, ''], [3, 'stock MOVED']]); expect(again.mark).not.toBe(seen.mark)
    expect((await now([a, b])).map((v) => [v.price, v.stock])).toEqual([[100000, 5], [100000, 4]]); await add([[b, 1]]); expect((await apply(data, seen.mark)).applied).toBe(false) // there and back is not "unchanged"
    const other = await file([{ sku: a.sku, price: 80000 }]); expect((await apply(other, seen.mark)).applied).toBe(false); expect((await apply(data, seen.mark, (await w.staff('owner')).client)).applied).toBe(false) // another file, another person
    const fresh = await check(data); expect((await apply(data, fresh.mark)).applied).toBe(true); expect((await now([a, b])).map((v) => [v.price, v.stock])).toEqual([[90000, 5], [100000, 9]])
  })
  it('corrections and an Excel count at the same time: nothing is lost', async () => {
    const { vs } = await goods(), data = await file(vs.map((v) => ({ sku: v.sku, stock: 20, stockAtExport: 5 }))), { mark } = await check(data)
    const [r] = await Promise.all([apply(data, mark), ...Array.from({ length: 12 }, (_, i) => add([[vs[i % 3]!, 1], [vs[(i + 1) % 3]!, 1]]))]), sums = await asApp(async (c) => (await c.query('SELECT s.on_hand, sum(m.delta)::int AS sum FROM stock_levels s JOIN inventory_movements m USING (variant_id) WHERE variant_id = ANY($1) GROUP BY 1, variant_id', [vs.map((v) => v.id)])).rows as { on_hand: number; sum: number }[])
    for (const s of sums) expect(s.on_hand).toBe(s.sum); expect(sums.map((s) => s.on_hand)).toEqual(Array(3).fill(r.applied ? 20 + 8 : 5 + 8))
  })
  it('an exported file sent back unchanged changes nothing; what looks like a formula is text', async () => {
    const own = await make('/categories', { slug: `c-${uid()}`, name: `دسته ${uid()}` }), { vs, id } = await goods(own); await goods(); await w.db.product.update({ where: { id }, data: { name: '=HYPERLINK("http://x")' } })
    const { data, rows } = await exported(boss, `?categoryId=${own.id}`); expect(rows).toHaveLength(4); expect(rows.slice(1).map((r) => r.cells[0])).toEqual(vs.map((v) => v.sku)); expect(rows[1]!.cells[1]).toBe('=HYPERLINK("http://x")')
    expect(rows[1]!.cells.slice(4)).toEqual([100000, null, null, null, null, 5]); expect(await check(data)).toMatchObject({ rows: 3, changed: 0, faulty: 0, lines: [], ignoredColumns: [] })
    expect((await apply(data, (await check(data)).mark)).applied).toBe(false)
  })
  it('D-39 and the right of each column: no buying price goes out, none can be guessed, nothing foreign is changed', async () => {
    const own = await make('/categories', { slug: `c-${uid()}`, name: `دسته ${uid()}` }), only = `?categoryId=${own.id}`, { vs: [a] } = await goods(own); ok(await boss.put(`${A}/variants/costs`, { items: [{ id: a.id, costIrr: COST, version: a.version }] }))
    const { rows } = await exported(catalog, only); expect(rows).toHaveLength(4); expect(rows[0]!.cells).not.toContain(NAMES.cost); expect(JSON.stringify(rows)).not.toContain('777001'); expect(JSON.stringify((await exported(boss, only)).rows)).toContain('777001')
    for (const cost of [777001, 1, 'x', -5]) { const r = await send('check', await file([{ sku: a.sku, cost, stock: 9, stockAtExport: 5 }]), catalog); expect(faults(r.body)).toEqual([[2, 'cost NOT_ALLOWED, stock NOT_ALLOWED']]); expect(r.text).not.toContain('777001') }
    const mine = await file([{ sku: a.sku, price: 95000 }]), seen = await check(mine, catalog); expect((await apply(mine, seen.mark, catalog)).applied).toBe(true); expect((await now([a]))[0]).toMatchObject({ price: 95000, cost: 777001 }) // the unseen buying price stays
    for (const [m, p] of [['get', ''], ['post', '/check'], ['post', `/apply?mark=${randomUUID()}`]] as const) expect((await store.send(m, X + p, m === 'post' ? mine : undefined, m === 'post' ? { 'Content-Type': XLSX } : {})).status).toBe(403)
  })
  it('odd rials stay when their tomans were not touched; what Excel calculated is a whole number; a strange code is a fault', async () => {
    const { vs: [a, b, c] } = await goods(); ok(await boss.put(`${A}/variants/costs`, { items: [{ id: a.id, costIrr: '7770015', version: a.version }] }))
    const seen = await check(await file([{ sku: a.sku, cost: 777001 }, { sku: b.sku, price: 100000 * 1.1 }, { sku: c.sku, former: 1500000, cost: 900000 }, { sku: 'A\u0000B', price: 1 }]))
    expect(seen.lines).toMatchObject([{ row: 3, changes: [{ after: '1100000', jump: false }] }, { row: 4, changes: [{ field: 'former', jump: true }, { field: 'cost', jump: true }] }, { row: 5, faults: [{ column: 'sku' }] }])
  })
  it('who was told that it took too long does not find the prices changed afterwards', async () => {
    const { vs: [a] } = await goods(), data = await file([{ sku: a.sku, price: 130000 }]), { mark } = await check(data), me = { ...(await w.db.staffUser.findUniqueOrThrow({ where: { id: owner.id } })), role: 'owner', permissions: new Set(ALL_PERMISSIONS) } as unknown as StaffActor, info = { requestId: uid(), ip: null, userAgent: null }
    for (const after of [0, 1]) { let asked = 0; await expect(w.app.get(ExcelService).apply(me, data, mark, info, () => asked++ >= after)).rejects.toMatchObject({ status: 503 }); expect((await now([a]))[0]!.price).toBe(100000) } // before the work, and at its last moment
    expect((await apply(data, mark)).applied).toBe(true)
  })
  it('stock and Excel take their locks in one order: neither ends the other', async () => {
    const { vs: [a] } = await goods(); let release = () => {}; const held = new Promise<void>((r) => { release = r }); let reached = () => {}; const locked = new Promise<void>((r) => { reached = r })
    const first = w.db.$transaction(async (tx) => { await lockVariants(tx, [a.id]); reached(); await held; await tx.$queryRaw`SELECT 1 FROM stock_levels WHERE variant_id = ${a.id}::uuid FOR UPDATE NOWAIT` }, { timeout: 10_000 }); await locked
    const second = w.db.$transaction((tx) => moveStock(tx, { id: randomUUID(), reason: 'ADJUSTMENT', note: 'برای آزمون', staffId: owner.id }, [{ variantId: a.id, delta: 1 }]), { timeout: 10_000 }); await new Promise((r) => setTimeout(r, 300)); release()
    await first; expect(await second).toEqual([]); expect((await now([a]))[0]!.stock).toBe(6) // NOWAIT: the ledger waits for the variant and does not hold the stock meanwhile
  })
  it('refuses a wrong file as a whole, with its reason', async () => {
    const me = (await w.staff('owner')).client, code = async (data: Buffer) => { const r = await send('check', data, me);  return [r.status, r.body.errors?.[0]?.code ?? r.body.code] }
    expect(await code(Buffer.from('x'))).toEqual([422, 'NOT_EXCEL']); expect(await code(await writeWorkbook('a', [{ name: 'نام', width: 9 }], [['x']]))).toEqual([422, 'NO_SKU_COLUMN']); expect(await code(await writeWorkbook('a', [NAMES.sku, NAMES.price, NAMES.price].map((name) => ({ name, width: 9 })), [['x', 1, 1]]))).toEqual([422, 'DOUBLE_COLUMN'])
    expect(await code(await file([]))).toEqual([422, 'EMPTY']); expect(await code(randomBytes(MAX_FILE + 1))).toEqual([413, 'BODY_TOO_LARGE']); const good = await file([{ sku: 'X' }])
    expect((await send('check', good, me, 'application/json')).status).toBeGreaterThanOrEqual(400); expect((await send('check', good, me, 'text/csv')).status).toBe(415); expect((await send('apply', good, me)).status).toBe(422); expect((await send('apply?mark=1', good, me)).status).toBe(422)
    const both = await Promise.all([send('check', good, me), send('check', good, me), send('check', good, me)]); expect(both.map((r) => r.status).every((s) => s === 200 || s === 503)).toBe(true); expect(both.some((r) => r.status === 200)).toBe(true); expect((await send('check', good, me)).status).toBe(200)
  })
})
