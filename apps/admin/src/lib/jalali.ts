import { dg, latin } from './format.ts'

const parts = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' }), tehran = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' })
const DAY = 86_400_000
export type Jalali = { y: number; m: number; d: number }
/** The server knows days as YYYY-MM-DD, people as ۱۴۰۵/۱۰/۹. The browser's own calendar decides about leap years. */
export function jalali(iso: string): Jalali {
  const p = Object.fromEntries(parts.formatToParts(new Date(`${iso.slice(0, 10)}T00:00:00Z`)).map((x) => [x.type, Number.parseInt(x.value, 10)]))
  return { y: p['year']!, m: p['month']!, d: p['day']! }
}
export function gregorian({ y, m, d }: Jalali): string | null {
  if (y < 1300 || y > 1500 || m < 1 || m > 12 || d < 1 || d > 31) return null
  const near = Date.UTC(y + 621, 2, 19) + ((m <= 6 ? (m - 1) * 31 : 186 + (m - 7) * 30) + d - 1) * DAY
  for (let i = 0; i < 4; i++) { const iso = new Date(near + i * DAY).toISOString().slice(0, 10), j = jalali(iso); if (j.y === y && j.m === m && j.d === d) return iso }
  return null
}
export const shortDay = (iso: string) => { const { y, m, d } = jalali(iso); return dg(`${y}/${m}/${d}`) }
/** What a person types: ۱۴۰۵/۱۰/۹, 1405-10-09. null: not a day. */
export function readDay(t: string): string | null {
  const x = /^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/.exec(latin(t).replace(/[\s\u200c\u200e\u200f]/g, ''))
  return x ? gregorian({ y: Number(x[1]), m: Number(x[2]), d: Number(x[3]) }) : null
}
export const todayIso = () => tehran.format(new Date())
/** The first and the last day of a month of the Persian calendar. */
export function monthOf(y: number, m: number): { from: string; to: string } {
  const from = gregorian({ y, m, d: 1 })!, next = gregorian(m === 12 ? { y: y + 1, m: 1, d: 1 } : { y, m: m + 1, d: 1 })!
  return { from, to: new Date(Date.parse(`${next}T00:00:00Z`) - DAY).toISOString().slice(0, 10) }
}
export const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'] as const
