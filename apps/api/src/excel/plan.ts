import { createHash } from 'node:crypto'
import type { StaffActor } from '../access/access.js'
import { cleanName } from '../common/persian.js'
import { latinDigits } from '../common/digits.js'
import type { ExcelRowDto, Fault, Field, RowChangeDto, RowFaultDto } from './excel.dto.js'
import { type Cell, type SheetRow, WorkbookError } from './workbook.js'

/** The names in the first row. The others of the export are for the eye only. */
export const NAMES = { sku: 'کد کالا', price: 'قیمت (تومان)', former: 'قیمت قبلی (تومان)', cost: 'قیمت خرید (تومان)', barcode: 'بارکد', stock: 'موجودی شمرده‌شده', stockAtExport: 'موجودی هنگام خروجی' } as const
export const FOR_THE_EYE = ['نام کالا', 'رنگ', 'سایز'] as const
type Column = keyof typeof NAMES
const MAX_TOMAN = 10_000_000_000n, MAX_STOCK = 1_000_000n

export interface FileRow { row: number; cells: Partial<Record<Column, Cell>>; broken: Column[] }
export interface Now { id: string; productId: string; sku: string; name: string; archived: boolean; price: bigint; former: bigint | null; cost: bigint | null; barcode: string | null; version: number; onHand: number; reserved: number; counted: boolean; stockAt: Date }
export interface Change { row: number; now: Now; set: { price?: bigint; former?: bigint | null; cost?: bigint; barcode?: string; stock?: { counted: number; expectedOnHand: number } } }
export interface Plan { lines: ExcelRowDto[]; changes: Change[]; mark: string }

/** Two spellings of a letter, a half space or a space too many are no other column. */
const plain = (s: string) => cleanName(s).replace(/[\s‌]+/g, ' ')
export function columnsOf(sheet: SheetRow[]): { rows: FileRow[]; ignored: string[] } {
  const [head, ...body] = sheet, place = new Map<Column, number>(), ignored: string[] = [], known = new Map((Object.entries(NAMES) as [Column, string][]).map(([k, n]) => [plain(n), k])), eye = new Set(FOR_THE_EYE.map(plain))
  for (const [i, c] of head!.cells.entries()) {
    if (c === null || c === '') continue
    const name = plain(String(c).slice(0, 200)), column = known.get(name)
    if (!column) { if (!eye.has(name)) ignored.push(name.slice(0, 60)); continue }
    if (place.has(column)) throw new WorkbookError('DOUBLE_COLUMN')
    place.set(column, i)
  }
  if (!place.has('sku')) throw new WorkbookError('NO_SKU_COLUMN')
  if (!body.length) throw new WorkbookError('EMPTY')
  const all = [...place]
  return { ignored, rows: body.map((r) => ({ row: r.row, cells: Object.fromEntries(all.map(([k, i]) => [k, r.cells[i] ?? null])), broken: all.filter(([, i]) => r.formulas.includes(i)).map(([k]) => k) })) }
}

/** Excel keeps 100000 × 1.1 as 110000.00000000001 and shows 110000: fifteen digits are what it promises. NUL is no text for the database. */
const rounded = (c: number) => Number(c.toPrecision(15))
const words = (c: Cell | undefined) => (typeof c === 'string' ? (c.includes('\0') ? '?' : latinDigits(c).trim()) : typeof c === 'number' && Number.isSafeInteger(rounded(c)) ? String(rounded(c)) : c === null || c === undefined ? '' : '?')
export const skuOf = (r: FileRow) => words(r.cells.sku).toUpperCase().slice(0, 60)
export const barcodeOf = (r: FileRow) => words(r.cells.barcode).toUpperCase()
/** A whole number of 0 or more, also with Persian digits and thousands separators. undefined: empty; null: something else. */
function whole(c: Cell | undefined): bigint | null | undefined {
  const s = words(c)
  if (!s) return undefined
  return /^(?:\d{1,12}|\d{1,3}(?:[,٬،]\d{3}){1,3})$/.test(s) ? BigInt(s.replace(/[,٬،]/g, '')) : null
}

/** Pure: the same file, person and state always give the same plan and the same mark. */
export function planOf(me: StaffActor, digest: string, rows: FileRow[], state: Map<string, Now>, holders: Map<string, string>): Plan {
  const seen = new Map<string, number>(), codes = new Map<string, number>()
  for (const r of rows) { const s = skuOf(r), b = barcodeOf(r); seen.set(s, (seen.get(s) ?? 0) + 1); if (b) codes.set(b, (codes.get(b) ?? 0) + 1) }
  const can = (p: Parameters<StaffActor['permissions']['has']>[0]) => me.permissions.has(p), costs = can('costs.read') && can('costs.write')
  const lines: ExcelRowDto[] = [], changes: Change[] = [], basis: unknown[] = []
  for (const r of rows) {
    const sku = skuOf(r), now = state.get(sku), faults: RowFaultDto[] = [], shown: RowChangeDto[] = [], set: Change['set'] = {}
    const fault = (column: Column, code: Fault) => { faults.push({ column, code }) }
    const show = (field: Field, before: bigint | number | string | null, after: bigint | number | string | null, jump = false) => { shown.push({ field, before: before === null ? null : String(before), after: after === null ? null : String(after), jump }) }
    for (const c of r.broken) fault(c, 'FORMULA_WITHOUT_RESULT')
    if (!sku) { if (!r.broken.includes('sku')) fault('sku', 'NO_SKU') } else if (seen.get(sku)! > 1) fault('sku', 'DUPLICATE'); else if (!now) fault('sku', 'UNKNOWN'); else if (now.archived) fault('sku', 'ARCHIVED')
    else {
      const money = (column: 'price' | 'former' | 'cost', least: bigint) => { const n = whole(r.cells[column]); if (n === undefined) return undefined; if (n === null) { fault(column, 'NOT_A_NUMBER'); return undefined } if (n < least || n > MAX_TOMAN) { fault(column, 'RANGE'); return undefined } return n * 10n }
      // The file knows whole tomans only: a price that has odd rials is unchanged when its tomans are.
      const kept = (n: bigint, was: bigint | null) => (was !== null && n / 10n === was / 10n ? was : n), far = (n: bigint | null) => n !== null && n >= wanted.price * 5n
      const price = money('price', 1n), former = money('former', 0n), wanted = { price: price === undefined ? now.price : kept(price, now.price), former: former === undefined ? now.former : former ? kept(former, now.former) : null }
      if (wanted.price !== now.price) { if (can('prices.write')) { set.price = wanted.price; show('price', now.price, wanted.price, wanted.price >= now.price * 5n || wanted.price * 5n <= now.price) } else fault('price', 'NOT_ALLOWED') }
      if (wanted.former !== now.former) { if (can('prices.write')) { set.former = wanted.former; show('former', now.former, wanted.former, far(wanted.former)) } else fault('former', 'NOT_ALLOWED') }
      if ((set.price !== undefined || set.former !== undefined) && wanted.former !== null && wanted.former <= wanted.price) fault('former', 'FORMER_NOT_HIGHER')
      // Without the right even a correct figure is a fault, and an incorrect one is no other fault: nobody can find the price by trying.
      if (!costs) { if (words(r.cells.cost)) fault('cost', 'NOT_ALLOWED') } else { const cost = money('cost', 0n); if (cost !== undefined && kept(cost, now.cost) !== now.cost) { set.cost = cost; show('cost', now.cost, cost, far(cost)) } }
      const barcode = barcodeOf(r)
      if (barcode && barcode !== now.barcode) {
        if (!can('catalog.write')) fault('barcode', 'NOT_ALLOWED')
        else if (!/^[0-9A-Z-]{4,32}$/.test(barcode)) fault('barcode', 'BARCODE')
        else if (codes.get(barcode)! > 1 || (holders.get(barcode) ?? now.id) !== now.id) fault('barcode', 'BARCODE_TAKEN')
        else { set.barcode = barcode; show('barcode', now.barcode, barcode) }
      }
      const counted = whole(r.cells.stock)
      if (counted !== undefined) {
        const expected = whole(r.cells.stockAtExport)
        if (!can('inventory.adjust')) fault('stock', 'NOT_ALLOWED')
        else if (counted === null) fault('stock', 'NOT_A_NUMBER')
        else if (counted > MAX_STOCK) fault('stock', 'RANGE')
        else if (expected === undefined) fault('stockAtExport', 'NO_STOCK_AT_EXPORT')
        else if (expected === null) fault('stockAtExport', 'NOT_A_NUMBER')
        else if (expected !== BigInt(now.onHand)) fault('stock', 'MOVED')
        else if (counted < now.reserved) fault('stock', 'RESERVED')
        else if (counted !== expected || !now.counted) { set.stock = { counted: Number(counted), expectedOnHand: now.onHand }; show('stock', now.onHand, counted) }
      }
    }
    if (faults.length || shown.length) lines.push({ row: r.row, sku, productName: now?.name ?? null, changes: faults.length ? [] : shown, faults })
    if (!faults.length && shown.length) changes.push({ row: r.row, now: now!, set })
    basis.push([r.row, sku, now && [now.id, now.version, now.onHand, now.reserved, now.stockAt.getTime()], shown.map((c) => [c.field, c.after]), faults])
  }
  return { lines, changes, mark: asUuid(createHash('sha256').update(JSON.stringify([me.id, digest, basis])).digest('hex')) }
}
const asUuid = (h: string) => `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`
