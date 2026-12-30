export type Result = 'COUNTED' | 'MOVED' | 'RESERVED' | 'UNKNOWN'
export interface Line { variantId: string; counted: number; expectedOnHand: number }
export interface Part { key: string; body: { note: string; items: Line[] } }
/** One count on its way to the server, in parts of at most 500 lines. It outlives a press that fails: the next one goes on where this one stopped. */
export interface Run { parts: Part[]; good: number }

export const startRun = (note: string, lines: Line[], most = 500): Run => {
  const parts: Part[] = []
  for (let i = 0; i < lines.length; i += most) parts.push({ key: crypto.randomUUID(), body: { note, items: lines.slice(i, i + most) } })
  return { parts, good: 0 }
}
/**
 * Sends what is left. A part keeps its content and its key until it is answered, so an answer that got lost is asked for again and nothing is
 * counted twice. "answered" hears of every part at once: what was done and what was refused must be kept even if the next part fails.
 */
export async function sendRun(run: Run, send: (p: Part) => Promise<{ variantId: string; result: Result }[]>, answered: (done: string[], refused: string[]) => void): Promise<void> {
  for (let p = run.parts[0]; p; p = run.parts[0]) {
    const items = await send(p), ids = (yes: boolean) => items.filter((x) => (x.result === 'COUNTED') === yes).map((x) => x.variantId), done = ids(true)
    run.parts.shift(); run.good += done.length
    answered(done, ids(false))
  }
}

/** What is still to be counted anew stays marked until a number stands there again, also after the page was closed. */
export const mark = (marks: readonly string[], refused: readonly string[], counted: readonly string[] = []): string[] => [...new Set([...marks, ...refused])].filter((id) => !counted.includes(id))
