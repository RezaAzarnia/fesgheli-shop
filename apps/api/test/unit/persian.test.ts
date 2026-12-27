import { expect, it } from 'vitest'
import { cleanName } from '../../src/common/persian.js'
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
it('starter data is already clean, and nothing in it is double', () => {
  const names = [...CATEGORIES.flatMap(([, n, c = []]) => [n, ...c.map((x) => x[1])]), ...COLORS.flatMap((c) => [c[1], c[3]]), ...SIZE_SYSTEMS.flatMap((s) => [s.name, ...s.sizes.map((x) => x[1])]), ...ATTRIBUTES.map((a) => a[2])]
  for (const n of names) expect(cleanName(n)).toBe(n)
  for (const keys of [CATEGORIES.flatMap(([s, , c = []]) => [s, ...c.map((x) => x[0])]), COLORS.map((c) => c[0])]) expect(new Set(keys).size).toBe(keys.length)
})
