import { expect, it } from 'vitest'
import { cleanName } from '../../src/common/persian.js'
import { fold, patternsOf, searchable, wordsOf } from '../../src/search/fold.js'
import { CATEGORIES, COLORS, SIZE_SYSTEMS, ATTRIBUTES } from '../../src/catalog/starter-data.js'

it.each([
  ['كاپشن مردي', 'کاپشن مردی'], ['مصطفى', 'مصطفی'], ['پـــتو', 'پتو'], ['  ست \t لباس\n', 'ست لباس'], ['تی\u200cشرت', 'تی\u200cشرت'],
  ['تی\u200c\u200cشرت', 'تی\u200cشرت'], ['تی\u200c شرت\u200c', 'تی شرت'], ['\u200fلگ\u202c\ufeff', 'لگ'], ['مسئول', 'مسئول'], ['\u0000\u200b ', ''], ['۸۰×۱۰۰', '۸۰×۱۰۰'],
  ['a \u200c b', 'a b'], ['a\u200c \u200c b', 'a b'], ['ا\u200b\u0653ب', 'آب'], ['پ\u061c\u200dتو\ufe0f', 'پتو'], ['a\ud800b', 'ab'], ['پ\u034fت', 'پت'], ['\u3164', ''], ['a\u180e\u2800b', 'ab'], ['\u{e0001}a', 'a'], ['a\u200c!', 'a!'], ['۳۰\u200cماهه', '۳۰\u200cماهه'],
  ['٣٠', '۳۰'], ['خانۀ', 'خانه\u0654'], ['\ufed9ﻻ', 'کلا'], ['👶 کودک', '👶 کودک'],
])('%j becomes %j', (from, to) => { expect(cleanName(from)).toBe(to); expect(cleanName(to)).toBe(to) })

it('cleaning twice changes nothing more', () => {
  const parts = ['ا', 'ب', 'ي', 'ك', 'ه', 'ۀ', '\u0654', '\u0653', '\u200c', '\u200c', ' ', '\t', '\u200b', '\u0640', '٣', '5', '!', '\ufef7', '\ud800', '\u0301', 'e', '\ufe0f']
  for (let i = 0; i < 100_000; i++) { const t = Array.from({ length: 6 }, () => parts[Math.floor(Math.random() * parts.length)]!).join(''), once = cleanName(t); if (cleanName(once) !== once) expect(JSON.stringify(t)).toBe('stable') }
})
it('a long run of spaces is cleaned in time that grows with its length only', () => {
  const start = performance.now(); expect(cleanName(`a${'\u200c'.repeat(400_000)}b`)).toBe('a\u200cb'); expect(cleanName(`a${'\u200c'.repeat(400_000)} b`)).toBe('a b'); expect(performance.now() - start).toBeLessThan(2_000) // before: minutes
})
it('starter data is already clean, and nothing in it is double', () => {
  const names = [...CATEGORIES.flatMap(([, n, c = []]) => [n, ...c.map((x) => x[1])]), ...COLORS.flatMap((c) => [c[1], c[3]]), ...SIZE_SYSTEMS.flatMap((s) => [s.name, ...s.sizes.map((x) => x[1])]), ...ATTRIBUTES.map((a) => a[2])]
  for (const n of names) expect(cleanName(n)).toBe(n)
  for (const keys of [CATEGORIES.flatMap(([s, , c = []]) => [s, ...c.map((x) => x[0])]), COLORS.map((c) => c[0])]) expect(new Set(keys).size).toBe(keys.length)
})

it.each([
  ['نیم\u200cتنه', 'نیم تنه'], ['كاپشن مردي', 'کاپشن مردی'], ['آبی', 'ابی'], ['لباسِ نوزادی', 'لباس نوزادی'], ['خانۀ', 'خانه'], ['جمعة', 'جمعه'], ['بچ\u06d5 کلا\u06c1 \u06be', 'بچه کلاه ه'], ['مؤثر مسئول', 'موثر مسیول'], ['أإٱ', 'ااا'], ['۳ تا ٦ ماه', '3 تا 6 ماه'],
  ['FES-113-CRM/۰۳', 'fes-113-crm/03'], ['نیم-تنه، «گرم»!', 'نیم تنه گرم'], ['-a- 50%_x', 'a 50 x'], ['Café 👶', 'cafe'], ['!؟%', ''],
])('for the search %j is %j', (from, to) => { expect(fold(from)).toBe(to); expect(fold(to)).toBe(to) })
it('a question is words for LIKE, six at most, and none of them is a pattern', () => {
  expect(wordsOf('  نیم\u200cتنه  نیم 1_2 ')).toEqual(['نیم', 'تنه', '1_2']); expect(patternsOf('1_2')).toEqual(['%1\\_2%', '%12%']); expect(patternsOf('t-shirt')).toEqual(['%t-shirt%', '%tshirt%']); expect(wordsOf('a b c d e f g h')).toHaveLength(6); expect(wordsOf('%_!')).toEqual([])
  expect(searchable(['نیم\u200cتنه', null, 'گرم', 'گرم'])).toBe('نیم تنه\nگرم\nنیمتنه'); expect(searchable(['T-Shirt'])).toBe('t-shirt\ntshirt')
})
