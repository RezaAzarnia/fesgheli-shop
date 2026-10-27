import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { useAccount } from '../context/account'
import { useShop, type CheckoutInfo } from '../context/shop'
import { isCheckoutComplete } from '../lib/checkout'
import { buildOrder, deliveryLabel, fullAddress, NEW_ORDER_SHIPPING_METHOD } from '../lib/orders'
import { cx, formatPhoneSpaced, formatPrice, toEn, toFa } from '../lib/format'

type Method = CheckoutInfo['paymentMethod']

const BANKS: { id: Method; title: string; subtitle: string; text: string; recommended?: boolean; logo: ReactNode }[] = [
  {
    id: 'pasargad',
    title: 'درگاه بانک پاسارگاد',
    subtitle: 'پرداخت امن پاسارگاد (پپکو)',
    text: 'پرداخت آنلاین مستقیم و سریع کلیه کارت‌های شتاب',
    recommended: true,
    logo: (
      <svg viewBox="0 0 40 40" className="w-10 h-10 shrink-0 drop-shadow-xs" fill="none">
        <rect width="40" height="40" rx="10" fill="#242220" />
        <circle cx="20" cy="20" r="14.5" fill="#E8B023" />
        <circle cx="20" cy="20" r="13" fill="#D39714" />
        <path
          d="M13 16C13 14 16 13 20 13C24 13 27 14 27 16V24C27 26 24 27 20 27C16 27 13 26 13 24V16Z"
          fill="#3B2A11"
        />
        <ellipse cx="20" cy="16" rx="7" ry="2.2" fill="#FCE597" />
        <path d="M15 18H25V19.5H15V18ZM15 21H25V22.5H15V21Z" fill="#E8B023" />
      </svg>
    ),
  },
  {
    id: 'melli',
    title: 'درگاه پرداخت سداد (بانک ملی)',
    subtitle: 'پرداخت الکترونیک سداد ملی',
    text: 'پرداخت با تضمین پایداری شبکه شاپرک و سداد',
    logo: (
      <svg viewBox="0 0 40 40" className="w-10 h-10 shrink-0 drop-shadow-xs" fill="none">
        <rect width="40" height="40" rx="10" fill="#0D2E5C" />
        <circle cx="20" cy="20" r="14" fill="#134785" />
        <path
          d="M20 9C20 9 23.5 13 23.5 16C23.5 18.5 21.8 20.2 20 20.2C18.2 20.2 16.5 18.5 16.5 16C16.5 13 20 9 20 9Z"
          fill="#F5BA31"
        />
        <path
          d="M12 21C14 20 17 21 20 24C23 21 26 20 28 21C26.5 25 23 29 20 30C17 29 13.5 25 12 21Z"
          fill="#E5A820"
        />
        <circle cx="20" cy="22.5" r="2.2" fill="#0D2E5C" />
      </svg>
    ),
  },
  {
    id: 'mellat',
    title: 'درگاه به‌پرداخت ملت',
    subtitle: 'به‌پرداخت ملت (رتبه نخست شاپرک)',
    text: 'بالاترین سرعت تأیید تراکنش در شبکه بانکی کشور',
    logo: (
      <svg viewBox="0 0 40 40" className="w-10 h-10 shrink-0 drop-shadow-xs" fill="none">
        <rect width="40" height="40" rx="10" fill="#C9182B" />
        <rect x="9" y="9" width="22" height="22" rx="4" fill="#930E1C" transform="rotate(45 20 20)" />
        <rect x="12" y="12" width="16" height="16" rx="3" fill="#D32535" transform="rotate(45 20 20)" />
        <circle cx="20" cy="20" r="4.5" fill="#FFFFFF" />
        <circle cx="20" cy="20" r="2.2" fill="#930E1C" />
      </svg>
    ),
  },
  {
    id: 'shetab',
    title: 'درگاه جامع شاپرک / شتاب',
    subtitle: 'کلیه کارت‌های عضو شتاب کشور',
    text: 'پرداخت امن مستقیم با تمام کارت‌های بانکی عضو شتاب',
    logo: (
      <svg viewBox="0 0 40 40" className="w-10 h-10 shrink-0 drop-shadow-xs" fill="none">
        <rect width="40" height="40" rx="10" fill="#0A5A55" />
        <path
          d="M11 17C12.5 13 16 11 20 11C24 11 27.5 13 29 17L25 17C23.8 14.5 22 13.5 20 13.5C17.5 13.5 15.5 14.8 14.5 17L11 17Z"
          fill="#2DD4BF"
        />
        <path
          d="M29 23C27.5 27 24 29 20 29C16 29 12.5 27 11 23L15 23C16.2 25.5 18 26.5 20 26.5C22.5 26.5 24.5 25.2 25.5 23L29 23Z"
          fill="#F5BA31"
        />
        <polygon points="31,17 26,13 26,21" fill="#2DD4BF" />
        <polygon points="9,23 14,19 14,27" fill="#F5BA31" />
      </svg>
    ),
  },
]

const CHECK = (
  <svg className="w-4 h-4 text-[#4F7359]" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 24 24">
    <polyline points="20 6 9 17 4 12"></polyline>
  </svg>
)

function formatPostal(code: string) {
  const c = toEn(code)
  return toFa(c.length === 10 ? `${c.slice(0, 5)}-${c.slice(5)}` : c)
}

/** «/checkout/payment» — ui/svg (step 3). Demo only: no payment gateway is contacted. */
export function PaymentPage() {
  const { cart, totals, checkout, updateCheckout, clearCart } = useShop()
  const { addOrder } = useAccount()
  const navigate = useNavigate()
  const [stage, setStage] = useState<'idle' | 'processing'>('idle')
  const [termsError, setTermsError] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  if (cart.length === 0 && stage === 'idle') return <Navigate to="/cart" replace />
  if (!isCheckoutComplete(checkout)) return <Navigate to="/checkout/shipping" replace />

  const onPay = () => {
    if (!checkout.agreed) {
      setTermsError(true)
      return
    }
    setStage('processing')
    timer.current = window.setTimeout(() => {
      const order = buildOrder(cart, totals, checkout)
      addOrder(order)
      clearCart()
      navigate(`/payment/success?order=${order.id}`, { replace: true })
    }, 1200)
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
                  <strong className="text-text-espresso font-semibold text-[14px]">{checkout.recipient}</strong>
                  <span className="block text-[12px] mt-0.5 font-medium text-right" dir="ltr">{formatPhoneSpaced(toEn(checkout.phone))}</span>
                </div>
                <div className="bg-surface-secondary rounded-xl p-3 border border-border-warm/60">
                  <span className="block text-[11px] text-text-muted/80 mb-0.5">روش ارسال:</span>
                  <strong className="text-text-espresso font-semibold text-[14px]">{NEW_ORDER_SHIPPING_METHOD}</strong>
                  <span className="block text-[12px] text-stock-in font-medium mt-0.5">
                    {totals.freeShipping ? 'رایگان' : `${formatPrice(totals.shipping)} تومان`} • {deliveryLabel(checkout)}
                  </span>
                </div>
                <div className="bg-surface-secondary rounded-xl p-3 border border-border-warm/60 min-w-0">
                  <span className="block text-[11px] text-text-muted/80 mb-0.5">آدرس تحویل:</span>
                  <p className="text-text-espresso font-medium leading-relaxed truncate" title={fullAddress(checkout)}>
                    {fullAddress(checkout)}
                  </p>
                  <span className="block text-[11px] text-text-muted mt-0.5">کد پستی: {formatPostal(checkout.postalCode)}</span>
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
                    <h2 className="text-[18px] font-bold text-text-espresso">انتخاب روش پرداخت</h2>
                  </div>
                  <p className="text-[13px] text-text-muted mt-1">کلیه کارت‌های بانکی عضو شبکه شتاب پشتیبانی می‌شوند</p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {BANKS.map((b) => {
                  const on = checkout.paymentMethod === b.id
                  return (
                    <label
                      key={b.id}
                      className={cx(
                        'group relative flex items-center justify-between p-4 rounded-xl cursor-pointer transition-all duration-200',
                        on ? 'border-2 border-primary bg-brand-terracotta-light' : 'border border-border-warm bg-surface-card hover:bg-surface-secondary',
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          checked={on}
                          onChange={() => updateCheckout({ paymentMethod: b.id })}
                          className="w-4 h-4 text-primary accent-primary cursor-pointer"
                          name="bank_gateway"
                          type="radio"
                          value={b.id}
                        />
                        <div className="flex flex-col">
                          {b.recommended ? (
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-[14px] text-text-espresso">{b.title}</span>
                              <span className="text-[10px] font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded-full">پیشنهادی</span>
                            </div>
                          ) : (
                            <span className="font-semibold text-[14px] text-text-espresso">{b.title}</span>
                          )}
                          <span className="text-[12px] text-text-muted mt-0.5">{b.text}</span>
                        </div>
                      </div>
                      <div className="flex items-center justify-center shrink-0">
                        {b.logo}
                      </div>
                    </label>
                  )
                })}
              </div>
              <div className="mt-5 pt-3.5 border-t border-border-warm/70 flex items-center gap-2 text-[12px] text-text-muted">
                <svg className="w-4 h-4 text-stock-in shrink-0" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                  <path d="m9 12 2 2 4-4"></path>
                </svg>
                <span>تمامی تراکنش‌ها در بستر رمزنگاری شاپرک انجام شده و اطلاعات کارت شما ذخیره نمی‌گردد.</span>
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
                <span className="text-[12px] bg-surface-container text-text-muted px-2.5 py-0.5 rounded-full font-semibold border border-border-warm/80">{toFa(totals.count)} کالا</span>
              </div>
              <div className="flex flex-col gap-2.5 text-[14px] py-1 border-b border-border-warm">
                <div className="flex items-center justify-between text-text-muted">
                  <span>قیمت کالاها ({toFa(totals.count)} قلم)</span>
                  <span className="font-medium text-text-espresso">{formatPrice(totals.subtotal)} تومان</span>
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
                  <span className="font-bold">{formatPrice(totals.discount + totals.promo)}- تومان</span>
                </div>
                <div className="flex items-center justify-between text-text-muted">
                  <span>هزینه ارسال</span>
                  {totals.freeShipping ? (
                    <span className="font-semibold text-stock-in bg-stock-in/10 px-2 py-0.5 rounded text-[12px]">رایگان (سفارش بالای ۸۰۰ ت)</span>
                  ) : (
                    <span className="font-medium text-text-espresso">{formatPrice(totals.shipping)} تومان</span>
                  )}
                </div>
              </div>
              <div className="flex items-baseline justify-between pt-1">
                <span className="text-[14px] font-medium text-text-muted">مبلغ نهایی قابل پرداخت:</span>
                <div className="flex items-baseline gap-1">
                  <span className="text-[24px] font-bold text-primary tracking-tight">{formatPrice(totals.total)}</span>
                  <span className="text-[13px] text-text-espresso font-medium">تومان</span>
                </div>
              </div>
              <div className="pt-1">
                <label className="flex items-start gap-2 cursor-pointer text-[12px] text-text-muted leading-relaxed">
                  <input
                    checked={checkout.agreed}
                    onChange={(e) => {
                      updateCheckout({ agreed: e.target.checked })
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
              <div className="flex flex-col gap-2 pt-1">
                <button
                  className="w-full h-12 bg-primary hover:bg-accent-terracotta-deep text-on-primary rounded-full text-[15px] font-semibold flex items-center justify-center gap-2 shadow-md shadow-primary/20 transition-all duration-200 active:scale-[0.99] disabled:opacity-90"
                  type="button"
                  disabled={stage === 'processing'}
                  onClick={onPay}
                >
                  {stage === 'processing' ? (
                    <>
                      <svg className="w-4 h-4 animate-spin text-current" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
                        <path d="M21 12a9 9 0 1 1-6.219-8.56"></path>
                      </svg>
                      <span>در حال ثبت سفارش (پرداخت نمایشی)...</span>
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
