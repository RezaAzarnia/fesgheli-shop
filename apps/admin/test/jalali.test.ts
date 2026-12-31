import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gregorian, jalali, monthOf, readDay, shortDay } from '../src/lib/jalali.ts'

test('a day of the Persian calendar and back, for every day of eight years', () => {
  for (let t = Date.UTC(2020, 0, 1); t < Date.UTC(2028, 0, 1); t += 86_400_000) { const iso = new Date(t).toISOString().slice(0, 10); assert.equal(gregorian(jalali(iso)), iso) }
  assert.equal(shortDay('2026-12-30'), '۱۴۰۵/۱۰/۹')
})
test('what is typed is a day or nothing', () => {
  for (const t of ['۱۴۰۵/۱۰/۹', '1405-10-09', ' ۱۴۰۵/۱۰/۰۹ ']) assert.equal(readDay(t), '2026-12-30')
  for (const t of ['', 'دیروز', '۱۴۰۵/۱۳/۱', '۱۴۰۵/۷/۳۱', '۱۴۰۴/۱۲/۳۰', '2026/12/30', '۹/۱۰/۱۴۰۵']) assert.equal(readDay(t), null)
  assert.equal(readDay('۱۴۰۳/۱۲/۳۰'), '2025-03-20') // a leap year
})
test('a month from its first to its last day', () => { assert.deepEqual(monthOf(1405, 10), { from: '2026-12-22', to: '2027-01-20' }); assert.deepEqual(monthOf(1403, 12), { from: '2025-02-19', to: '2025-03-20' }) })
