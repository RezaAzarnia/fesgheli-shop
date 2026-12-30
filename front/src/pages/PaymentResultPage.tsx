import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { QuietPage } from '../components/account/SignedIn'
import { Icon } from '../components/common/Icon'
import { ServerAwayPage } from '../components/common/ServerAway'
import { useOrder } from '../hooks/useOrder'
import { goToPay } from '../lib/checkout'
import { formatPrice, toFa } from '../lib/format'
import { orderStatusLabel } from '../lib/orders'
import { call, explain, type PlacedDto } from '../lib/server'
import type { OrderDetails } from '../types'
import { NotFoundPage } from './NotFoundPage'

type View = 'success' | 'failed' | 'open' | 'waiting' | 'review' | 'ended'
function viewOf(o: OrderDetails): View {
  if (o.status === 'cancelled' || o.status === 'expired') return 'ended'
  if (o.status === 'review') return 'review'
  if (o.status !== 'awaiting-payment') return 'success'
  return o.awaiting ? 'waiting' : o.canPay ? (o.payOpen ? 'open' : 'failed') : 'ended'
}
const SAYS: Record<Exclude<View, 'success'>, { badge: string; title: string; text: string; tip: string; state: string }> = {
  failed: { badge: 'وضعیت تراکنش: پرداخت ناموفق', title: 'پرداخت شما ناموفق بود', text: 'متأسفانه پرداخت سفارش شما تکمیل نشد. می‌توانید مجدداً برای پرداخت اقدام کنید.', tip: 'در صورت کسر وجه از حساب، وضعیت تراکنش باید از طریق بانک یا درگاه پرداخت بررسی شود.', state: 'پرداخت ناموفق' },
  open: { badge: 'وضعیت تراکنش: پرداخت‌نشده', title: 'پرداخت این سفارش هنوز انجام نشده است', text: 'سفارش شما ثبت شده و کالاها نگه داشته شده‌اند. می‌توانید پرداخت را ادامه دهید.', tip: 'اگر همین حالا پرداخت کرده‌اید، چند لحظه صبر کنید؛ نتیجه در همین صفحه نشان داده می‌شود.', state: 'پرداخت نشده' },
  waiting: { badge: 'وضعیت تراکنش: در انتظار پاسخ درگاه', title: 'نتیجه‌ی پرداخت هنوز مشخص نیست', text: 'درگاه پرداخت هنوز نتیجه را اعلام نکرده است. سفارش شما ثبت شده و کالاها نگه داشته شده‌اند.', tip: 'اگر مبلغ از حساب شما کم شده است، دوباره پرداخت نکنید. نتیجه را از همین صفحه یا بخش سفارش‌های من ببینید.', state: 'در انتظار پاسخ درگاه' },
  review: { badge: 'وضعیت تراکنش: در حال بررسی', title: 'پرداخت شما در حال بررسی است', text: 'همکاران فروشگاه نتیجه‌ی این پرداخت را بررسی می‌کنند.', tip: 'تا پایان بررسی دوباره پرداخت نکنید.', state: 'در حال بررسی' },
  ended: { badge: 'وضعیت سفارش: پایان‌یافته', title: 'این سفارش پایان یافته است', text: 'این سفارش دیگر قابل پرداخت نیست. برای خرید، کالاها را دوباره به سبد اضافه کنید.', tip: 'اگر مبلغی از حساب شما کم شده است، با فروشگاه تماس بگیرید.', state: 'پرداخت نشده' },
}
/** After coming back the answer of a gateway may take some seconds. */
const LOOK_AGAIN_MS = 4_000, LOOKS = 5

const BTN_PRIMARY =
  'w-full sm:w-auto h-12 inline-flex items-center justify-center gap-2 bg-accent-terracotta hover:bg-accent-terracotta-deep text-on-primary rounded-xl px-6 font-title-card text-[15px] font-bold shadow-sm transition-all whitespace-nowrap shrink-0'
const BTN_SECONDARY =
  'w-full sm:w-auto h-12 inline-flex items-center justify-center gap-2 bg-surface-ivory hover:bg-surface-cream text-accent-terracotta border border-accent-terracotta/40 hover:border-accent-terracotta rounded-xl px-5 font-title-card text-[15px] font-bold shadow-sm transition-all whitespace-nowrap shrink-0'
const BTN_TERTIARY =
  'w-full sm:w-auto h-12 inline-flex items-center justify-center gap-2 bg-surface-sand hover:bg-surface-cream text-text-espresso rounded-xl px-5 font-title-card text-[15px] font-semibold transition-all whitespace-nowrap shrink-0'
const STORE_ICON = 'M20 4H4v2h16V4zm1 10v-2l-1-5H4l-1 5v2h1v6h10v-6h4v6h2v-6h1zm-9 4H6v-4h6v4z'

/** «/payment/result» — ui/_17 when it is paid, ui/_3 in every other case. The server asks the gateway; the address of this page proves nothing. */
export function PaymentResultPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { order, asking, missing, load } = useOrder(params.get('order') ?? undefined, true)
  const [looks, setLooks] = useState(0)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const view = order && viewOf(order)
  useEffect(() => {
    if ((view !== 'waiting' && view !== 'open') || looks >= LOOKS) return
    const timer = window.setTimeout(() => void load().then(() => setLooks((n) => n + 1)), LOOK_AGAIN_MS)
    return () => window.clearTimeout(timer)
  }, [view, looks, load])

  if (asking) return <QuietPage />
  if (missing) return <NotFoundPage />
  if (!order || !view) return <ServerAwayPage retry={() => void load()} />
  const ok = view === 'success', says = view === 'success' ? null : SAYS[view]

  const again = async () => {
    if (busy) return
    setBusy(true)
    setProblem('')
    try {
      if (view === 'waiting') await load()
      else goToPay(await call<PlacedDto>('POST', `/me/orders/${encodeURIComponent(order.id)}/payment`), navigate)
    } catch (e) { setProblem(explain(e)); await load() } finally { setBusy(false) }
  }

  return (
    <main className="main-trim w-full bg-bg-canvas">
      <div className="flex flex-col w-full">
        <div className="relative w-full overflow-hidden py-10 md:py-16 px-4 md:px-margin-tablet">
          <div className="pointer-events-none absolute -top-24 right-1/2 translate-x-1/2 w-[34rem] h-[34rem] rounded-full bg-surface-sand/40 blur-3xl -z-10"></div>
          <div className={`pointer-events-none absolute top-1/3 left-10 w-64 h-64 rounded-full blur-2xl -z-10 ${ok ? 'bg-stock-sage-bg/60' : 'bg-badge-discount-bg/50'}`}></div>
          <div className="w-full max-w-[680px] mx-auto flex flex-col items-center">
            {ok ? (
              <div className="relative flex items-center justify-center mb-6">
                <div className="w-16 h-16 rounded-full bg-stock-sage-bg flex items-center justify-center shadow-sm">
                  <div className="w-12 h-12 rounded-full bg-stock-sage text-on-tertiary flex items-center justify-center">
                    <Icon name="check" fill className="text-[28px]" />
                  </div>
                </div>
                <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-surface-ivory shadow-sm flex items-center justify-center text-accent-terracotta">
                  <Icon name="eco" className="text-[14px]" />
                </div>
              </div>
            ) : (
              <div className="relative flex items-center justify-center mb-6">
                <div className="w-16 h-16 rounded-full bg-badge-discount-bg flex items-center justify-center shadow-sm">
                  <div className="w-12 h-12 rounded-full bg-accent-terracotta text-on-primary flex items-center justify-center shadow-inner">
                    <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.4" viewBox="0 0 24 24">
                      <line x1="18" x2="6" y1="6" y2="18"></line>
                      <line x1="6" x2="18" y1="6" y2="18"></line>
                    </svg>
                  </div>
                </div>
                <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-surface-ivory shadow-sm flex items-center justify-center text-accent-terracotta">
                  <Icon name="error_outline" className="text-[14px]" />
                </div>
              </div>
            )}

            {ok ? (
              <div className="text-center mb-8 space-y-2">
                <span className="inline-block px-3.5 py-1 rounded-full bg-surface-sand text-accent-terracotta font-caption text-caption font-medium tracking-wide">تأییدیه نهایی خرید</span>
                <h1 className="font-headline-lg text-headline-lg text-text-espresso">سفارش شما با موفقیت ثبت شد!</h1>
                <p className="font-body-md text-body-md text-text-cocoa max-w-lg mx-auto">
                  از خرید و اعتمادتان به بوتیک کودک فسقلی صمیمانه سپاسگزاریم. بسته شما با عشق آماده‌سازی خواهد شد.
                </p>
              </div>
            ) : says && (
              <div className="text-center mb-8 space-y-2">
                <span className="inline-block px-3.5 py-1 rounded-full bg-badge-discount-bg text-badge-discount font-caption text-caption font-medium tracking-wide">{says.badge}</span>
                <h1 className="font-headline-lg text-headline-lg text-text-espresso font-bold">{says.title}</h1>
                <p className="font-body-md text-body-md text-text-cocoa max-w-lg mx-auto">{says.text}</p>
                <div className="pt-1">
                  <div className="inline-flex items-center gap-2 bg-surface-sand/70 text-text-roasted font-caption text-caption px-4 py-2 rounded-xl max-w-md mx-auto text-right">
                    <svg className="w-4 h-4 text-accent-terracotta shrink-0" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
                      <circle cx="12" cy="12" r="10"></circle>
                      <line x1="12" x2="12" y1="8" y2="12"></line>
                      <line x1="12" x2="12.01" y1="16" y2="16"></line>
                    </svg>
                    <span>{says.tip}</span>
                  </div>
                </div>
              </div>
            )}

            <div className="w-full bg-surface-ivory rounded-2xl p-6 md:p-8 shadow-[0_4px_20px_rgba(56,37,30,0.04)] mb-8 space-y-8">
              <div>
                <div className="flex items-center justify-between pb-4">
                  <div className="flex items-center gap-2">
                    <Icon name="receipt_long" className="text-accent-terracotta text-[20px]" />
                    <h2 className="font-title-card text-title-card text-text-espresso">جزئیات سفارش</h2>
                  </div>
                  <span className="font-caption text-caption text-text-cocoa bg-surface-sand px-2.5 py-1 rounded-full">رسید دیجیتال</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div className="p-4 rounded-xl bg-surface-cream/50 flex flex-col gap-1">
                    <span className="font-label-sm text-label-sm text-text-cocoa">شماره سفارش</span>
                    <span className="font-headline-sm text-headline-sm text-text-espresso font-semibold tracking-wider font-mono">{toFa(order.id)}</span>
                  </div>
                  <div className="p-4 rounded-xl bg-surface-cream/50 flex flex-col gap-1">
                    <span className="font-label-sm text-label-sm text-text-cocoa">تاریخ و زمان ثبت</span>
                    <span className="font-body-md text-body-md text-text-espresso font-medium">
                      {order.date} — ساعت {order.time}
                    </span>
                  </div>
                  <div className="p-4 rounded-xl bg-surface-cream/50 flex flex-col gap-1">
                    <span className="font-label-sm text-label-sm text-text-cocoa">روش پرداخت</span>
                    <div className="flex items-center gap-1.5 text-text-espresso font-body-md">
                      <Icon name="credit_card" className="text-[18px] text-text-cocoa" />
                      <span>{order.payment ? order.payment.gateway : 'پرداخت اینترنتی'}</span>
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-surface-cream/50 flex flex-col gap-1">
                    <span className="font-label-sm text-label-sm text-text-cocoa">وضعیت تراکنش</span>
                    <div className="flex items-center">
                      {ok ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-stock-sage-bg text-stock-sage font-label-sm text-label-sm font-medium">
                          <span className="w-1.5 h-1.5 rounded-full bg-stock-sage"></span>
                          پرداخت موفق
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-badge-discount-bg text-badge-discount font-label-sm text-label-sm font-medium">
                          <span className="w-1.5 h-1.5 rounded-full bg-badge-discount"></span>
                          {view === 'ended' && (order.payment || order.refundDue > 0) ? 'مبلغ دریافت شده است' : says?.state}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="mt-4 p-4 rounded-xl bg-badge-discount-bg/70 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Icon name="payments" className="text-accent-terracotta text-[20px]" />
                    <span className="font-body-md text-body-md text-text-espresso font-medium">{ok ? 'مبلغ کل پرداخت‌شده:' : 'مبلغ کل سفارش:'}</span>
                  </div>
                  <div className="flex items-baseline gap-1 text-accent-terracotta">
                    <span className="font-headline-lg text-headline-lg font-bold">{formatPrice(order.total)}</span>
                    <span className="font-caption text-caption text-text-roasted font-medium">تومان</span>
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <div className="flex items-center gap-2 pb-4">
                  <Icon name="local_shipping" className="text-accent-terracotta text-[20px]" />
                  <h3 className="font-title-card text-title-card text-text-espresso">اطلاعات ارسال و تحویل</h3>
                </div>
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 rounded-xl bg-surface-cream/40 gap-1 sm:gap-4">
                    <div className="flex items-center gap-2 text-text-cocoa">
                      <Icon name="person" className="text-[18px]" />
                      <span className="font-label-md text-label-md">تحویل‌گیرنده:</span>
                    </div>
                    <span className="font-body-md text-body-md text-text-espresso font-medium">{order.shipTo.recipient}</span>
                  </div>
                  <div className="flex flex-col p-3.5 rounded-xl bg-surface-cream/40 gap-1.5">
                    <div className="flex items-center gap-2 text-text-cocoa">
                      <Icon name="home_pin" className="text-[18px]" />
                      <span className="font-label-md text-label-md">نشانی دقیق تحویل:</span>
                    </div>
                    <p className="font-body-md text-body-md text-text-espresso pr-6 leading-relaxed">{order.shipTo.address}</p>
                  </div>
                  <div className="grid grid-cols-1 gap-3">
                    <div className="flex flex-col p-3.5 rounded-xl bg-surface-cream/40 gap-1">
                      <div className="flex items-center gap-2 text-text-cocoa">
                        <Icon name="electric_moped" className="text-[18px]" />
                        <span className="font-label-md text-label-md">شیوه ارسال:</span>
                      </div>
                      <span className="font-body-md text-body-md text-text-espresso font-medium pr-6">{order.shippingMethod}</span>
                    </div>
                  </div>
                  {ok && order.payment?.test && (
                    <div className="p-3.5 rounded-xl bg-badge-discount-bg/70 flex items-center gap-3">
                      <Icon name="error_outline" className="text-accent-terracotta text-[20px] shrink-0" />
                      <p className="font-body-sm text-body-sm text-text-espresso">این پرداخت آزمایشی بود و هیچ پولی جابه‌جا نشده است.</p>
                    </div>
                  )}
                  {ok && (
                    <div className="p-3.5 rounded-xl bg-stock-sage-bg/70 flex items-center gap-3">
                      <Icon name="local_shipping" className="text-stock-sage text-[20px] shrink-0" />
                      <p className="font-body-sm text-body-sm text-text-espresso">پس از ارسال، وضعیت سفارش و کد رهگیری مرسوله در بخش سفارش‌های من نمایش داده می‌شود.</p>
                    </div>
                  )}
                  {(view === 'failed' || view === 'open') && (
                    <div className="p-3.5 rounded-xl bg-stock-sage-bg/70 flex items-center gap-3">
                      <Icon name="shopping_cart" className="text-stock-sage text-[20px] shrink-0" />
                      <p className="font-body-sm text-body-sm text-text-espresso">کالاهای این سفارش تا ساعت {order.payUntil} برای شما نگه داشته شده‌اند. تا آن زمان می‌توانید پرداخت را تکمیل کنید.</p>
                    </div>
                  )}
                  {view === 'ended' && (
                    <div className="p-3.5 rounded-xl bg-surface-sand/70 flex items-center gap-3">
                      <Icon name="error_outline" className="text-accent-terracotta text-[20px] shrink-0" />
                      <p className="font-body-sm text-body-sm text-text-espresso">وضعیت سفارش: {orderStatusLabel[order.status]}{order.refundDue > 0 && `. مبلغ ${formatPrice(order.refundDue)} تومان باید به شما بازگردانده شود.`}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {ok ? (
              <div className="w-full max-w-2xl mx-auto flex flex-col sm:flex-row items-center justify-center gap-3 mb-6">
                <Link to={`/account/orders/${order.id}`} className={BTN_PRIMARY}>
                  <svg className="w-[18px] h-[18px] shrink-0 fill-current" viewBox="0 0 24 24">
                    <path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"></path>
                  </svg>
                  <span className="whitespace-nowrap">پیگیری سفارش</span>
                </Link>
                <Link to={`/invoice/${order.id}`} className={BTN_SECONDARY}>
                  <svg className="w-[18px] h-[18px] shrink-0 fill-current" viewBox="0 0 24 24">
                    <path d="M19 8H5c-1.66 0-3 1.34-3 3v6h4v4h12v-4h4v-6c0-1.66-1.34-3-3-3zm-3 11H8v-5h8v5zm3-7c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm-1-9H6v4h12V3z"></path>
                  </svg>
                  <span className="whitespace-nowrap">مشاهده و چاپ فاکتور</span>
                </Link>
                <Link to="/shop" className={BTN_TERTIARY}>
                  <svg className="w-[18px] h-[18px] shrink-0 fill-current" viewBox="0 0 24 24">
                    <path d={STORE_ICON}></path>
                  </svg>
                  <span className="whitespace-nowrap">بازگشت به فروشگاه</span>
                </Link>
              </div>
            ) : (
              <div className="w-full max-w-2xl mx-auto flex flex-col sm:flex-row items-center justify-center gap-3 mb-6">
                {(view === 'failed' || view === 'open' || view === 'waiting') && (
                  <button className={`${BTN_PRIMARY} disabled:opacity-60`} type="button" disabled={busy} onClick={() => void again()}>
                    <svg className="w-[18px] h-[18px] shrink-0" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 24 24">
                      <path d="M21.5 2v6h-6"></path>
                      <path d="M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"></path>
                    </svg>
                    <span className="whitespace-nowrap">{view === 'open' ? 'ادامه‌ی پرداخت' : view === 'failed' ? 'تلاش مجدد برای پرداخت' : 'بررسی دوباره‌ی نتیجه'}</span>
                  </button>
                )}
                <Link className={BTN_SECONDARY} to={`/account/orders/${order.id}`}>
                  <span className="whitespace-nowrap">مشاهده سفارش</span>
                </Link>
                <Link className={BTN_TERTIARY} to="/shop">
                  <svg className="w-[18px] h-[18px] shrink-0 fill-current" viewBox="0 0 24 24">
                    <path d={STORE_ICON}></path>
                  </svg>
                  <span className="whitespace-nowrap">بازگشت به فروشگاه</span>
                </Link>
              </div>
            )}

            {problem && <p className="text-xs text-rose-700 font-medium mb-4" role="alert">{problem}</p>}
            <div className="text-center max-w-md mx-auto">
              <p className="font-body-sm text-body-sm text-text-cocoa leading-relaxed">
                {ok ? 'برای مشاهده وضعیت سفارش و دریافت فاکتور نهایی، می‌توانید در هر زمان به بخش' : 'برای بررسی وضعیت سفارش یا تلاش مجدد، می‌توانید در هر زمان به بخش'}{' '}
                <Link className="text-accent-terracotta font-medium hover:underline inline-flex items-center gap-0.5 mx-1" to="/account/orders">
                  سفارش‌های من
                </Link>{' '}
                در حساب کاربری خود مراجعه نمایید.
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
