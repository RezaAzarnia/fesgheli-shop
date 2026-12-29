import { EventEmitter } from 'node:events'
import { expect, it } from 'vitest'
import { oneLinePerAddress } from '../../src/rate-limit/rate-limit.guard.js'

class Answer extends EventEmitter { closed = false; end() { this.closed = true; this.emit('close') } }

it('one address gets two answers at a time in the order it asked; another address does not wait for it, and who left holds no place', () => {
  const line = oneLinePerAddress(2), begun: string[] = [], ask = (from: string, name: string) => { const a = new Answer(); line(from, a as never, () => begun.push(name)); return a }
  const [a1, a2, a3, a4, a5] = ['a1', 'a2', 'a3', 'a4', 'a5'].map((n) => ask('a', n)) as [Answer, Answer, Answer, Answer, Answer]
  ask('b', 'b1'); expect(begun).toEqual(['a1', 'a2', 'b1'])
  a3.end(); expect(begun).toHaveLength(3) // left while waiting: it frees nothing that it did not hold
  a1.end(); expect(begun).toEqual(['a1', 'a2', 'b1', 'a4'])
  a2.end(); a4.end(); expect(begun.at(-1)).toBe('a5'); a5.end()
  const more = [ask('a', 'c1'), ask('a', 'c2'), ask('a', 'c3')]; expect(begun.slice(-2)).toEqual(['c1', 'c2']); more[0]!.end(); expect(begun.at(-1)).toBe('c3')
})
