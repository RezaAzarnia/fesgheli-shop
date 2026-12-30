export type Result = 'COUNTED' | 'MOVED' | 'RESERVED' | 'UNKNOWN'
export interface Line { variantId: string; counted: number; expectedOnHand: number }
export interface Part { key: string; body: { note: string; items: Line[] } }
/** One count on its way to the server, in parts of at most 500 lines. It outlives a press that fails: the next one goes on where this one stopped. */
export interface Run { parts: Part[]; good: number; bad: Record<string, Result> }

export const startRun = (note: string, lines: Line[], most = 500): Run => {
  const parts: Part[] = []
  for (let i = 0; i < lines.length; i += most) parts.push({ key: crypto.randomUUID(), body: { note, items: lines.slice(i, i + most) } })
  return { parts, good: 0, bad: {} }
}
/**
 * Sends what is left. A part keeps its content and its key until it is answered, so an answer that got lost is asked for again and nothing is
 * counted twice; what was refused in an earlier part is still named at the end.
 */
export async function sendRun(run: Run, send: (p: Part) => Promise<{ variantId: string; result: Result }[]>, booked: (ids: string[]) => void): Promise<void> {
  for (let p = run.parts[0]; p; p = run.parts[0]) {
    const items = await send(p)
    run.parts.shift()
    for (const x of items) if (x.result === 'COUNTED') run.good++; else run.bad[x.variantId] = x.result
    booked(items.filter((x) => x.result !== 'RESERVED').map((x) => x.variantId))
  }
}
