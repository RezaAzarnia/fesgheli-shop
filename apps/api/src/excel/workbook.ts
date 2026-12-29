import { Worker } from 'node:worker_threads'
import writeXlsxFile from 'write-excel-file/universal'

export type Cell = string | number | boolean | Date | null
/** formulas: the columns whose formula has no stored result. */
export interface SheetRow { row: number; cells: Cell[]; formulas: number[] }
export class WorkbookError extends Error { constructor(readonly fault: string) { super(fault) } }
export const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
export const MAX_FILE = 2_000_000, MAX_ROWS = 2_000
const LIMITS = { unpacked: 30_000_000, rows: MAX_ROWS, columns: 30, text: 2_000_000 }, MAX_MS = 8_000, MAX_MB = 256
const THREAD = new URL(`./read-thread${import.meta.url.endsWith('.ts') ? '.ts' : '.js'}`, import.meta.url)

/** The first sheet of a file from outside. Whatever it does to the reader, the program goes on: the thread has its own memory and its own end. */
export async function readWorkbook(file: Buffer, maxMs = MAX_MS): Promise<SheetRow[]> {
  const thread = new Worker(THREAD, { workerData: { data: new Uint8Array(file), limits: LIMITS }, resourceLimits: { maxOldGenerationSizeMb: MAX_MB, maxYoungGenerationSizeMb: 32 }, env: {}, execArgv: [], stdout: true, stderr: true })
  let clock: NodeJS.Timeout | undefined
  try {
    const answer = await new Promise<{ rows?: SheetRow[]; fault?: string }>((done) => {
      clock = setTimeout(() => done({ fault: 'TOO_SLOW' }), maxMs)
      thread.once('message', done).once('error', (e: Error & { code?: string }) => done({ fault: e.code === 'ERR_WORKER_OUT_OF_MEMORY' ? 'TOO_LARGE' : 'NOT_EXCEL' })).once('exit', () => done({ fault: 'NOT_EXCEL' }))
    })
    if (!answer.rows) throw new WorkbookError(answer.fault ?? 'NOT_EXCEL')
    return answer.rows
  } finally { clearTimeout(clock); await thread.terminate() }
}

/** Text is written as text: Excel does not calculate it, whatever it begins with. */
export async function writeWorkbook(sheet: string, columns: { name: string; width: number }[], rows: (string | number | null)[][]): Promise<Buffer> {
  const cell = (v: string | number | null) => (v === null ? null : typeof v === 'number' ? { value: v, type: Number } : { value: v, type: String })
  const file = writeXlsxFile([columns.map((c) => ({ value: c.name, type: String, fontWeight: 'bold' as const })), ...rows.map((r) => r.map(cell))], { sheet, rightToLeft: true, stickyRowsCount: 1, columns: columns.map((c) => ({ width: c.width })) })
  return Buffer.from(await (await file.toBlob()).arrayBuffer())
}
