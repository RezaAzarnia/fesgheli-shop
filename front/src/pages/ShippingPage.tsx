import { Fragment, useMemo, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { Icon } from '../components/common/Icon'
import { useAccount } from '../context/account'
import { useShop, type CheckoutInfo } from '../context/shop'
import { DELIVERY_SLOTS, validateCheckout } from '../lib/checkout'
import { upcomingDeliveryDays } from '../lib/dates'
import { cx, formatPrice, toEn, toFa } from '../lib/format'

const PROVINCES = ['تهران', 'اصفهان', 'خراسان رضوی', 'فارس', 'مازندران']
const CITIES: Record<string, string[]> = {
  تهران: ['تهران', 'تجریش', 'ری', 'اسلامشهر'],
  اصفهان: ['اصفهان', 'کاشان', 'نجف‌آباد'],
  'خراسان رضوی': ['مشهد', 'نیشابور', 'سبزوار'],
  فارس: ['شیراز', 'مرودشت', 'کازرون'],
  مازندران: ['ساری', 'بابل', 'آمل'],
}

const INPUT = 'w-full bg-surface-container-low border border-brand-border rounded-xl py-2.5 px-3.5 pl-10 text-sm text-brand-dark focus:border-brand-terracotta focus:ring-1 focus:ring-brand-terracotta'
const INVALID = '!border-rose-400'

const TRUCK = (
  <>
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z"></path>
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.75"
      d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h2"
    ></path>
  </>
)

const SLOT_ICONS = [
  <Fragment key="morning">
    <circle cx="12" cy="12" r="4" strokeWidth="1.75"></circle>
    <path strokeLinecap="round" strokeWidth="1.75" d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path>
  </Fragment>,
  <circle key="noon" cx="12" cy="12" r="5" strokeWidth="1.75"></circle>,
  <path
    key="afternoon"
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeWidth="1.75"
    d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
  ></path>,
  <path key="night" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"></path>,
]

/** «/checkout/shipping» — ui/v3_2 (step 2). */
export function ShippingPage() {
  const { cart, totals, checkout, updateCheckout, promoCode, applyPromo } = useShop()
  const { addresses } = useAccount()
  const navigate = useNavigate()
  const days = useMemo(() => upcomingDeliveryDays(4), [])
  const [pickerOpen, setPickerOpen] = useState(false)
  const [code, setCode] = useState(promoCode ?? '')
  const [codeState, setCodeState] = useState<'idle' | 'ok' | 'bad'>(promoCode ? 'ok' : 'idle')
  const [showErrors, setShowErrors] = useState(false)

  if (cart.length === 0) return <Navigate to="/cart" replace />

  const errors = validateCheckout(checkout)
  const hasErrors = Object.values(errors).some(Boolean)
  const set = (patch: Partial<CheckoutInfo>) => updateCheckout({ ...patch, addressId: patch.addressId ?? null })

  const chooseAddress = (id: string) => {
    const a = addresses.find((x) => x.id === id)
    if (!a) return
    updateCheckout({ addressId: a.id, recipient: a.recipient, phone: a.phone, province: a.province, city: a.city, street: a.street, postalCode: a.postalCode })
    setPickerOpen(false)
  }

  const onContinue = () => {
    if (hasErrors || !checkout.agreed) {
      setShowErrors(true)
      return
    }
    navigate('/checkout/payment')
  }

  const onApply = () => {
    if (code.trim().length < 2) return
    setCodeState(applyPromo(code) ? 'ok' : 'bad')
  }

  const cities = CITIES[checkout.province] ?? [checkout.city]

  return (
    <main className="theme-shipping tw-forms max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-12 w-full">
      {/* Stepper */}
      <div className="mb-10 max-w-3xl mx-auto">
        <div className="relative flex items-center justify-between">
          <div className="absolute left-10 right-10 top-1/2 -translate-y-1/2 h-[2px] bg-brand-border -z-0"></div>
          <div className="absolute right-10 top-1/2 -translate-y-1/2 h-[2px] w-1/2 bg-brand-terracotta -z-0"></div>
          <Link className="relative z-10 flex flex-col items-center group" to="/cart">
            <div className="w-10 h-10 rounded-full bg-brand-sage text-white flex items-center justify-center text-sm font-bold shadow-md shadow-brand-sage/20 transition-transform group-hover:scale-105">
              <Icon name="check" className="text-xl" />
            </div>
            <span className="mt-2 text-xs sm:text-sm font-semibold text-brand-sage">۱. سبد خرید</span>
          </Link>
          <div className="relative z-10 flex flex-col items-center">
            <div className="w-11 h-11 rounded-full bg-brand-terracotta text-white flex items-center justify-center text-sm font-bold shadow-lg shadow-brand-terracotta/30 ring-4 ring-brand-terracotta-light">
              <Icon name="local_shipping" className="text-2xl" />
            </div>
            <span className="mt-2 text-xs sm:text-sm font-bold text-brand-terracotta">۲. مشخصات و ارسال</span>
          </div>
          <div className="relative z-10 flex flex-col items-center opacity-60">
            <div className="w-10 h-10 rounded-full bg-brand-sand text-brand-muted flex items-center justify-center text-sm font-bold border border-brand-border">
              <Icon name="credit_card" className="text-xl" />
            </div>
            <span className="mt-2 text-xs sm:text-sm font-medium text-brand-muted">۳. پرداخت نهایی</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-7 space-y-6">
          {/* SECTION A: Recipient & Address */}
          <div className="bg-brand-card border border-brand-border rounded-3xl p-6 sm:p-7 shadow-sm">
            <div className="flex items-center justify-between gap-3 pb-5 border-b border-brand-border/60 mb-6 relative">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-brand-terracotta-light text-brand-terracotta flex items-center justify-center shrink-0">
                  <Icon name="location_on" className="text-xl" />
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-brand-dark">مشخصات گیرنده و نشانی پستی</h2>
              </div>
              <button
                className="text-xs font-semibold text-brand-terracotta hover:text-brand-terracotta-hover flex items-center gap-1 transition-colors shrink-0"
                type="button"
                aria-expanded={pickerOpen}
                onClick={() => setPickerOpen((o) => !o)}
              >
                <Icon name="history" className="text-base" />
                انتخاب از آدرس‌های قبلی
              </button>
              {pickerOpen && (
                <div className="absolute left-0 top-full mt-2 z-20 w-full sm:w-80 bg-brand-card border border-brand-border rounded-2xl shadow-lg p-2 space-y-1">
                  {addresses.length === 0 && <p className="text-xs text-brand-muted p-2">آدرسی ثبت نشده است.</p>}
                  {addresses.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => chooseAddress(a.id)}
                      className={cx(
                        'w-full text-right p-3 rounded-xl border transition-colors',
                        checkout.addressId === a.id ? 'border-brand-terracotta bg-brand-terracotta-light' : 'border-transparent hover:bg-surface-container',
                      )}
                    >
                      <span className="block text-xs font-bold text-brand-dark">{a.title}</span>
                      <span className="block text-[11px] text-brand-muted mt-0.5 truncate">{a.street}</span>
                    </button>
                  ))}
                  <Link to="/account/addresses" className="block text-center text-[11px] font-semibold text-brand-terracotta p-2 hover:underline">
                    مدیریت آدرس‌ها
                  </Link>
                </div>
              )}
            </div>

            <form className="space-y-4" onSubmit={(e) => e.preventDefault()}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-brand-dark mb-1.5" htmlFor="full_name">
                    نام و نام خانوادگی تحویل‌گیرنده <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <input className={cx(INPUT, showErrors && errors.recipient && INVALID)} id="full_name" type="text" value={checkout.recipient} onChange={(e) => set({ recipient: e.target.value })} />
                    <Icon name="badge" className="absolute left-3 top-2.5 text-brand-muted text-lg pointer-events-none" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-brand-dark mb-1.5" htmlFor="phone">
                    شماره همراه گیرنده <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <input
                      className={cx(INPUT, 'text-right', showErrors && errors.phone && INVALID)}
                      dir="ltr"
                      id="phone"
                      type="tel"
                      inputMode="numeric"
                      value={checkout.phone}
                      onChange={(e) => set({ phone: toEn(e.target.value) })}
                    />
                    <Icon name="call" className="absolute left-3 top-2.5 text-brand-muted text-lg pointer-events-none" />
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-brand-dark mb-1.5" htmlFor="province">
                    استان <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <select className={INPUT} id="province" value={checkout.province} onChange={(e) => set({ province: e.target.value, city: (CITIES[e.target.value] ?? [''])[0] })}>
                      {PROVINCES.map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-brand-dark mb-1.5" htmlFor="city">
                    شهر <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <select className={INPUT} id="city" value={checkout.city} onChange={(e) => set({ city: e.target.value })}>
                      {cities.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-brand-dark mb-1.5" htmlFor="address">
                  نشانی دقیق پستی (شامل خیابان، کوچه، پلاک و واحد) <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <input className={cx(INPUT, showErrors && errors.street && INVALID)} id="address" type="text" value={checkout.street} onChange={(e) => set({ street: e.target.value })} />
                  <Icon name="home_pin" className="absolute left-3 top-2.5 text-brand-muted text-lg pointer-events-none" />
                </div>
              </div>

              {/* Map (illustrative only — no map provider is connected yet) */}
              <div className="pt-2">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-brand-dark flex items-center gap-1.5">
                    <Icon name="pin_drop" className="text-base text-brand-terracotta" />
                    تعیین موقعیت دقیق روی نقشه
                  </span>
                  <span className="text-[11px] text-brand-muted">جهت تحویل سریع‌تر و بدون خطا توسط سفیر</span>
                </div>
                <div className="border border-brand-border rounded-2xl overflow-hidden bg-surface-secondary relative shadow-inner">
                  <div className="p-2.5 bg-brand-card/95 border-b border-brand-border flex flex-wrap gap-2 items-center justify-between z-10 relative">
                    <div className="relative flex-1 min-w-[200px]">
                      <input className="w-full bg-surface-container-low border border-brand-border/80 focus:border-brand-terracotta rounded-lg py-1.5 pr-8 pl-3 text-xs text-brand-dark" placeholder="جستجوی نام محله، خیابان..." type="text" aria-label="جستجوی محله روی نقشه" />
                      <Icon name="search" className="absolute right-2.5 top-2 text-brand-muted text-sm pointer-events-none" />
                    </div>
                    <button className="inline-flex items-center gap-1.5 bg-brand-sand hover:bg-brand-border/60 text-brand-dark px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors" type="button">
                      <Icon name="my_location" className="text-sm text-brand-terracotta" />
                      <span>ثبت موقعیت فعلی من</span>
                    </button>
                  </div>
                  <div className="h-48 w-full map-pattern relative flex items-center justify-center overflow-hidden">
                    <div className="absolute inset-0 opacity-20 pointer-events-none">
                      <div className="w-full h-2 bg-brand-border transform -rotate-12 translate-y-16"></div>
                      <div className="w-full h-3 bg-brand-border transform rotate-6 translate-y-32"></div>
                      <div className="w-2 h-full bg-brand-border transform rotate-45 translate-x-32"></div>
                    </div>
                    <div className="absolute top-4 right-10 bg-emerald-100/80 text-emerald-800 text-[10px] font-medium px-2 py-0.5 rounded-md border border-emerald-200">بوستان گفتگو</div>
                    <div className="relative z-10 flex flex-col items-center">
                      <div className="w-9 h-9 rounded-full bg-brand-terracotta text-white flex items-center justify-center shadow-lg shadow-brand-terracotta/40 animate-bounce">
                        <Icon name="location_on" fill className="text-xl" />
                      </div>
                      <div className="w-3 h-1 bg-brand-dark/20 rounded-full blur-[1px]"></div>
                    </div>
                    <div className="absolute bottom-3 left-3 bg-brand-card/95 rounded-lg border border-brand-border/80 shadow-sm flex flex-col">
                      <button className="p-1 hover:bg-brand-sand text-brand-dark border-b border-brand-border/60" title="بزرگ‌نمایی" type="button">
                        <Icon name="add" className="text-sm" />
                      </button>
                      <button className="p-1 hover:bg-brand-sand text-brand-dark" title="کوچک‌نمایی" type="button">
                        <Icon name="remove" className="text-sm" />
                      </button>
                    </div>
                    <div className="absolute bottom-3 right-3 bg-white/95 border border-brand-border px-3 py-1 rounded-full text-[11px] text-brand-dark shadow-sm flex items-center gap-1.5 max-w-[60%]">
                      <span className="w-2 h-2 rounded-full bg-brand-sage animate-ping shrink-0"></span>
                      <span className="truncate">
                        موقعیت انتخابی: {checkout.city}، {checkout.street.split('،').slice(0, 2).join('،')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-brand-dark mb-1.5" htmlFor="postal_code">
                    کد پستی ده‌رقمی (بدون خط تیره) <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <input
                      className={cx(INPUT, 'text-right', showErrors && errors.postalCode && INVALID)}
                      dir="ltr"
                      id="postal_code"
                      type="text"
                      inputMode="numeric"
                      maxLength={10}
                      value={checkout.postalCode}
                      onChange={(e) => set({ postalCode: toEn(e.target.value).replace(/\D/g, '') })}
                    />
                    <Icon name="markunread_mailbox" className="absolute left-3 top-2.5 text-brand-muted text-lg pointer-events-none" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-brand-dark mb-1.5" htmlFor="neighborhood">محله یا پلاک همسایه (اختیاری)</label>
                  <div className="relative">
                    <input className={INPUT} id="neighborhood" type="text" value={checkout.neighborhood} placeholder="روبروی داروخانه مهر" onChange={(e) => updateCheckout({ neighborhood: e.target.value })} />
                    <Icon name="explore" className="absolute left-3 top-2.5 text-brand-muted text-lg pointer-events-none" />
                  </div>
                </div>
              </div>
            </form>
          </div>

          {/* SECTION B: Shipping Methods & Delivery Slots */}
          <div className="bg-brand-card border border-brand-border rounded-3xl p-6 sm:p-7 shadow-sm">
            <div className="pb-4 border-b border-brand-border/60 mb-5">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-brand-terracotta-light text-brand-terracotta flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5 text-brand-terracotta" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    {TRUCK}
                  </svg>
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-brand-dark">شیوه و زمان ارسال سفارش</h2>
                  <p className="text-xs text-brand-muted mt-0.5">کلیه مرسولات با پوشش محافظ رطوبت و گواهی سلامت پارچه بسته‌بندی می‌شوند.</p>
                </div>
              </div>
            </div>
            <div className="relative border-2 border-brand-terracotta bg-brand-terracotta-light rounded-2xl p-4 shadow-sm flex items-center justify-between mb-6 transition-all">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-brand-terracotta text-white flex items-center justify-center shadow-sm flex-shrink-0">
                  <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    {TRUCK}
                  </svg>
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm text-brand-dark">ارسال عادی با بسته‌بندی محافظ الیاف</span>
                    <span className="bg-brand-terracotta/10 text-brand-terracotta text-[11px] font-semibold px-2.5 py-0.5 rounded-full">سفیر اختصاصی و پست پیشتاز</span>
                  </div>
                  <p className="text-xs text-brand-muted mt-1 flex items-center gap-1.5">
                    <svg className="w-3.5 h-3.5 text-brand-sage flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                      <path
                        fillRule="evenodd"
                        d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                        clipRule="evenodd"
                      ></path>
                    </svg>
                    تحویل در روز و بازه انتخابی شما در آدرس ثبت‌شده
                  </p>
                </div>
              </div>
              <div className="text-left font-bold text-brand-dark text-sm whitespace-nowrap mr-2">
                {totals.freeShipping ? (
                  'رایگان'
                ) : (
                  <>
                    {formatPrice(totals.shipping)} <span className="text-xs font-normal text-brand-muted">تومان</span>
                  </>
                )}
              </div>
            </div>
            <div className="mb-5">
              <span className="block text-xs font-bold text-brand-dark mb-2.5 flex items-center gap-1.5">
                <svg className="w-4 h-4 text-brand-terracotta" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"></path>
                </svg>
                انتخاب روز تحویل:
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5" role="radiogroup" aria-label="روز تحویل">
                {days.map((d, i) =>
                  i === checkout.dayIndex ? (
                    <button
                      key={d.label}
                      type="button"
                      role="radio"
                      aria-checked
                      className="py-2.5 px-3 rounded-2xl border-2 border-brand-terracotta bg-brand-terracotta-light text-center shadow-sm relative group cursor-pointer text-right flex flex-col justify-center items-center"
                    >
                      <span className="text-[11px] font-semibold text-brand-terracotta">{d.weekday}</span>
                      <span className="text-sm font-extrabold text-brand-dark mt-0.5">{d.date}</span>
                      <span className={cx('mt-1 text-[10px] px-2 py-0.5 rounded-full font-medium', i === 0 ? 'bg-brand-terracotta text-white' : 'text-brand-terracotta')}>{i === 0 ? 'سریع‌ترین' : 'عادی'}</span>
                    </button>
                  ) : (
                    <button
                      key={d.label}
                      type="button"
                      role="radio"
                      aria-checked={false}
                      onClick={() => updateCheckout({ dayIndex: i })}
                      className="py-2.5 px-3 rounded-2xl border border-brand-border bg-surface-container-low hover:bg-brand-card hover:border-brand-terracotta/50 text-center transition-all cursor-pointer flex flex-col justify-center items-center"
                    >
                      <span className="text-[11px] font-medium text-brand-muted">{d.weekday}</span>
                      <span className="text-sm font-bold text-brand-dark mt-0.5">{d.date}</span>
                      <span className="mt-1 text-[10px] text-brand-muted/70 px-2 py-0.5">{i === 0 ? 'سریع‌ترین' : 'عادی'}</span>
                    </button>
                  ),
                )}
              </div>
            </div>
            <div className="pt-4 border-t border-brand-border/60 mb-5">
              <span className="block text-xs font-bold text-brand-dark mb-2.5 flex items-center gap-1.5">
                <svg className="w-4 h-4 text-brand-terracotta" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="9" strokeWidth="1.75"></circle>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M12 7v5l3 3"></path>
                </svg>
                بازه زمانی تحویل:
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5" role="radiogroup" aria-label="بازه زمانی تحویل">
                {DELIVERY_SLOTS.map((slot, i) => {
                  const on = i === checkout.slotIndex
                  return (
                    <button
                      key={slot}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => updateCheckout({ slotIndex: i })}
                      className={
                        on
                          ? 'py-2 px-3 rounded-xl border-2 border-brand-terracotta bg-brand-terracotta text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm shadow-brand-terracotta/20 cursor-pointer'
                          : 'py-2 px-3 rounded-xl border border-brand-border bg-surface-container-low hover:bg-brand-sand text-brand-dark font-medium text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer'
                      }
                    >
                      <svg className={cx('w-4 h-4', on ? 'text-white' : 'text-brand-muted')} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        {SLOT_ICONS[i]}
                      </svg>
                      <span>{slot}</span>
                    </button>
                  )
                })}
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-brand-dark mb-1.5 flex items-center gap-1.5" htmlFor="courier_note">
                <svg className="w-3.5 h-3.5 text-brand-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.75"
                    d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                  ></path>
                </svg>
                یادداشت برای سفیر ارسال (اختیاری):
              </label>
              <input
                className="w-full bg-surface-container-low border border-brand-border rounded-xl py-2.5 px-3 text-xs text-brand-dark placeholder:text-brand-muted/70 focus:border-brand-terracotta focus:ring-1 focus:ring-brand-terracotta transition-colors"
                id="courier_note"
                placeholder="مثال: لطفاً قبل از حرکت هماهنگ شود یا زنگ واحد ۳ خراب است."
                type="text"
                value={checkout.courierNote}
                onChange={(e) => updateCheckout({ courierNote: e.target.value })}
              />
            </div>
          </div>
        </section>

        {/* Invoice summary */}
        <aside className="lg:col-span-5 lg:sticky top-24 space-y-4">
          <div className="bg-brand-card border border-brand-border rounded-3xl p-6 shadow-sm">
            <div className="flex items-center justify-between pb-4 border-b border-brand-border/60">
              <div className="flex items-center gap-2">
                <Icon name="receipt_long" className="text-brand-terracotta" />
                <h3 className="font-bold text-base text-brand-dark">خلاصه فاکتور سفارش</h3>
              </div>
              <span className="text-xs bg-brand-sand text-brand-terracotta font-bold px-2.5 py-1 rounded-full">{toFa(totals.count)} کالا</span>
            </div>
            <div className="pt-4">
              <label className="block text-xs font-semibold text-brand-dark mb-1.5" htmlFor="promo">کد تخفیف یا کارت هدیه</label>
              <div className="flex gap-2">
                <input
                  id="promo"
                  className="flex-1 min-w-0 bg-surface-container-low border border-brand-border rounded-xl py-2 px-3 text-xs text-brand-dark uppercase placeholder:text-brand-muted/70 focus:border-brand-terracotta focus:ring-1 focus:ring-brand-terracotta"
                  placeholder="مثال: NOOR1403"
                  type="text"
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value)
                    setCodeState('idle')
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && onApply()}
                />
                <button className="bg-brand-sand hover:bg-brand-border/70 text-brand-dark font-bold text-xs px-4 py-2 rounded-xl transition-colors" type="button" onClick={onApply}>
                  اعمال
                </button>
              </div>
              {codeState === 'ok' && <p className="text-[11px] text-brand-sage mt-1.5 font-medium">کد تخفیف ۵۰,۰۰۰ تومانی اعمال شد.</p>}
              {codeState === 'bad' && <p className="text-[11px] text-rose-700 mt-1.5 font-medium">این کد تخفیف معتبر نیست.</p>}
            </div>
            <div className="mt-4 space-y-2.5 text-xs pt-4 border-t border-brand-border/60">
              <div className="flex justify-between items-center text-brand-muted">
                <span>قیمت کالاها ({toFa(totals.count)} قلم):</span>
                <span className="font-bold text-brand-dark text-sm">{formatPrice(totals.subtotal)} تومان</span>
              </div>
              <div className="flex justify-between items-center text-rose-700">
                <span>سود شما از تخفیف:</span>
                <span className="font-bold text-sm">{formatPrice(totals.discount + totals.promo)}- تومان</span>
              </div>
              <div className="flex justify-between items-center text-brand-muted">
                <span>هزینه ارسال استاندارد:</span>
                <span className="font-bold text-brand-dark text-sm">{totals.freeShipping ? 'رایگان' : `${formatPrice(totals.shipping)} تومان`}</span>
              </div>
              <div className="pt-3.5 mt-3 border-t-2 border-dashed border-brand-border/80 flex justify-between items-baseline">
                <span className="font-extrabold text-sm text-brand-dark">مبلغ نهایی و قابل پرداخت:</span>
                <div className="text-right">
                  <span className="font-black text-2xl text-brand-terracotta">{formatPrice(totals.total)}</span> <span className="text-xs font-medium text-brand-muted mr-1">تومان</span>
                </div>
              </div>
            </div>
            <div className="mt-4 pt-3.5 border-t border-brand-border/40">
              <label className="flex items-start gap-2 text-xs text-brand-muted cursor-pointer">
                <input
                  checked={checkout.agreed}
                  onChange={(e) => updateCheckout({ agreed: e.target.checked })}
                  className="mt-0.5 rounded text-brand-terracotta focus:ring-brand-terracotta border-brand-border bg-white"
                  type="checkbox"
                />
                <span>
                  با ثبت این سفارش،{' '}
                  <Link className="text-brand-terracotta underline" to="/contact">
                    قوانین و ضمانت ۷ روزه فسقلی
                  </Link>{' '}
                  را می‌پذیرم.
                </span>
              </label>
            </div>
            <div className="mt-5">
              <button
                className="w-full bg-brand-terracotta hover:bg-brand-terracotta-hover active:scale-[0.99] text-white py-3.5 px-6 rounded-2xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg shadow-brand-terracotta/25 transition-all duration-200"
                type="button"
                onClick={onContinue}
              >
                <span>ادامه به پرداخت نهایی</span>
                <Icon name="arrow_back" className="text-xl" />
              </button>
              {showErrors && (hasErrors || !checkout.agreed) && (
                <p className="text-[11px] text-rose-700 mt-2 text-center font-medium" role="alert">
                  {hasErrors ? 'لطفاً فیلدهای ستاره‌دار را کامل و صحیح وارد کنید (موبایل ۱۱ رقمی و کد پستی ۱۰ رقمی).' : 'برای ادامه، پذیرش قوانین لازم است.'}
                </p>
              )}
            </div>
            <div className="mt-4 pt-3 flex items-center justify-around text-[11px] text-brand-muted border-t border-brand-border/50">
              <span className="flex items-center gap-1">
                <Icon name="verified_user" className="text-sm text-brand-sage" />
                ضمانت بازگشت ۷ روزه
              </span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Icon name="spa" className="text-sm text-brand-sage" />
                الیاف ۱۰۰٪ ارگانیک
              </span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Icon name="support_agent" className="text-sm text-brand-sage" />
                پشتیبانی تلفنی
              </span>
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-surface-secondary border border-brand-border text-xs text-brand-muted flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Icon name="help_outline" className="text-brand-terracotta text-lg" />
              <span>سوالی درباره سایزبندی یا الیاف لباس دارید؟</span>
            </div>
            <Link className="font-bold text-brand-terracotta hover:underline shrink-0" to="/contact">تماس با مشاور</Link>
          </div>
        </aside>
      </div>

      {/* Order items */}
      <section className="mt-10 bg-brand-card border border-brand-border rounded-3xl shadow-sm p-6 sm:p-7">
        <div className="flex items-center justify-between pb-4 border-b border-brand-border/60 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand-terracotta-light text-brand-terracotta flex items-center justify-center">
              <svg className="w-5 h-5 text-brand-terracotta" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"></path>
              </svg>
            </div>
            <div>
              <h3 className="text-base font-bold text-brand-dark">اقلام سفارش ({toFa(totals.count)} محصول)</h3>
              <p className="text-xs text-brand-muted mt-0.5">مشخصات رنگ، سایز و تعداد اقلام خریداری شده</p>
            </div>
          </div>
          <Link className="text-xs font-semibold text-brand-terracotta hover:text-brand-terracotta-hover hover:underline inline-flex items-center gap-1.5 transition-colors" to="/cart">
            <span>ویرایش در سبد خرید</span>
            <svg className="w-4 h-4 text-brand-terracotta" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7"></path>
            </svg>
          </Link>
        </div>
        <div className="flex flex-wrap items-start justify-start gap-4">
          {cart.map((row) => (
            <div key={row.id} className="w-full sm:w-[190px] bg-brand-card border border-brand-border rounded-xl p-3 flex flex-col justify-between shadow-none">
              <div>
                <div className="w-full h-[125px] rounded-xl overflow-hidden bg-surface-container-low">
                  <img alt={row.product.name} className="w-full h-full object-cover" src={row.product.image} />
                </div>
                <h4 className="font-bold text-[14px] text-brand-dark leading-snug line-clamp-2 min-h-[38px] mt-2" title={row.product.name}>
                  {row.product.name}
                </h4>
                <p className="text-[12px] text-brand-muted mt-1 truncate">
                  سایز: {row.size} · {row.color}
                </p>
              </div>
              <div className="pt-2.5 mt-2.5 border-t border-brand-border/50 flex items-center justify-between">
                <span className="bg-surface-container-low border border-brand-border/60 px-2 py-0.5 rounded text-[11px] text-brand-dark font-medium">تعداد: {toFa(row.qty)}</span>
                <span className="font-bold text-brand-terracotta text-[15px]">
                  {formatPrice(row.product.price * row.qty)} <span className="text-[11px] font-normal text-brand-muted">تومان</span>
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  )
}
