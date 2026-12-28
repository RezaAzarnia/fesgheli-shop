import { latinDigits } from '../common/digits.js'
import { cleanName } from '../common/persian.js'

export const MAX_QUESTION = 80
const MAX_WORDS = 6

/**
 * The one form in which goods and questions are compared (ADR 0013): spelling variants, marks and half-spaces no longer make a difference.
 * After a change of this function every text must be written again: npm run renew-search.
 */
export const fold = (s: string) => latinDigits(cleanName(s)).normalize('NFD').replace(/\p{M}/gu, '')
  .replace(/[يى]/g, 'ی').replace(/[ة\u06d5\u06c1\u06be]/g, 'ه').replace(/ٱ/g, 'ا').toLowerCase()
  .replace(/(?<![a-z0-9])[-._/]|[-._/](?![a-z0-9])/g, ' ') // these hold a SKU together, and nothing else
  .replace(/[^\p{L}\p{N}\-._/]+/gu, ' ').trim()

/** «نیم تنه» and «نیمتنه», "baby-gap" and "BabyGap" are the same. */
export const joined = (folded: string) => folded.replace(/[ \-._/]/g, '')
/** Each part as it is, then once more in one piece. */
export function searchable(parts: (string | null)[]): string {
  const folded = [...new Set(parts.map((p) => fold(p ?? '')).filter(Boolean))]
  return [...new Set([...folded, ...folded.map(joined)])].join('\n')
}

/** The words that must all be found. Those after the sixth are left out. */
export const wordsOf = (question: string) => [...new Set(fold(question).split(' ').filter(Boolean))].slice(0, MAX_WORDS)
/** For LIKE: found anywhere, as it is or in one piece. */
export const patternsOf = (word: string) => [...new Set([word, joined(word)])].map((w) => `%${w.replace(/[\\%_]/g, '\\$&')}%`)
