import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { QuietPage } from '../components/account/SignedIn'
import { ServerAwayPage } from '../components/common/ServerAway'
import { useMine } from '../context/account'
import { useShop } from '../context/shop'
import { ApiError } from '../lib/api'
import { toman } from '../lib/catalog'
import { dropOrderKey, goToPay, keepChoice, orderKey, readChoice } from '../lib/checkout'
import { formatPhoneSpaced, formatPrice, toEn, toFa } from '../lib/format'
import { fullAddress, gatewayName, localPhone } from '../lib/orders'
import { call, explain, type CheckoutDto, type PlacedDto } from '../lib/server'

const CHECK = (
  <svg className="w-4 h-4 text-[#4F7359]" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 24 24">
    <polyline points="20 6 9 17 4 12"></polyline>
  </svg>
)

const COUPON_ERRORS: Record<string, string> = {
  COUPON_INVALID: 'کد تخفیف نامعتبر یا منقضی است.',
  COUPON_MIN_NOT_MET: 'مبلغ سفارش کمتر از حداقل خرید این کد تخفیف است.',
  COUPON_EXHAUSTED: 'سقف استفاده از این کد تخفیف پر شده است.',
  COUPON_LIMIT_REACHED: 'شما قبلاً از این کد تخفیف استفاده کرده‌اید.',
  COUPON_NOT_APPLICABLE: 'این کد تخفیف روی این سفارش قابل اعمال نیست.',
}

function formatPostal(code: string) {
  const c = toEn(code)
  return toFa(c.length === 10 ? `${c.slice(0, 5)}-${c.slice(5)}` : c)
}

/** «/checkout/payment» — ui/svg (step 3). Everything on it, and above all the amount, is what the server says now. */
export function PaymentPage() {
  const { showCart, reloadCart } = useShop()
  const { mine, mineFailed, loadMine } = useMine()
  const navigate = useNavigate()
  const [choice, setChoice] = useState(readChoice)
  const [quote, setQuote] = useState<CheckoutDto | null>(null)
  const [failed, setFailed] = useState<'away' | 'choice' | null>(null)
  const [paying, setPaying] = useState(false)
  const [termsError, setTermsError] = useState(false)
  const [problem, setProblem] = useState('')
  const [couponInput, setCouponInput] = useState('')
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null)
  const [couponBusy, setCouponBusy] = useState(false)
  const [couponMessage, setCouponMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const addressId = choice?.addressId, methodId = choice?.methodId

  const load = useCallback(async (coupon: string | null = appliedCoupon) => {
    if (!addressId || !methodId) return
    setFailed(null)
    try {
      const params = new URLSearchParams({ addressId, methodId, ...(coupon ? { couponCode: coupon } : {}) })
      const q = await call<CheckoutDto>('GET', `/checkout?${params}`)
      setQuote(q)
      showCart(q.cart)
      return q
    } catch (e) { setFailed(e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 429 ? 'choice' : 'away') }
  }, [addressId, methodId, appliedCoupon, showCart])
  useEffect(() => { void load() }, [load])

  if (!choice || failed === 'choice') return <Navigate to="/checkout/shipping" replace />
  if (failed === 'away' || (mineFailed && !mine)) return <ServerAwayPage retry={() => { void load(); void loadMine() }} />
  if (!quote || !mine) return <QuietPage />
  const address = mine.addresses.find((a) => a.id === addressId), method = quote.methods.find((m) => m.id === methodId)
  if (!paying && (quote.cart.count === 0 || !quote.cart.ready)) return <Navigate to="/cart" replace />
  if (!address || !method || quote.shippingIrr === null || quote.totalIrr === null) return <Navigate to="/checkout/shipping" replace />
  const { totalIrr, provider } = quote
  const count = quote.cart.count, discount = toman(quote.cart.discountIrr), couponDiscount = toman(quote.couponDiscountIrr ?? '0'), shipping = toman(quote.shippingIrr)
  const closed = !quote.open || provider === null

  const onApplyCoupon = async () => {
    const normalized = toEn(couponInput).trim().toUpperCase()
    if (!normalized) {
      setCouponMessage({ kind: 'err', text: 'کد تخفیف را وارد کنید.' })
      return
    }
    if (!/^[A-Z0-9_-]{3,32}$/.test(normalized)) {
      setCouponMessage({ kind: 'err', text: 'فرمت کد تخفیف درست نیست.' })
      return
    }
    setCouponBusy(true)
    setCouponMessage(null)
    setProblem('')
    try {
      const q = await load(normalized)
      if (!q) return
      if (q.couponError) {
        setAppliedCoupon(null)
        setCouponMessage({ kind: 'err', text: COUPON_ERRORS[q.couponError] ?? 'کد تخفیف قابل استفاده نیست.' })
      } else if (toman(q.couponDiscountIrr ?? '0') > 0 && q.couponCode) {
        setAppliedCoupon(q.couponCode)
        setCouponInput(q.couponCode)
        setCouponMessage({ kind: 'ok', text: `کد ${q.couponCode} اعمال شد.` })
      } else {
        setAppliedCoupon(null)
        setCouponMessage({ kind: 'err', text: 'این کد تخفیف روی این سفارش قابل اعمال نیست.' })
      }
    } finally {
      setCouponBusy(false)
    }
  }

  const onRemoveCoupon = () => {
    setCouponMessage(null)
    setCouponInput('')
    setAppliedCoupon(null)
  }

  const onPay = async () => {
    if (paying) return
    if (!choice.terms) return setTermsError(true)
    setPaying(true)
    setProblem('')
    const activeCoupon = appliedCoupon && !quote.couponError && couponDiscount > 0 ? appliedCoupon : null
    const order = {
      addressId: choice.addressId,
      methodId: choice.methodId,
      expectedTotalIrr: totalIrr,
      termsAccepted: true,
      ...(activeCoupon ? { couponCode: activeCoupon } : {}),
    }
    try {
      const placed = await call<PlacedDto>('POST', '/checkout/orders', order, { 'Idempotency-Key': orderKey(JSON.stringify([order, quote.cart.lines.map((l) => [l.variantId, l.qty])])) })
      dropOrderKey()
      keepChoice(null)
      goToPay(placed, navigate)
      void reloadCart()
    } catch (e) {
      // A clear «no» made no order. Without an answer there may be one: the same key finds it the next time.
      if (e instanceof ApiError && [400, 404, 409, 422].includes(e.status)) dropOrderKey()
      setProblem(explain(e))
      setPaying(false)
      if (e instanceof ApiError && e.status === 409) void load()
    }
  }

  return (
    <main className="theme-payment main-trim w-full flex-grow pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-2 py-2 text-[13px] text-text-muted mb-3">
          <div className="flex items-center gap-1.5">
            <Link className="hover:text-primary transition-colors" to="/">خانه</Link>
            <span className="text-border-warm">/</span>
            <Link className="hover:text-primary transition-colors" to="/cart">سبد خرید</Link>
            <span className="text-border-warm">/</span>
            <span className="text-text-espresso font-medium">پرداخت نهایی</span>
          </div>
          <Link className="text-text-muted hover:text-primary inline-flex items-center gap-1.5 transition-colors" to="/checkout/shipping">
            <svg className="w-4 h-4 text-current" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
              <path d="M5 12h14"></path>
              <path d="m12 5 7 7-7 7"></path>
            </svg>
            <span>بازگشت به اطلاعات ارسال</span>
          </Link>
        </div>

        <section className="w-full bg-surface-card rounded-2xl p-4 sm:p-5 border border-border-warm shadow-sm mb-8">
          <nav aria-label="روند خرید و تسویه‌حساب" className="flex items-center justify-center max-w-3xl mx-auto">
            <div className="flex items-center justify-between w-full overflow-x-hidden">
              <Link to="/cart" className="flex items-center gap-1 sm:gap-2 text-stock-in shrink-0">
                <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-stock-in/15 text-stock-in flex items-center justify-center font-bold text-[12px] sm:text-[14px]">{CHECK}</span>
                <span className="text-[11px] sm:text-[14px] font-semibold text-text-espresso whitespace-nowrap">۱. سبد خرید</span>
              </Link>
              <div className="flex-1 mx-1.5 sm:mx-6 h-[2px] bg-stock-in/40 rounded-full min-w-[8px]"></div>
              <Link to="/checkout/shipping" className="flex items-center gap-1 sm:gap-2 text-stock-in shrink-0">
                <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-stock-in/15 text-stock-in flex items-center justify-center font-bold text-[12px] sm:text-[14px]">{CHECK}</span>
                <span className="text-[11px] sm:text-[14px] font-semibold text-text-espresso whitespace-nowrap">۲. مشخصات ارسال</span>
              </Link>
              <div className="flex-1 mx-1.5 sm:mx-6 h-[2px] bg-primary rounded-full min-w-[8px]"></div>
              <div className="flex items-center gap-1 sm:gap-2 shrink-0" aria-current="step">
                <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-primary text-on-primary flex items-center justify-center font-bold text-[12px] sm:text-[13px] shadow-sm">۳</span>
                <span className="text-[11px] sm:text-[14px] font-bold text-primary whitespace-nowrap">۳. پرداخت</span>
              </div>
            </div>
          </nav>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 flex flex-col gap-6">
            <div className="bg-surface-card rounded-2xl p-5 border border-border-warm shadow-sm">
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-border-warm/70">
                <div className="flex items-center gap-2 text-text-espresso">
                  <svg className="w-5 h-5 text-primary" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
                    <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"></path>
                    <path d="M15 18H9"></path>
                    <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14v10"></path>
                    <circle cx="17" cy="18" r="2"></circle>
                    <circle cx="7" cy="18" r="2"></circle>
                  </svg>
                  <h2 className="text-[16px] font-bold">خلاصه اطلاعات ارسال</h2>
                </div>
                <Link className="text-[13px] text-primary hover:text-accent-terracotta-deep font-medium transition-colors inline-flex items-center gap-1" to="/checkout/shipping">
                  <svg className="w-3.5 h-3.5 text-current" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
                    <path d="M12 20h9"></path>
                    <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"></path>
                  </svg>
                  <span>ویرایش مشخصات</span>
                </Link>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[13px] text-text-muted">
                <div className="bg-surface-secondary rounded-xl p-3 border border-border-warm/60">
                  <span className="block text-[11px] text-text-muted/80 mb-0.5">تحویل‌گیرنده:</span>
                  <strong className="text-text-espresso font-semibold text-[14px]">{address.recipient}</strong>
                  <span className="block text-[12px] mt-0.5 font-medium text-right" dir="ltr">{formatPhoneSpaced(localPhone(address.phone))}</span>
                </div>
                <div className="bg-surface-secondary rounded-xl p-3 border border-border-warm/60">
                  <span className="block text-[11px] text-text-muted/80 mb-0.5">روش ارسال:</span>
                  <strong className="text-text-espresso font-semibold text-[14px]">{method.name}</strong>
                  <span className="block text-[12px] text-stock-in font-medium mt-0.5">
                    {shipping === 0 ? 'رایگان' : `${formatPrice(shipping)} تومان`}
                  </span>
                </div>
                <div className="bg-surface-secondary rounded-xl p-3 border border-border-warm/60 min-w-0">
                  <span className="block text-[11px] text-text-muted/80 mb-0.5">آدرس تحویل:</span>
                  <p className="text-text-espresso font-medium leading-relaxed truncate" title={fullAddress(address)}>
                    {fullAddress(address)}
                  </p>
                  <span className="block text-[11px] text-text-muted mt-0.5">کد پستی: {formatPostal(address.postalCode)}</span>
                </div>
              </div>
            </div>

            <section className="bg-surface-card rounded-2xl p-6 border border-border-warm shadow-sm">
              <div className="pb-4 mb-5 border-b border-border-warm/70 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <svg className="w-5 h-5 text-primary" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
                      <rect height="14" rx="2" width="20" x="2" y="5"></rect>
                      <line x1="2" x2="22" y1="10" y2="10"></line>
                    </svg>
                    <h2 className="text-[18px] font-bold text-text-espresso">روش پرداخت</h2>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {provider && (
                  <div className="relative flex items-center p-4 rounded-xl border-2 border-primary bg-brand-terracotta-light">
                    <div className="flex items-center gap-3">
                      <input checked readOnly className="w-4 h-4 text-primary accent-primary" name="bank_gateway" type="radio" value={provider} aria-label={gatewayName(provider)} />
                      <div className="flex flex-col">
                        <span className="font-bold text-[14px] text-text-espresso">{gatewayName(provider)}</span>
                        <span className="text-[12px] text-text-muted mt-0.5">{provider === 'sandbox' ? 'فقط برای آزمایش؛ هیچ پولی جابه‌جا نمی‌شود' : 'پرداخت آنلاین با کارت‌های عضو شتاب'}</span>
                      </div>
                    </div>
                  </div>
                )}
                {closed && <p className="text-[13px] text-primary font-medium" role="alert">ثبت سفارش هنوز باز نشده است.</p>}
              </div>
              <div className="mt-5 pt-3.5 border-t border-border-warm/70 flex items-center gap-2 text-[12px] text-text-muted">
                <svg className="w-4 h-4 text-stock-in shrink-0" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                  <path d="m9 12 2 2 4-4"></path>
                </svg>
                <span>پرداخت در صفحه‌ی درگاه انجام می‌شود و فروشگاه اطلاعات کارت شما را نمی‌بیند.</span>
              </div>
            </section>
          </div>

          <aside className="lg:col-span-4 lg:sticky top-36">
            <div className="w-full bg-surface-card rounded-2xl p-6 border border-border-warm shadow-sm flex flex-col gap-4">
              <div className="pb-3 border-b border-border-warm flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <svg className="w-5 h-5 text-primary" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                    <polyline points="14 2 14 8 20 8"></polyline>
                    <line x1="16" x2="8" y1="13" y2="13"></line>
                    <line x1="16" x2="8" y1="17" y2="17"></line>
                    <line x1="10" x2="8" y1="9" y2="9"></line>
                  </svg>
                  <h2 className="text-[17px] font-bold text-text-espresso">خلاصه فاکتور سفارش</h2>
                </div>
                <span className="text-[12px] bg-surface-container text-text-muted px-2.5 py-0.5 rounded-full font-semibold border border-border-warm/80">{toFa(count)} کالا</span>
              </div>
              <div className="bg-surface-secondary rounded-xl p-3 border border-border-warm/70 flex flex-col gap-2">
                <label htmlFor="checkout-coupon" className="text-[12px] font-semibold text-text-espresso">کد تخفیف</label>
                <div className="flex items-center gap-2">
                  <input
                    id="checkout-coupon"
                    type="text"
                    dir="ltr"
                    maxLength={32}
                    placeholder="مثلاً YAS10"
                    disabled={couponBusy || paying || !!appliedCoupon}
                    value={couponInput}
                    onChange={(e) => { setCouponInput(e.target.value); if (couponMessage?.kind === 'err') setCouponMessage(null) }}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !appliedCoupon) { e.preventDefault(); void onApplyCoupon() } }}
                    className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-border-warm bg-surface-card text-[13px] text-text-espresso placeholder:text-text-muted/70 focus:outline-none focus:border-primary disabled:opacity-70"
                  />
                  {appliedCoupon ? (
                    <button
                      type="button"
                      disabled={couponBusy || paying}
                      onClick={() => void onRemoveCoupon()}
                      className="h-9 px-3 rounded-lg border border-border-warm bg-surface-card hover:border-primary text-[12px] font-semibold text-primary transition-colors whitespace-nowrap disabled:opacity-60"
                    >
                      حذف کد
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={couponBusy || paying}
                      onClick={() => void onApplyCoupon()}
                      className="h-9 px-3.5 rounded-lg bg-primary hover:bg-accent-terracotta-deep text-on-primary text-[12px] font-semibold transition-colors whitespace-nowrap disabled:opacity-60"
                    >
                      {couponBusy ? '...' : 'اعمال'}
                    </button>
                  )}
                </div>
                {couponMessage && (
                  <p className={`text-[12px] font-medium ${couponMessage.kind === 'ok' ? 'text-stock-in' : 'text-primary'}`} role={couponMessage.kind === 'err' ? 'alert' : 'status'}>
                    {couponMessage.text}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-2.5 text-[14px] py-1 border-b border-border-warm">
                <div className="flex items-center justify-between text-text-muted">
                  <span>قیمت کالاها ({toFa(count)} قلم)</span>
                  <span className="font-medium text-text-espresso">{formatPrice(toman(quote.cart.grossIrr))} تومان</span>
                </div>
                <div className="flex items-center justify-between text-primary">
                  <span className="flex items-center gap-1.5">
                    <svg className="w-4 h-4 text-primary" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
                      <circle cx="12" cy="12" r="10"></circle>
                      <path d="m15 9-6 6"></path>
                      <path d="M9 9h.01"></path>
                      <path d="M15 15h.01"></path>
                    </svg>
                    <span>سود شما از خرید</span>
                  </span>
                  <span className="font-bold">{formatPrice(discount)}- تومان</span>
                </div>
                {couponDiscount > 0 && (
                  <div className="flex items-center justify-between text-stock-in">
                    <span>کد تخفیف {quote.couponCode && <span dir="ltr">({quote.couponCode})</span>}</span>
                    <span className="font-bold">{formatPrice(couponDiscount)}- تومان</span>
                  </div>
                )}
                <div className="flex items-center justify-between text-text-muted">
                  <span>هزینه ارسال</span>
                  {shipping === 0 ? (
                    <span className="font-semibold text-stock-in bg-stock-in/10 px-2 py-0.5 rounded text-[12px]">رایگان</span>
                  ) : (
                    <span className="font-medium text-text-espresso">{formatPrice(shipping)} تومان</span>
                  )}
                </div>
              </div>
              <div className="flex items-baseline justify-between pt-1">
                <span className="text-[14px] font-medium text-text-muted">مبلغ نهایی قابل پرداخت:</span>
                <div className="flex items-baseline gap-1">
                  <span className="text-[24px] font-bold text-primary tracking-tight">{formatPrice(toman(totalIrr))}</span>
                  <span className="text-[13px] text-text-espresso font-medium">تومان</span>
                </div>
              </div>
              <div className="pt-1">
                <label className="flex items-start gap-2 cursor-pointer text-[12px] text-text-muted leading-relaxed">
                  <input
                    checked={choice.terms}
                    onChange={(e) => {
                      const next = { ...choice, terms: e.target.checked }
                      setChoice(next)
                      keepChoice(next)
                      setTermsError(false)
                    }}
                    className="w-4 h-4 mt-0.5 rounded text-primary accent-primary cursor-pointer"
                    type="checkbox"
                  />
                  <span>با ثبت سفارش، قوانین و مقررات خرید از فروشگاه فسقلی را می‌پذیرم.</span>
                </label>
                {termsError && (
                  <p className="text-[12px] text-primary mt-1.5 font-medium" role="alert">
                    لطفاً جهت ادامه، تیک موافقت با قوانین و مقررات را فعال فرمایید.
                  </p>
                )}
              </div>
              {problem && <p className="text-[12px] text-primary font-medium" role="alert">{problem}</p>}
              <div className="flex flex-col gap-2 pt-1">
                <button
                  className="w-full h-12 bg-primary hover:bg-accent-terracotta-deep text-on-primary rounded-full text-[15px] font-semibold flex items-center justify-center gap-2 shadow-md shadow-primary/20 transition-all duration-200 active:scale-[0.99] disabled:opacity-90"
                  type="button"
                  disabled={paying || closed}
                  onClick={() => void onPay()}
                >
                  {paying ? (
                    <>
                      <svg className="w-4 h-4 animate-spin text-current" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
                        <path d="M21 12a9 9 0 1 1-6.219-8.56"></path>
                      </svg>
                      <span>در حال ثبت سفارش...</span>
                    </>
                  ) : (
                    <>
                      <span>پرداخت و ثبت نهایی سفارش</span>
                      <svg className="w-4 h-4 text-current" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
                        <rect height="11" rx="2" ry="2" width="18" x="3" y="11"></rect>
                        <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                      </svg>
                    </>
                  )}
                </button>
                <Link className="text-center text-[12px] text-text-muted hover:text-primary py-1 transition-colors" to="/cart">
                  انصراف و بازگشت به سبد خرید
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </main>
  )
}
