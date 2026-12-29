import assert from 'node:assert/strict'
import { test } from 'node:test'
import { code, dayOf, irrToToman, slugOk, tomanToIrr, whole } from '../src/lib/format.ts'
import { propose } from '../src/lib/slug.ts'

test('a price is typed in toman and sent in rials', () => {
  for (const t of ['390000', '۳۹۰۰۰۰', '٣٩٠٠٠٠', '۳۹۰٬۰۰۰', '390,000', ' 390 000 ']) assert.equal(tomanToIrr(t), '3900000', t)
  assert.equal(tomanToIrr('0'), '0')
  assert.equal(tomanToIrr('99999999999'), '999999999990')
})
test('nothing is guessed', () => {
  for (const t of ['', ' ', '12.5', '۱۲٫۵', '-5', '12a', '1e5', '100000000000', '٫', 'سیصد', '12,5', '۱۲،۵۰', '1,2345', ',500', '390,,000', '390,000,']) assert.equal(tomanToIrr(t), null, t)
  assert.equal(whole('۰۰۷'), 7)
  assert.equal(whole('۳۹۰٬۰۰'), 39000, 'a digit taken from a price that is shown'); assert.equal(whole('۳۹۰٬۰۰۰۰'), 3900000)
})
test('and comes back the same', () => {
  assert.equal(irrToToman('3900000'), '۳۹۰٬۰۰۰')
  assert.equal(irrToToman('0'), '۰')
  assert.equal(irrToToman('1234567895'), '۱۲۳٬۴۵۶٬۷۸۹٫۵', 'a buying price may have a single rial')
  for (const n of ['10', '3900000', '999999999990']) assert.equal(tomanToIrr(irrToToman(n)), n)
})
test('codes and addresses', () => {
  assert.equal(code(' FES-۱۱۳ '), 'FES-113')
  assert.ok(slugOk('caramel-romper-2')); for (const s of ['', 'A', 'a--b', '-a', 'a-', 'رامپر', 'a b']) assert.ok(!slugOk(s), s)
})
test('a day is a day in Tehran', () => { assert.equal(dayOf('2026-03-20T20:31:00Z'), '۱ فروردین') })
test('a proposed address is always a valid one, or empty', () => {
  assert.equal(propose('رامپر دکمه‌چوبی ۲'), 'rampr-dkmh-chobi-2')
  for (const n of ['  ژاکت «بافت» — خرس!', 'Set A+B', 'x'.repeat(200), 'آ '.repeat(60)]) assert.ok(slugOk(propose(n)), n)
  assert.equal(propose('؟!'), '')
})
