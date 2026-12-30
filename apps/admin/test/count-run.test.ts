import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mark, type Part, type Result, sendRun, startRun } from '../src/lib/count-run.ts'

const lines = ['a', 'b', 'c', 'd', 'e'].map((variantId) => ({ variantId, counted: 1, expectedOnHand: 2 }))
test('a count in parts: after a lost answer the same part goes again with its key, and what an earlier part refused is known at once', async () => {
  const sent: Part[] = [], says: Record<string, Result> = { a: 'RESERVED', b: 'MOVED', d: 'UNKNOWN' }, run = startRun('شمارش', lines, 2); let lose = true, done: string[] = [], marks: string[] = []
  const send = async (p: Part) => { sent.push(structuredClone(p)); if (p.body.items[0]!.variantId === 'c' && lose) { lose = false; throw new Error('lost') } return p.body.items.map((i) => ({ variantId: i.variantId, result: says[i.variantId] ?? 'COUNTED' as const })) }
  const hear = (good: string[], bad: string[]) => { done = [...done, ...good]; marks = mark(marks, bad, good) }
  await assert.rejects(sendRun(run, send, hear), /lost/); assert.deepEqual([run.good, done, marks], [0, [], ['a', 'b']])
  await sendRun(run, send, hear); assert.deepEqual([run.good, done, marks], [2, ['c', 'e'], ['a', 'b', 'd']])
  assert.deepEqual(sent.map((p) => p.body.items.map((i) => i.variantId).join('')), ['ab', 'cd', 'cd', 'e']); assert.deepEqual(sent[1], sent[2]); assert.equal(new Set(sent.map((p) => p.key)).size, 3)
})
test('a mark goes only when that line is counted anew', () => { assert.deepEqual(mark(['a', 'b'], ['b', 'c']), ['a', 'b', 'c']); assert.deepEqual(mark(['a', 'b'], [], ['a']), ['b']) })
