import { expect, it } from 'vitest'
import { cleanName } from '../../src/common/persian.js'
import { CATEGORIES, COLORS, SIZE_SYSTEMS, ATTRIBUTES } from '../../src/catalog/starter-data.js'

it.each([
  ['كاپشن مردي', 'کاپشن مردی'], ['مصطفى', 'مصطفی'], ['پـــتو', 'پتو'], ['  ست \t لباس\n', 'ست لباس'], ['تی\u200cشرت', 'تی\u200cشرت'],
  ['تی\u200c\u200cشرت', 'تی\u200cشرت'], ['تی\u200c شرت\u200c', 'تی شرت'], ['\u200fلگ\u202c\ufeff', 'لگ'], ['مسئول', 'مسئول'], ['\u0000\u200b ', ''], ['۸۰×۱۰۰', '۸۰×۱۰۰'],
  ['a \u200c b', 'a b'], ['a\u200c \u200c b', 'a b'], ['ا\u200b\u0653ب', 'آب'], ['پ\u061c\u200dتو\ufe0f', 'پتو'], ['a\ud800b', 'ab'], ['👶 کودک', '👶 کودک'],
])('%j becomes %j', (from, to) => { expect(cleanName(from)).toBe(to); expect(cleanName(to)).toBe(to) })

it('starter data is already clean, and nothing in it is double', () => {
  const names = [...CATEGORIES.flatMap(([, n, c = []]) => [n, ...c.map((x) => x[1])]), ...COLORS.flatMap((c) => [c[1], c[3]]), ...SIZE_SYSTEMS.flatMap((s) => [s.name, ...s.sizes.map((x) => x[1])]), ...ATTRIBUTES.map((a) => a[2])]
  for (const n of names) expect(cleanName(n)).toBe(n)
  for (const keys of [CATEGORIES.flatMap(([s, , c = []]) => [s, ...c.map((x) => x[0])]), COLORS.map((c) => c[0])]) expect(new Set(keys).size).toBe(keys.length)
})
