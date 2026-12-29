import { parentPort, workerData } from 'node:worker_threads'
import { unzipSync } from 'fflate'
import { readSheet } from 'read-excel-file/universal-single-thread'

// Runs in a thread of its own. It imports nothing of this program: the tests start it as TypeScript, the server as JavaScript.
const { data, limits } = workerData as { data: Uint8Array<ArrayBuffer>; limits: { unpacked: number; rows: number; columns: number; text: number } }
type Cell = string | number | boolean | Date | null
class Refused extends Error {}

/** The library gives an error such as #DIV/0! and a formula that was never calculated as an empty cell. Empty means "leave as it is", so they are looked for here: row to columns. */
function withoutResult(): Map<number, number[]> {
  const open = (name: string) => { const f = unzipSync(data, { filter: (x) => x.name === name })[name]; return f ? new TextDecoder().decode(f) : '' }
  /** The value of an attribute, in either kind of quotes. */
  const of = (tag: string, name: string) => new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(tag)?.slice(1).find((v) => v !== undefined)
  const id = of(/<(?:\w+:)?sheet\s[^>]*>/.exec(open('xl/workbook.xml'))?.[0] ?? '', '\\w+:id'), link = [...open('xl/_rels/workbook.xml.rels').matchAll(/<(?:\w+:)?Relationship\s[^>]*>/g)].find(([x]) => id && of(x, 'Id') === id)?.[0]
  const target = of(link ?? '', 'Target'), found = new Map<number, number[]>()
  if (!target) throw new Refused('NOT_EXCEL')
  for (const [, about, inside] of open(target.startsWith('/') ? target.slice(1) : `xl/${target}`).matchAll(/<(?:\w+:)?c(\s[^>]*[^>/]|)>(.*?)<\/(?:\w+:)?c>/gs)) {
    const type = of(about!, 't'), value = /<(?:\w+:)?v(?:\s[^>]*)?>([^<]?)/.exec(inside!)
    // t="str" with an empty value is a formula whose result is "": really empty.
    if (type !== 'e' && !(/<(?:\w+:)?f[\s>/]/.test(inside!) && (type === 'str' ? !value : !value?.[1]))) continue
    const place = /^([A-Z]{1,3})(\d{1,7})$/.exec(of(about!, 'r') ?? '')
    if (!place) throw new Refused('NOT_EXCEL') // it cannot be said where, and must not be passed over
    const row = Number(place[2]), column = [...place[1]!].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1
    found.set(row, [...(found.get(row) ?? []), column])
  }
  return found
}

async function read(): Promise<{ row: number; cells: Cell[]; formulas: number[] }[]> {
  // Only the directory of the archive is read here. A size that lies there does not help: nobody unpacks more than it says.
  let size = 0, entries = 0
  try { unzipSync(data, { filter: (f) => { size += Math.max(f.size, f.originalSize); entries++; return false } }) } catch { throw new Refused('NOT_EXCEL') }
  if (size > limits.unpacked || entries > 200) throw new Refused('TOO_LARGE')
  const sheet = (await readSheet(data.buffer, 1, { detailed: true }).catch(() => { throw new Refused('NOT_EXCEL') })) as unknown as ({ value: Cell; formula?: string } | null)[][]
  const broken = withoutResult(), rows = sheet.map((r, i) => ({ row: i + 1, cells: r.map((c) => c?.value ?? null), formulas: broken.get(i + 1) ?? [] })).filter((r) => r.formulas.length || r.cells.some((c) => c !== null && c !== ''))
  for (const [row, formulas] of broken) if (row > sheet.length) rows.push({ row, cells: [], formulas }) // the library leaves out empty rows at the end
  if (!rows.length) throw new Refused('EMPTY')
  if (rows.length > limits.rows + 1) throw new Refused('TOO_MANY_ROWS')
  if (rows.some((r) => r.cells.findLastIndex((c) => c !== null) >= limits.columns)) throw new Refused('TOO_MANY_COLUMNS')
  let text = 0
  for (const r of rows) for (const c of r.cells) if (typeof c === 'string' && (text += c.length) > limits.text) throw new Refused('TOO_LARGE')
  return rows
}
read().then((rows) => parentPort!.postMessage({ rows }), (e: unknown) => parentPort!.postMessage({ fault: e instanceof Refused ? e.message : 'NOT_EXCEL' }))
