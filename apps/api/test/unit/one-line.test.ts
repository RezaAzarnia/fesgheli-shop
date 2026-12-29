import { expect, it } from 'vitest'
import { Lines } from '../../src/rate-limit/one-line.js'

const soon = () => new Promise((r) => setImmediate(r))

it('one address gets two turns at a time in the order it asked; another does not wait for it; a line that is too long takes nobody', async () => {
  const lines = new Lines(2, 3), begun: string[] = [], end: Record<string, () => void> = {}
  const ask = (from: string, name: string) => void lines.enter(from).then((leave) => { begun.push(leave ? name : `${name} refused`); if (leave) end[name] = leave })
  for (const n of ['a1', 'a2', 'a3', 'a4', 'a5', 'a6']) ask('a', n); ask('b', 'b1'); await soon()
  expect(begun.sort()).toEqual(['a1', 'a2', 'a6 refused', 'b1'])
  end.a1!(); await soon(); expect(begun.at(-1)).toBe('a3'); end.a2!(); end.a3!(); await soon(); expect(begun.slice(-2)).toEqual(['a4', 'a5'])
  end.a4!(); end.a5!(); end.b1!(); expect((lines as unknown as { lines: Map<string, unknown> }).lines.size, 'nothing is kept about who is gone').toBe(0)
})
it('a very long line empties without filling the stack', async () => {
  const lines = new Lines(1, 50_000), all = Array.from({ length: 20_000 }, () => lines.enter('a').then((leave) => leave!()))
  await Promise.all(all); expect((lines as unknown as { lines: Map<string, unknown> }).lines.size).toBe(0)
})
