import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { QuietPage } from '../components/account/SignedIn'
import { Icon } from '../components/common/Icon'
import { ServerAwayPage } from '../components/common/ServerAway'
import { NeshanLocationPicker } from '../components/map/NeshanLocationPicker'
import { useAccount, useMine, type Mine } from '../context/account'
import { useShop } from '../context/shop'
import { fullName } from '../lib/account'
import { toman } from '../lib/catalog'
import { CITIES, keepChoice, PROVINCES, provinceOf, readChoice, validateDestination, type Destination } from '../lib/checkout'
import { cx, formatPrice, toEn, toFa } from '../lib/format'
import { localPhone } from '../lib/orders'
import { call, explain, type AddressDto, type CheckoutDto } from '../lib/server'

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

const formOf = (a: AddressDto): Destination => ({ recipient: a.recipient, phone: localPhone(a.phone), province: a.province, city: a.city, street: a.street, postalCode: a.postalCode, note: a.note ?? '', lat: a.lat ?? undefined, lng: a.lng ?? undefined })
const samePlace = (a: Destination, b: Destination) => (['recipient', 'phone', 'province', 'city', 'street', 'postalCode', 'lat', 'lng'] as const).every((k) => a[k] === b[k])

/** «/checkout/shipping» — ui/v3_2 (step 2). */
export function ShippingPage() {
  const { mine, mineFailed, loadMine } = useMine()
  const { cart, cartReady, cartStatus, reloadCart } = useShop()
  if (cartStatus === 'away' || (mineFailed && !mine)) return <ServerAwayPage retry={() => { void reloadCart(); void loadMine() }} />
  if (cartStatus === 'asking' || !mine) return <QuietPage />
  if (cart.length === 0 || !cartReady) return <Navigate to="/cart" replace />
  return <ShippingForm addresses={mine.addresses} />
}

function ShippingForm({ addresses }: { addresses: Mine['addresses'] }) {
  const { cart, totals } = useShop()
  const { profile, saveAddress } = useAccount()
  const navigate = useNavigate()
  const [before] = useState(readChoice)
  const [saved, setSaved] = useState<AddressDto | null>(() => addresses.find((a) => a.id === before?.addressId) ?? addresses.find((a) => a.isDefault) ?? null)
  const [form, setForm] = useState<Destination>(() => (saved ? formOf(saved) : { recipient: fullName(profile), phone: profile.phone, province: '', city: '', street: '', postalCode: '', note: '' }))
  const [neighborhood, setNeighborhood] = useState('')
  const [methodId, setMethodId] = useState(before?.methodId ?? '')
  const [terms, setTerms] = useState(before?.terms ?? false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [showErrors, setShowErrors] = useState(false)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  /** The map keeps what was picked on it; another address starts a new one. */
  const [map, setMap] = useState(0)

  // Which ways of sending reach this place, and what they cost for this cart.
  const place = form.province && form.city.trim().length > 1 ? new URLSearchParams({ province: form.province, city: form.city.trim() }).toString() : null
  const [answer, setAnswer] = useState<{ place: string; said: CheckoutDto | null } | null>(null)
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    if (!place) return
    let here = true
    const timer = window.setTimeout(() => {
      call<CheckoutDto>('GET', `/checkout?${place}`).then((said) => here && setAnswer({ place, said }), () => here && setAnswer({ place, said: null }))
    }, 400)
    return () => { here = false; window.clearTimeout(timer) }
  }, [place, turn])
  const known = answer && answer.place === place ? answer : null
  const quote = known?.said ?? null
  const method = quote?.methods.find((m) => m.id === methodId) ?? quote?.methods[0]
  const shipping = method ? toman(method.priceIrr) : null

  const note = [neighborhood.trim(), form.note.trim()].filter(Boolean).join(' — ')
  const errors = validateDestination({ ...form, note })
  const hasErrors = Object.values(errors).some(Boolean)
  const set = (patch: Partial<Destination>) => { setForm((f) => ({ ...f, ...patch })); setProblem('') }
  /** Another town: the point on the map is not there any more. */
  const move = (patch: Partial<Destination>) => { set({ ...patch, lat: undefined, lng: undefined }); setMap((n) => n + 1) }

  const chooseAddress = (a: AddressDto) => { setSaved(a); setForm(formOf(a)); setNeighborhood(''); setMap((n) => n + 1); setPickerOpen(false); setProblem('') }

  const onContinue = async () => {
    if (busy) return
    if (hasErrors || !method || !terms || !quote?.open) return setShowErrors(true)
    setBusy(true)
    setProblem('')
    try {
      const clean: Destination = { ...form, recipient: form.recipient.trim(), phone: toEn(form.phone).replace(/\s/g, ''), city: form.city.trim(), street: form.street.trim(), postalCode: toEn(form.postalCode), note }
      const input = { ...clean, note: note || null, lat: clean.lat ?? null, lng: clean.lng ?? null }
      // An address of the customer is never changed from here, except for the note; anything else becomes a new one.
      const kept = saved && samePlace(formOf(saved), clean) ? saved : null
      const a = kept && (kept.note ?? '') === note ? kept : await saveAddress(kept?.id ?? null, { ...input, title: kept?.title ?? `آدرس ${clean.city}`.slice(0, 40) })
      setSaved(a); setForm(formOf(a)); setNeighborhood('')
      keepChoice({ addressId: a.id, methodId: method.id, terms: true })
      navigate('/checkout/payment')
    } catch (e) { setProblem(explain(e)) } finally { setBusy(false) }
  }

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
                      onClick={() => chooseAddress(a)}
                      className={cx(
                        'w-full text-right p-3 rounded-xl border transition-colors',
                        saved?.id === a.id ? 'border-brand-terracotta bg-brand-terracotta-light' : 'border-transparent hover:bg-surface-container',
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
                    <input className={cx(INPUT, showErrors && errors.recipient && INVALID)} id="full_name" type="text" value={form.recipient} onChange={(e) => set({ recipient: e.target.value })} />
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
                      value={form.phone}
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
                    <select className={cx(INPUT, showErrors && errors.province && INVALID)} id="province" value={form.province} onChange={(e) => move({ province: e.target.value, city: '' })}>
                      <option value="" disabled>انتخاب کنید</option>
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
                    <input className={cx(INPUT, showErrors && errors.city && INVALID)} id="city" type="text" list="cities" maxLength={60} value={form.city} onChange={(e) => move({ city: e.target.value })} />
                    <datalist id="cities">
                      {(CITIES[form.province] ?? []).map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-brand-dark mb-1.5" htmlFor="address">
                  نشانی دقیق پستی (شامل خیابان، کوچه، پلاک و واحد) <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <input className={cx(INPUT, showErrors && errors.street && INVALID)} id="address" type="text" value={form.street} onChange={(e) => set({ street: e.target.value })} />
                  <Icon name="home_pin" className="absolute left-3 top-2.5 text-brand-muted text-lg pointer-events-none" />
                </div>
              </div>

              {/* Real Neshan Location Picker */}
              <div className="pt-1">
                <NeshanLocationPicker
                  heading="موقعیت تحویل روی نقشه"
                  key={map}
                  lat={form.lat}
                  lng={form.lng}
                  initialProvince={form.province || undefined}
                  initialCity={form.city || undefined}
                  address={form.street}
                  onChange={({ lat, lng, province, city, address, neighborhood: near }) => {
                    const known = provinceOf(province)
                    set({ lat, lng, ...(known ? { province: known } : {}), ...(city ? { city } : {}), ...(address ? { street: address } : {}) })
                    if (near) setNeighborhood((n) => n || near)
                  }}
                />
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
                      value={form.postalCode}
                      onChange={(e) => set({ postalCode: toEn(e.target.value).replace(/\D/g, '') })}
                    />
                    <Icon name="markunread_mailbox" className="absolute left-3 top-2.5 text-brand-muted text-lg pointer-events-none" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-brand-dark mb-1.5" htmlFor="neighborhood">محله یا پلاک همسایه (اختیاری)</label>
                  <div className="relative">
                    <input className={INPUT} id="neighborhood" type="text" maxLength={60} value={neighborhood} placeholder="روبروی داروخانه مهر" onChange={(e) => setNeighborhood(e.target.value)} />
                    <Icon name="explore" className="absolute left-3 top-2.5 text-brand-muted text-lg pointer-events-none" />
                  </div>
                </div>
              </div>
            </form>
          </div>

          {/* SECTION B: Shipping Methods */}
          <div className="bg-brand-card border border-brand-border rounded-3xl p-6 sm:p-7 shadow-sm">
            <div className="pb-4 border-b border-brand-border/60 mb-5">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-brand-terracotta-light text-brand-terracotta flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5 text-brand-terracotta" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    {TRUCK}
                  </svg>
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-brand-dark">شیوه ارسال سفارش</h2>
                  <p className="text-xs text-brand-muted mt-0.5">روش ارسال را انتخاب کنید.</p>
                </div>
              </div>
            </div>
            <div className="space-y-3 mb-5" role="radiogroup" aria-label="روش ارسال" aria-busy={place !== null && !known}>
              {!place && <p className="text-xs text-brand-muted">ابتدا استان و شهر را وارد کنید تا روش‌های ارسال و هزینه‌ی آن‌ها نشان داده شود.</p>}
              {place && !known && <p className="text-xs text-brand-muted">در حال محاسبه‌ی هزینه‌ی ارسال...</p>}
              {known && !quote && (
                <p className="text-xs text-rose-700" role="alert">
                  هزینه‌ی ارسال دریافت نشد.{' '}
                  <button className="font-bold underline" type="button" onClick={() => { setAnswer(null); setTurn((n) => n + 1) }}>
                    تلاش دوباره
                  </button>
                </p>
              )}
              {quote && !quote.open && <p className="text-xs text-rose-700" role="alert">ثبت سفارش هنوز باز نشده است.</p>}
              {quote?.open && quote.methods.length === 0 && <p className="text-xs text-rose-700" role="alert">در حال حاضر به این شهر ارسال نداریم.</p>}
              {quote?.methods.map((m) => {
                const on = m.id === method?.id, price = toman(m.priceIrr)
                return (
                  <label
                    key={m.id}
                    className={cx(
                      'relative border-2 rounded-2xl p-4 flex items-center justify-between transition-all cursor-pointer focus-within:ring-2 focus-within:ring-brand-terracotta/40',
                      on ? 'border-brand-terracotta bg-brand-terracotta-light shadow-sm' : 'border-brand-border bg-surface-container-low hover:border-brand-terracotta/50',
                    )}
                  >
                    <input className="sr-only" type="radio" name="shipping_method" value={m.id} checked={on} onChange={() => setMethodId(m.id)} />
                    <div className="flex items-center gap-3.5">
                      <div className={cx('w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0', on ? 'bg-brand-terracotta text-white shadow-sm' : 'bg-brand-sand text-brand-muted')}>
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          {TRUCK}
                        </svg>
                      </div>
                      <div>
                        <span className="font-bold text-sm text-brand-dark">{m.name}</span>
                        {m.note && <p className="text-xs text-brand-muted mt-1">{m.note}</p>}
                        {m.freeOverIrr && price > 0 && <p className="text-xs text-brand-sage mt-1">برای خرید از {formatPrice(toman(m.freeOverIrr))} تومان به بالا رایگان است.</p>}
                      </div>
                    </div>
                    <div className="text-left font-bold text-brand-dark text-sm whitespace-nowrap mr-2">
                      {price === 0 ? 'رایگان' : <>{formatPrice(price)} <span className="text-xs font-normal text-brand-muted">تومان</span></>}
                    </div>
                  </label>
                )
              })}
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
                maxLength={130}
                value={form.note}
                onChange={(e) => set({ note: e.target.value })}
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
            <div className="space-y-2.5 text-xs pt-4">
              <div className="flex justify-between items-center text-brand-muted">
                <span>قیمت کالاها ({toFa(totals.count)} قلم):</span>
                <span className="font-bold text-brand-dark text-sm">{formatPrice(totals.subtotal)} تومان</span>
              </div>
              <div className="flex justify-between items-center text-rose-700">
                <span>سود شما از تخفیف:</span>
                <span className="font-bold text-sm">{formatPrice(totals.discount)}- تومان</span>
              </div>
              <div className="flex justify-between items-center text-brand-muted">
                <span>هزینه ارسال:</span>
                <span className="font-bold text-brand-dark text-sm">{shipping === null ? 'با انتخاب نشانی مشخص می‌شود' : shipping === 0 ? 'رایگان' : `${formatPrice(shipping)} تومان`}</span>
              </div>
              <div className="pt-3.5 mt-3 border-t-2 border-dashed border-brand-border/80 flex justify-between items-baseline">
                <span className="font-extrabold text-sm text-brand-dark">مبلغ نهایی و قابل پرداخت:</span>
                <div className="text-right">
                  <span className="font-black text-2xl text-brand-terracotta">{formatPrice(totals.total + (shipping ?? 0))}</span> <span className="text-xs font-medium text-brand-muted mr-1">تومان</span>
                </div>
              </div>
            </div>
            <div className="mt-4 pt-3.5 border-t border-brand-border/40">
              <label className="flex items-start gap-2 text-xs text-brand-muted cursor-pointer">
                <input
                  checked={terms}
                  onChange={(e) => setTerms(e.target.checked)}
                  className="mt-0.5 rounded text-brand-terracotta focus:ring-brand-terracotta border-brand-border bg-white"
                  type="checkbox"
                />
                <span>
                  با ثبت این سفارش،{' '}
                  <Link className="text-brand-terracotta underline" to="/contact">
                    قوانین فروشگاه فسقلی
                  </Link>{' '}
                  را می‌پذیرم.
                </span>
              </label>
            </div>
            <div className="mt-5">
              <button
                className="w-full bg-brand-terracotta hover:bg-brand-terracotta-hover active:scale-[0.99] text-white py-3.5 px-6 rounded-2xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg shadow-brand-terracotta/25 transition-all duration-200"
                type="button"
                disabled={busy}
                onClick={() => void onContinue()}
              >
                <span>{busy ? 'در حال ثبت نشانی...' : 'ادامه به پرداخت نهایی'}</span>
                <Icon name="arrow_back" className="text-xl" />
              </button>
              {(problem || (showErrors && (hasErrors || !method || !terms || !quote?.open))) && (
                <p className="text-[11px] text-rose-700 mt-2 text-center font-medium" role="alert">
                  {problem ||
                    (errors.note
                      ? 'یادداشت طولانی است؛ آن را کوتاه‌تر کنید.'
                      : hasErrors
                        ? 'لطفاً فیلدهای ستاره‌دار را کامل و صحیح وارد کنید (موبایل ۱۱ رقمی و کد پستی ۱۰ رقمی).'
                        : quote && !quote.open
                          ? 'ثبت سفارش هنوز باز نشده است.'
                          : !method
                            ? 'برای ادامه، روش ارسال را انتخاب کنید.'
                            : 'برای ادامه، پذیرش قوانین لازم است.')}
                </p>
              )}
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
        {/* Compact horizontal checkout carousel on mobile, grid on desktop */}
        <div className="flex overflow-x-auto sm:flex-wrap items-stretch justify-start gap-4 pb-3 sm:pb-0 scrollbar-none snap-x snap-mandatory -mx-2 px-2 sm:mx-0 sm:px-0">
          {cart.map((row) => (
            <div key={row.id} className="w-[170px] sm:w-[190px] shrink-0 snap-start bg-brand-card border border-brand-border rounded-xl p-3 flex flex-col justify-between shadow-none transition-transform hover:-translate-y-0.5">
              <div>
                <div className="w-full h-[120px] rounded-xl overflow-hidden bg-surface-container-low">
                  <img alt={row.product.name} className="w-full h-full object-cover" src={row.product.image} />
                </div>
                <h4 className="font-bold text-[13px] sm:text-[14px] text-brand-dark leading-snug line-clamp-2 min-h-[36px] mt-2" title={row.product.name}>
                  {row.product.name}
                </h4>
                <p className="text-[11px] sm:text-[12px] text-brand-muted mt-1 truncate">
                  سایز: {row.size} · {row.color}
                </p>
              </div>
              <div className="pt-2.5 mt-2.5 border-t border-brand-border/50 flex items-center justify-between">
                <span className="bg-surface-container-low border border-brand-border/60 px-2 py-0.5 rounded text-[11px] text-brand-dark font-medium">تعداد: {toFa(row.qty)}</span>
                <span className="font-bold text-brand-terracotta text-[14px] sm:text-[15px]">
                  {formatPrice(row.product.price * row.qty)} <span className="text-[10px] font-normal text-brand-muted">تومان</span>
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  )
}
