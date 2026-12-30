import { toEn } from './format'

export const PROVINCES = ['آذربایجان شرقی', 'آذربایجان غربی', 'اردبیل', 'اصفهان', 'البرز', 'ایلام', 'بوشهر', 'تهران', 'چهارمحال و بختیاری', 'خراسان جنوبی', 'خراسان رضوی', 'خراسان شمالی', 'خوزستان', 'زنجان', 'سمنان', 'سیستان و بلوچستان', 'فارس', 'قزوین', 'قم', 'کردستان', 'کرمان', 'کرمانشاه', 'کهگیلویه و بویراحمد', 'گلستان', 'گیلان', 'لرستان', 'مازندران', 'مرکزی', 'هرمزگان', 'همدان', 'یزد']
/** Only suggestions while typing: every town may be written. */
export const CITIES: Record<string, string[]> = {
  تهران: ['تهران', 'تجریش', 'ری', 'اسلامشهر', 'لواسان'], اصفهان: ['اصفهان', 'کاشان', 'نجف‌آباد'], 'خراسان رضوی': ['مشهد', 'نیشابور', 'سبزوار'], فارس: ['شیراز', 'مرودشت', 'کازرون'], مازندران: ['ساری', 'بابل', 'آمل'], البرز: ['کرج', 'فردیس', 'نظرآباد'],
}
/** What the map says («استان تهران») as our list writes it; anything else is left to the customer. */
export const provinceOf = (said: string | undefined) => PROVINCES.find((p) => p === said?.replace(/^استان\s+/, '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').trim())

export type Destination = { recipient: string; phone: string; province: string; city: string; street: string; postalCode: string; note: string; lat?: number; lng?: number }

/** Field by field, true: not valid. The server checks all of it again. */
export function validateDestination(c: Destination) {
  return {
    recipient: c.recipient.trim().length < 3, province: !PROVINCES.includes(c.province), phone: !/^09\d{9}$/.test(toEn(c.phone).replace(/\s/g, '')), city: c.city.trim().length < 2, street: c.street.trim().length < 8, postalCode: !/^\d{10}$/.test(toEn(c.postalCode).replace(/\s|-/g, '')), note: c.note.length > 200,
  }
}

/** What was chosen before the last step. No name and no address: those stay on the server. It ends with the tab. */
export type Choice = { addressId: string; methodId: string; terms: boolean }
const CHOICE = 'fesgholi:choice', KEY = 'fesgholi:order-key'
const read = <T,>(name: string): T | null => { try { return JSON.parse(window.sessionStorage.getItem(name) ?? 'null') as T | null } catch { return null } }
const keep = (name: string, value: object | null) => { try { if (value) window.sessionStorage.setItem(name, JSON.stringify(value)); else window.sessionStorage.removeItem(name) } catch { /* only for this page then */ } }
export const readChoice = () => read<Choice>(CHOICE)
export const keepChoice = (c: Choice | null) => keep(CHOICE, c)

/** The same request sent again, even after a reload, must have the same key: then the server answers with the order that exists already. */
export function orderKey(request: string): string {
  const old = read<{ request: string; key: string }>(KEY)
  if (old?.request === request) return old.key
  const key = newKey()
  keep(KEY, { request, key })
  return key
}
export const dropOrderKey = () => keep(KEY, null)
/** crypto.randomUUID is missing on pages without https, such as the shop opened from a phone in the same house. */
function newKey(): string {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
}

/** To the gateway; without an address of it to the page that says how the order stands. */
export function goToPay(placed: { number: string; payUrl: string | null }, navigate: (to: string, how: { replace: boolean }) => void) {
  if (placed.payUrl && !placed.payUrl.startsWith('/')) window.location.assign(placed.payUrl)
  else navigate(placed.payUrl ?? resultPage(placed.number), { replace: true })
}
export const resultPage = (number: string) => `/payment/result?order=${encodeURIComponent(number)}`
