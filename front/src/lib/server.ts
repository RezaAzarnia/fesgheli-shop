import { ApiError, type PictureDto } from './api'

/** What a signed-in customer or the owner of a cart asks (apps/api/src/orders, apps/api/src/auth). Prices are rials, as text. */
export type CustomerDto = { id: string; phone: string; firstName: string | null; lastName: string | null }
export type SessionDto = { authenticated: boolean; customer: CustomerDto | null; csrfToken: string | null }
export type MeDto = CustomerDto & { memberSince: string }
export type CodeSentDto = { challenge: string; resendAfterSeconds: number; expiresInSeconds: number }
export type LineState = 'OK' | 'FEWER' | 'OUT' | 'GONE'
export type CartLineDto = {
  variantId: string; slug: string; name: string; colorName: string; sizeLabel: string; qty: number; state: LineState; most: number
  priceIrr: string; compareAtIrr: string | null; earlierPriceIrr: string | null; picture: PictureDto | null
}
export type CartDto = { lines: CartLineDto[]; count: number; grossIrr: string; discountIrr: string; totalIrr: string; ready: boolean }
export type AddressInput = { title: string; recipient: string; phone: string; province: string; city: string; street: string; postalCode: string; note: string | null; lat: number | null; lng: number | null; isDefault?: boolean }
export type AddressDto = AddressInput & { id: string; isDefault: boolean }
export type MethodDto = { id: string; name: string; note: string | null; priceIrr: string; freeOverIrr: string | null }
export type CheckoutDto = { open: boolean; provider: string | null; cart: CartDto; methods: MethodDto[]; shippingIrr: string | null; totalIrr: string | null; couponCode?: string | null; couponDiscountIrr?: string; couponError?: string | null }
export type PlacedDto = { number: string; payUrl: string | null }
export type OrderState = 'PENDING_PAYMENT' | 'PAID' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED' | 'EXPIRED' | 'PAYMENT_REVIEW'
export type OrderCardDto = {
  number: string; status: OrderState; placedAt: string; count: number; totalIrr: string; trackingCode: string | null
  items: { variantId: string; slug: string | null; name: string; colorName: string; sizeLabel: string; qty: number; unitGrossIrr: string; unitPriceIrr: string; lineTotalIrr: string; picture: PictureDto | null }[]
  shipTo: Omit<AddressInput, 'title' | 'isDefault'>
}
export type OrderDto = OrderCardDto & {
  itemsGrossIrr: string; discountIrr: string; shippingIrr: string; shippingName: string; refundDueIrr: string; payUntil: string; canPay: boolean; awaiting: boolean; payOpen: boolean; canCancel: boolean
  payment: { provider: string; reference: string | null; maskedPan: string | null; paidAt: string | null } | null
  steps: { status: OrderState; at: string }[]
}
export type TestPaymentDto = { amountIrr: string; orderNumber: string; outcome: string; open: boolean }

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE'
/** Cancelling asks the gateway first, which may take eight seconds. */
const TIMEOUT_MS = 20_000
let csrf: string | null = null
let onSignedOut = () => {}
export const whenSignedOut = (fn: () => void) => { onSignedOut = fn }

/** With the cookies of this browser, which no program of the page can read. */
export async function call<T>(method: Method, path: string, body?: object, headers: Record<string, string> = {}): Promise<T> {
  try {
    return await once<T>(method, path, body, headers)
  } catch (e) {
    if (!(e instanceof ApiError)) throw e
    // Another tab signed in or out: the token of this page belongs to an older session.
    if (e.code === 'CSRF_REFUSED') { await session(); return once<T>(method, path, body, headers) }
    if (e.status === 401 && e.code !== 'OTP_INVALID') onSignedOut()
    throw e
  }
}

async function once<T>(method: Method, path: string, body: object | undefined, headers: Record<string, string>): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api/v1${path}`, {
      method, credentials: 'same-origin', signal: AbortSignal.timeout(TIMEOUT_MS), body: body && JSON.stringify(body),
      headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...(csrf && method !== 'GET' ? { 'X-CSRF-Token': csrf } : {}), ...headers },
    })
  } catch { throw new ApiError(0) }
  const said = res.status === 204 ? null : ((await res.json().catch(() => undefined)) as unknown)
  if (!res.ok) throw new ApiError(res.status, Number(res.headers.get('retry-after')) || 0, (said ?? {}) as Record<string, unknown>)
  if (said === undefined) throw new ApiError(0) // 200 with something that is not from the API
  return said as T
}

export async function session(): Promise<SessionDto> { const s = await once<SessionDto>('GET', '/auth/session', undefined, {}); csrf = s.csrfToken; return s }

/** A number n for which SHA-256("<puzzle>.<n>") begins with this many zero bits. Only asked for when somebody sends many requests. */
async function solve(puzzle: string, bits: number): Promise<string> {
  const text = new TextEncoder()
  for (let n = 0; ; n++) {
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', text.encode(`${puzzle}.${n}`)))
    let zeros = 0
    for (const byte of hash) { if (byte) { zeros += Math.clz32(byte) - 24; break } zeros += 8 }
    if (zeros >= bits) return String(n)
  }
}

export async function requestCode(phone: string): Promise<CodeSentDto> {
  try { return await call<CodeSentDto>('POST', '/auth/otp/request', { phone }) } catch (e) {
    if (!(e instanceof ApiError) || e.code !== 'PUZZLE_REQUIRED') throw e
    const puzzle = String(e.body.puzzle)
    return call<CodeSentDto>('POST', '/auth/otp/request', { phone, puzzle, solution: await solve(puzzle, Number(e.body.bits)) })
  }
}
export async function verifyCode(phone: string, challenge: string, code: string): Promise<CustomerDto> {
  const s = await call<SessionDto>('POST', '/auth/otp/verify', { phone, challenge, code })
  csrf = s.csrfToken
  return s.customer!
}
export async function signOut(): Promise<void> { await call<null>('POST', '/auth/logout'); csrf = null }

/** What to tell the customer. The server never sends Persian sentences, only codes. */
export function explain(e: unknown): string {
  if (!(e instanceof ApiError)) return 'مشکلی پیش آمد. لطفاً دوباره تلاش کنید.'
  const known: Record<string, string> = {
    NOT_FOR_SALE: 'این کالا دیگر برای فروش نیست.', OUT_OF_STOCK: 'این کالا فعلاً ناموجود است.', CART_FULL: 'سبد خرید پر است. ابتدا سفارش فعلی را ثبت کنید.', CART_EMPTY: 'سبد خرید خالی است.',
    TOO_MANY_ADDRESSES: 'بیشتر از ۲۰ نشانی ثبت نمی‌شود. یکی از نشانی‌های قبلی را حذف کنید.', TOO_MANY_UNPAID: 'چند سفارش پرداخت‌نشده دارید. ابتدا آن‌ها را پرداخت یا لغو کنید.',
    CHECKOUT_CLOSED: 'ثبت سفارش هنوز باز نشده است.', METHOD_UNAVAILABLE: 'این شیوه‌ی ارسال برای نشانی شما در دسترس نیست. شیوه‌ی دیگری انتخاب کنید.', PRICE_CHANGED: 'مبلغ سفارش تغییر کرده است. مبلغ جدید را ببینید و دوباره تأیید کنید.',
    COUPON_INVALID: 'کد تخفیف نامعتبر یا منقضی است.', COUPON_MIN_NOT_MET: 'مبلغ سفارش کمتر از حداقل خرید این کد تخفیف است.', COUPON_EXHAUSTED: 'سقف استفاده از این کد تخفیف پر شده است.', COUPON_LIMIT_REACHED: 'شما قبلاً از این کد تخفیف استفاده کرده‌اید.', COUPON_NOT_APPLICABLE: 'این کد تخفیف روی این سفارش قابل اعمال نیست.',
    PAYMENT_UNKNOWN: 'درگاه هنوز نتیجه‌ی پرداخت را اعلام نکرده است. چند دقیقه‌ی دیگر دوباره تلاش کنید.', TOO_MANY_ATTEMPTS: 'تعداد تلاش‌های پرداخت این سفارش زیاد شده است.', INVALID_STATE: 'وضعیت این سفارش تغییر کرده است.', VALIDATION_FAILED: 'بعضی از اطلاعات درست وارد نشده است.',
  }
  if (e.code === 'NOT_ENOUGH_STOCK') return `از این کالا فقط ${Number(e.body.most).toLocaleString('fa-IR')} عدد موجود است.`
  if (known[e.code]) return known[e.code]
  if (e.status === 429) return e.waitSeconds > 90 ? `درخواست‌ها زیاد بود. حدود ${Math.ceil(e.waitSeconds / 60).toLocaleString('fa-IR')} دقیقه‌ی دیگر دوباره تلاش کنید.` : `درخواست‌ها زیاد بود. ${(e.waitSeconds || 60).toLocaleString('fa-IR')} ثانیه‌ی دیگر دوباره تلاش کنید.`
  if (e.status === 401) return 'برای ادامه دوباره وارد حساب شوید.'
  return 'ارتباط با فروشگاه برقرار نشد. لطفاً دوباره تلاش کنید.'
}
