import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Part, type Result, sendRun, startRun } from '../src/lib/count-run.ts'

const lines = ['a', 'b', 'c', 'd', 'e'].map((variantId) => ({ variantId, counted: 1, expectedOnHand: 2 }))
test('a count in parts: after a lost answer the same part goes again with its key, and what an earlier part refused is still named', async () => {
  const sent: Part[] = [], gone: string[] = [], says: Record<string, Result> = { a: 'RESERVED', b: 'MOVED' }, run = startRun('شمارش', lines, 2); let lose = true
  const send = async (p: Part) => { sent.push(structuredClone(p)); if (p.body.items[0]!.variantId === 'c' && lose) { lose = false; throw new Error('lost') } return p.body.items.map((i) => ({ variantId: i.variantId, result: says[i.variantId] ?? 'COUNTED' as const })) }
  await assert.rejects(sendRun(run, send, (ids) => gone.push(...ids)), /lost/)
  assert.deepEqual([run.good, run.bad, gone], [0, { a: 'RESERVED', b: 'MOVED' }, ['b']])
  await sendRun(run, send, (ids) => gone.push(...ids))
  assert.deepEqual(sent.map((p) => p.body.items.map((i) => i.variantId).join('')), ['ab', 'cd', 'cd', 'e']); assert.deepEqual(sent[1], sent[2]); assert.equal(new Set(sent.map((p) => p.key)).size, 3)
  assert.deepEqual([run.good, run.bad, gone], [3, { a: 'RESERVED', b: 'MOVED' }, ['b', 'c', 'd', 'e']])
})
