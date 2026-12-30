import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { attemptOf, canAccept, canAsk, canCancel, NEXT, PROVINCES, STATES } from '../src/lib/orders.ts'

const server = (f: string) => readFileSync(fileURLToPath(new URL(`../../api/src/orders/${f}`, import.meta.url)), 'utf8'), words = (t: string) => [...t.matchAll(/'([^']+)'/g)].map((m) => m[1]!)
test('provinces and states are those of the server', () => {
  assert.deepEqual([...PROVINCES], words(/PROVINCES = (\[.*?\])/s.exec(server('delivery.dto.ts'))![1]!))
  assert.deepEqual(Object.keys(STATES).sort(), words(/ORDER_STATES = (\[.*?\])/s.exec(server('orders.dto.ts'))![1]!).sort())
  assert.deepEqual(Object.values(NEXT).map((n) => n[0]), words(/STAFF_STEPS = (\[.*?\])/s.exec(server('orders.dto.ts'))![1]!))
})
test('what is offered for an order', () => {
  assert.deepEqual((Object.keys(STATES) as (keyof typeof STATES)[]).filter(canCancel).sort(), ['PAID', 'PAYMENT_REVIEW', 'PENDING_PAYMENT', 'PROCESSING'])
  const p = (status: 'SUCCEEDED' | 'REDIRECTED') => [{ status }] as never
  assert.equal(canAccept({ status: 'PAYMENT_REVIEW', payments: p('REDIRECTED'), receivedIrr: '0', refundDueIrr: '0' }), false); assert.equal(canAccept({ status: 'PAYMENT_REVIEW', payments: p('SUCCEEDED'), receivedIrr: '10', refundDueIrr: '0' }), true)
  assert.equal(canAccept({ status: 'PAYMENT_REVIEW', payments: null, receivedIrr: '10', refundDueIrr: '0' }), true); assert.equal(canAccept({ status: 'PAID', payments: p('SUCCEEDED'), receivedIrr: '10', refundDueIrr: '0' }), false)
  assert.equal(canAccept({ status: 'PAYMENT_REVIEW', payments: null, receivedIrr: '10', refundDueIrr: '10' }), false) // another amount than that of the order
  const ended = (endedByUs: boolean) => ({ status: 'CANCELLED' as const, endedByUs }); assert.equal(canAsk({ payments: [ended(true)] as never }), true); assert.equal(canAsk({ payments: [ended(false)] as never }), false); assert.notEqual(attemptOf(ended(true))[1], attemptOf(ended(false))[1])
})
