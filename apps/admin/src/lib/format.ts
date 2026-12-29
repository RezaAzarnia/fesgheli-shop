/** Persian and Arabic digits become Latin ones; spaces and separators go. */
export const latin = (t: string) => t.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
const bare = (t: string) => latin(t).replace(/[\s٬,،_\u200c\u200e\u200f]/g, '')
export const dg = (t: string | number) => String(t).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[+d]!)
export const fa = (n: number) => n.toLocaleString('fa-IR')

/** A whole number from zero up, or null. "۱۲٫۵" and "12a" are not numbers here: nothing is guessed or rounded. */
export function whole(t: string): number | null {
  // A comma that a person types stands between thousands. In "۱۲,۵" it is a decimal point, and that is no whole number.
  // "٬" is what the panel itself writes; it may stand anywhere, or nobody could change a digit of a price that is shown.
  const s = bare(t)
  if (/[,،]/.test(t) && !/^\d{1,3}([٬,،]\d{3})+$/.test(latin(t).replace(/[\s\u200c\u200e\u200f]/g, ''))) return null
  return /^\d{1,12}$/.test(s) ? Number(s) : null
}

/** What a person types is toman, what the server keeps is rial, as text. The only two places where one becomes the other. */
export const tomanToIrr = (t: string): string | null => { const n = whole(t); return n === null || n > 99_999_999_999 ? null : String(BigInt(n) * 10n) }
export function irrToToman(irr: string): string {
  const v = BigInt(irr), n = v / 10n, rest = v % 10n
  return n.toLocaleString('fa-IR') + (rest ? `٫${dg(String(rest))}` : '')
}

/** SKU, barcode, addresses: Latin digits inside whatever was typed. */
export const code = (t: string) => latin(t).trim()
export const slugOk = (t: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(t)

const day = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { day: 'numeric', month: 'long', timeZone: 'Asia/Tehran' })
const full = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Tehran' })
const week = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { weekday: 'long', timeZone: 'Asia/Tehran' })
const clock = new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Tehran' })
export const dayOf = (iso: string) => day.format(new Date(iso))
export const dateOf = (iso: string) => full.format(new Date(iso))
export const momentOf = (iso: string) => `${dayOf(iso)}، ${clock.format(new Date(iso))}`
export const today = () => `${week.format(new Date())} ${day.format(new Date())}`
