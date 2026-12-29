import { zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { MAX_ROWS, readWorkbook, writeWorkbook } from '../../src/excel/workbook.js'

const columns = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `ستون ${i}`, width: 10 }))
const fault = async (file: Buffer, ms?: number) => readWorkbook(file, ms).then(() => 'none', (e: { fault?: string }) => e.fault)
const bytes = (s: string) => new TextEncoder().encode(s)
/** A small workbook made by hand, with the cells exactly as given. */
export const workbook = (cells: string, extra: Record<string, Uint8Array> = {}) => Buffer.from(zipSync({
  '[Content_Types].xml': bytes('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
  '_rels/.rels': bytes('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
  'xl/workbook.xml': bytes('<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="a" sheetId="1" r:id="rId1"/></sheets></workbook>'),
  'xl/_rels/workbook.xml.rels': bytes('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
  'xl/worksheets/sheet1.xml': bytes(`<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${cells}</sheetData></worksheet>`), ...extra,
}))

describe('an Excel file', () => {
  it('written and read again: text stays text, numbers stay numbers, empty stays empty', async () => {
    const rows = await readWorkbook(await writeWorkbook('کالاها', columns(3), [['A-1', 5, null], ['=1+1', null, '۱۲٬۰۰۰'], [null, null, null], ['0012', 0, 'x']]))
    expect(rows.map((r) => [r.row, r.cells.slice(0, 3)])).toEqual([[1, ['ستون 0', 'ستون 1', 'ستون 2']], [2, ['A-1', 5, null]], [3, ['=1+1', null, '۱۲٬۰۰۰']], [5, ['0012', 0, 'x']]]); expect(rows.flatMap((r) => r.formulas)).toEqual([])
  })
  it('a formula gives its stored result; without one it is reported, never calculated', async () => {
    const rows = await readWorkbook(workbook('<row r="1"><c r="A1"><f>1+1</f><v>2</v></c><c r="B1"><f>WEBSERVICE("http://127.0.0.1/")</f></c><c r="C1" t="e"><f>1/0</f><v>#DIV/0!</v></c><c r="D1" t="str"><f>""</f><v></v></c><c r="E1"><v>7</v></c></row><row r="2"><c r="AA2"><f>1</f><v></v></c></row>'))
    expect(rows).toEqual([{ row: 1, cells: [2, null, null, null, 7], formulas: [1, 2] }, { row: 2, cells: expect.anything(), formulas: [26] }])
  })
  it('finds them also in the spelling of other programs, and refuses a cell that does not say where it is', async () => {
    expect(await readWorkbook(workbook(`<row r='1'><c r='A1'><v>1</v></c><c r='B1'><f>X()</f></c><c r='C1' t='str'><f>Y()</f></c></row>`))).toMatchObject([{ row: 1, formulas: [1, 2] }])
    expect(await fault(workbook('<row r="1"><c><v>1</v></c><c><f>X()</f></c></row>'))).toBe('NOT_EXCEL')
  })
  it('what is no workbook, is too large, or never ends is refused, and the next file is read as usual', async () => {
    expect(await fault(Buffer.from('nothing'))).toBe('NOT_EXCEL'); expect(await fault(Buffer.alloc(0))).toBe('NOT_EXCEL'); expect(await fault(Buffer.from(zipSync({ 'a.txt': bytes('x') })))).toBe('NOT_EXCEL')
    expect(await fault(workbook('', { 'xl/media/x.xml': new Uint8Array(40_000_000) }))).toBe('TOO_LARGE') // some 40 kB as a file
    const lying = workbook('', { 'xl/worksheets/sheet1.xml': new Uint8Array(40_000_000).fill(32) }) // its directory now says that everything is small
    for (let i = lying.indexOf('PK\x01\x02', 0, 'latin1'); i >= 0; i = lying.indexOf('PK\x01\x02', i + 4, 'latin1')) lying.writeUInt32LE(Math.min(lying.readUInt32LE(i + 24), 1000), i + 24)
    expect(await fault(lying)).not.toBe('none')
    expect(await fault(workbook(''))).toBe('EMPTY'); expect(await fault(workbook('<row r="1048576"><c r="A1048576"><v>1</v></c></row><row r="1"><c r="XFD1"><v>1</v></c></row>'))).not.toBe('none')
    expect(await fault(await writeWorkbook('a', columns(31), []))).toBe('TOO_MANY_COLUMNS')
    expect(await fault(await writeWorkbook('a', columns(2), Array.from({ length: MAX_ROWS + 1 }, (_, i) => [i, 1])))).toBe('TOO_MANY_ROWS')
    expect(await fault(await writeWorkbook('a', columns(2), [['x', 1]]), 1)).toBe('TOO_SLOW')
    expect(await readWorkbook(await writeWorkbook('a', columns(2), Array.from({ length: MAX_ROWS }, (_, i) => [i, 1])))).toHaveLength(MAX_ROWS + 1)
  })
})
