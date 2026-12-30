import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Icon } from '../../components/common/Icon'
import { Modal } from '../../components/common/Modal'
import { ServerAway } from '../../components/common/ServerAway'
import { useOrder } from '../../hooks/useOrder'
import { goToPay, resultPage } from '../../lib/checkout'
import { cx, formatPercent, formatPhone, formatPrice, toFa } from '../../lib/format'
import { orderStatusLabel } from '../../lib/orders'
import { call, explain, type PlacedDto } from '../../lib/server'
import type { OrderDetails } from '../../types'

const CARD = 'bg-surface-ivory rounded-xl p-space-lg shadow-[0_2px_12px_rgba(56,37,30,0.04)]'

function Timeline({ order }: { order: OrderDetails }) {
  const at = order.reached
  const done = order.status === 'delivered' ? 4 : order.status === 'shipped' ? 3 : order.status === 'processing' ? 1 : 0
  const steps = [
    { icon: 'check' as const, label: 'ثبت سفارش و پرداخت', sub: at.PAID ?? orderStatusLabel[order.status] },
    { icon: 'inventory_2' as const, label: 'آماده‌سازی و بسته‌بندی', sub: done > 1 ? 'انجام شد' : done === 1 ? (at.PROCESSING ?? 'در نوبت آماده‌سازی') : '' },
    { icon: 'local_shipping' as const, label: 'ارسال سفارش', sub: at.SHIPPED ?? '' },
    { icon: 'home_pin' as const, label: 'تحویل به گیرنده', sub: at.DELIVERED ?? (done === 3 ? 'در راه' : '') },
  ]
  return (
    <div className="relative py-space-xs">
      <div className="absolute top-5 right-8 left-8 h-1 bg-surface-cream -z-0"></div>
      <div
        className="absolute top-5 right-8 h-1 bg-accent-terracotta -z-0 transition-all duration-700"
        style={{ width: done >= 3 ? 'calc(100% - 4rem)' : `${done * 33.333}%` }}
      ></div>
      <div className="grid grid-cols-4 relative z-10 text-center">
        {steps.map((s, i) => {
          const n = i + 1
          const past = n <= done, current = n === done + 1
          return (
            <div key={s.label} className={cx('flex flex-col items-center gap-space-xs', !past && !current && 'opacity-60')}>
              {past ? (
                <div className="w-10 h-10 rounded-full bg-tertiary text-on-tertiary flex items-center justify-center shadow-[0_2px_8px_rgba(44,77,59,0.2)]">
                  <Icon name="check" className="text-[20px]" />
                </div>
              ) : current ? (
                <div className="w-10 h-10 rounded-full bg-accent-terracotta text-on-primary flex items-center justify-center shadow-[0_0_0_4px_rgba(174,96,71,0.2)] animate-pulse">
                  <Icon name={s.icon} className="text-[20px]" />
                </div>
              ) : (
                <div className="w-10 h-10 rounded-full bg-surface-cream text-text-cocoa flex items-center justify-center shadow-[0_1px_4px_rgba(56,37,30,0.04)]">
                  <Icon name={s.icon} className="text-[20px]" />
                </div>
              )}
              <div className="flex flex-col">
                <span className={cx('font-label-md text-label-md text-text-espresso', past ? 'font-bold' : current ? 'font-bold !text-accent-terracotta-deep' : 'font-medium')}>{s.label}</span>
                <span className={cx('font-caption text-caption mt-[2px]', past && i === 0 ? 'text-stock-sage' : current ? 'text-text-roasted' : 'text-text-cocoa')}>{s.sub}</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** «/account/orders/:orderId» — ui/_2 (content), inside the shared account layout. */
export function OrderDetailsPage() {
  const { orderId } = useParams()
  const navigate = useNavigate()
  const { order, asking, missing, load, act } = useOrder(orderId)
  const [cancelling, setCancelling] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  if (asking) return <div className="min-h-[420px] rounded-[20px] bg-surface-sand/60 animate-pulse" aria-busy="true" />
  if (!order && !missing) return <ServerAway retry={() => void load()} />
  if (!order) {
    return (
      <div className="bg-surface-ivory rounded-[20px] p-10 border border-border-warm shadow-boutique text-center flex flex-col items-center gap-3">
        <p className="text-sm font-bold text-text-espresso">سفارشی با این کد پیدا نشد.</p>
        <Link className="text-xs font-semibold text-accent-terracotta hover:underline" to="/account/orders">
          بازگشت به سفارش‌های من
        </Link>
      </div>
    )
  }

  const processing = order.status === 'processing'
  const over = order.status === 'cancelled' || order.status === 'expired'
  /** One question at a time; what the server says afterwards is shown. */
  const run = async (what: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    setProblem('')
    try { await what() } catch (e) { setProblem(explain(e)); await load() } finally { setBusy(false) }
  }
  const pay = () => run(async () => goToPay(await call<PlacedDto>('POST', `/me/orders/${encodeURIComponent(order.id)}/payment`), navigate))
  const cancel = () => run(async () => { setCancelling(false); await act('/cancel') })

  return (
    <section className="theme-index flex-1 w-full flex flex-col gap-space-lg min-w-0">
      <div className="flex flex-col gap-space-md">
        <div className="flex items-center justify-between flex-wrap gap-space-sm">
          <div>
            <h1 className="font-headline-lg text-headline-lg font-bold text-text-espresso">جزئیات سفارش</h1>
            <p className="font-body-sm text-body-sm text-text-cocoa mt-space-2xs">اطلاعات کامل و اقلام سفارش ثبت‌شده شما در بوتیک فسقلی</p>
          </div>
          <Link
            className="inline-flex items-center gap-space-xs px-space-md py-space-xs rounded-full bg-surface-cream text-text-espresso font-label-md text-label-md hover:bg-surface-variant transition-all shadow-[0_2px_8px_rgba(56,37,30,0.04)]"
            to="/account/orders"
          >
            <Icon name="arrow_forward" className="text-[18px] text-accent-terracotta" />
            <span>بازگشت به سفارش‌های من</span>
          </Link>
        </div>
        <div className="bg-surface-ivory rounded-xl p-space-md shadow-[0_2px_12px_rgba(56,37,30,0.04)] flex flex-wrap items-center justify-between gap-space-md">
          <div className="flex items-center gap-space-xs">
            <Icon name="tag" className="text-accent-terracotta text-[20px]" />
            <span className="font-body-sm text-body-sm text-text-cocoa">شماره سفارش:</span>
            <span className="font-title-card text-title-card font-bold text-text-espresso tracking-wide">{toFa(order.id)}</span>
          </div>
          <div className="flex items-center gap-space-xs">
            <Icon name="calendar_today" className="text-text-cocoa text-[20px]" />
            <span className="font-body-sm text-body-sm text-text-cocoa">تاریخ ثبت:</span>
            <span className="font-body-sm text-body-sm font-semibold text-text-espresso">
              {order.date} — ساعت {order.time}
            </span>
          </div>
          {processing ? (
            <div className="inline-flex items-center gap-space-xs px-space-md py-space-xs rounded-full bg-stock-sage-bg text-stock-sage font-label-md text-label-md font-medium shadow-[0_1px_4px_rgba(102,137,116,0.12)]">
              <span className="w-2 h-2 rounded-full bg-stock-sage animate-ping"></span>
              <span>{orderStatusLabel.processing}</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-space-xs px-space-md py-space-xs rounded-full bg-surface-cream text-text-roasted font-label-md text-label-md font-medium">
              <Icon name={order.payment && !over ? 'check' : 'schedule'} className="text-[16px] text-stock-sage" />
              <span>{orderStatusLabel[order.status]}</span>
            </div>
          )}
        </div>
      </div>

      <div className={CARD}>
        <div className="flex items-center justify-between mb-space-lg">
          <div className="flex items-center gap-space-xs">
            <Icon name="route" className="text-accent-terracotta text-[22px]" />
            <h3 className="font-title-card text-title-card font-bold text-text-espresso">روند اجرای سفارش</h3>
          </div>
        </div>
        {over ? (
          <p className="font-body-md text-body-md text-text-espresso leading-relaxed">
            {order.status === 'cancelled' ? 'این سفارش لغو شده است.' : 'زمان پرداخت این سفارش تمام شده و کالاها آزاد شده‌اند.'} {order.reached.CANCELLED ?? order.reached.EXPIRED ?? ''}
          </p>
        ) : (
          <Timeline order={order} />
        )}
        {order.refundDue > 0 && <p className="mt-space-md font-body-sm text-body-sm text-badge-discount font-semibold">مبلغ {formatPrice(order.refundDue)} تومان باید به شما بازگردانده شود.</p>}
        {order.trackingCode && (
          <p className="mt-space-md font-body-sm text-body-sm text-text-roasted">
            کد رهگیری مرسوله: <strong className="text-text-espresso tracking-wide">{toFa(order.trackingCode)}</strong>
          </p>
        )}
        {order.awaiting && !over && (
          <p className="mt-space-md font-body-sm text-body-sm text-text-roasted">
            نتیجه‌ی پرداخت این سفارش هنوز مشخص نیست.{' '}
            <Link className="font-bold text-accent-terracotta hover:underline" to={resultPage(order.id)}>
              بررسی نتیجه
            </Link>
          </p>
        )}
        {(order.canPay || order.canCancel) && (
          <div className="mt-space-lg pt-space-md border-t border-surface-cream flex flex-wrap items-center gap-space-sm">
            {order.canPay && !order.awaiting && (
              <button className="px-space-xl py-space-sm rounded-full bg-accent-terracotta-deep hover:bg-primary text-on-primary font-label-md text-label-md font-semibold transition-colors disabled:opacity-60" type="button" disabled={busy} onClick={() => void pay()}>
                {order.payOpen ? 'ادامه‌ی پرداخت' : 'پرداخت سفارش'}
              </button>
            )}
            {order.canCancel && (
              <button className="px-space-lg py-space-sm rounded-full bg-surface-cream hover:bg-surface-variant text-text-espresso font-label-md text-label-md font-medium transition-colors disabled:opacity-60" type="button" disabled={busy} onClick={() => setCancelling(true)}>
                لغو سفارش
              </button>
            )}
            {order.canPay && <span className="font-caption text-caption text-text-cocoa">کالاها تا ساعت {order.payUntil} برای شما نگه داشته شده‌اند.</span>}
          </div>
        )}
        {problem && <p className="mt-space-md text-xs text-error font-medium" role="alert">{problem}</p>}
      </div>

      <div className={cx(CARD, 'flex flex-col gap-space-md')}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-space-xs">
            <Icon name="shopping_bag" className="text-accent-terracotta text-[22px]" />
            <h3 className="font-title-card text-title-card font-bold text-text-espresso">اقلام سفارش</h3>
            <span className="font-label-sm text-label-sm text-text-cocoa">({toFa(order.count)} کالا)</span>
          </div>
        </div>
        <div className="flex flex-col gap-space-md">
          {order.items.map((item) => {
            const discounted = item.unitGross > item.unitPrice
            const percent = Math.round((1 - item.unitPrice / item.unitGross) * 100)
            return (
              <div
                key={item.key}
                className="bg-surface-cream/50 rounded-xl p-space-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-space-md hover:bg-surface-cream transition-colors"
              >
                <Link to={item.slug ? `/product/${item.slug}` : '/shop'} className="flex items-center gap-space-md min-w-0 w-full sm:w-auto">
                  <img className="w-20 h-20 rounded-lg object-cover shadow-[0_2px_8px_rgba(56,37,30,0.06)] shrink-0" alt={item.name} src={item.image} />
                  <div className="flex flex-col min-w-0">
                    <h4 className="font-title-card text-title-card font-semibold text-text-espresso truncate">{item.name}</h4>
                    <p className="font-caption text-caption text-text-cocoa mt-space-2xs">رنگ: {item.color} | سایز: {item.size}</p>
                    <div className="flex items-center gap-space-xs mt-space-xs">
                      <span className="px-space-xs py-[2px] rounded-full bg-surface-sand text-text-roasted font-label-sm text-[11px] font-medium">تعداد: {toFa(item.qty)} عدد</span>
                      {discounted ? (
                        <span className="px-space-xs py-[2px] rounded-full bg-badge-discount-bg text-badge-discount font-label-sm text-[11px] font-semibold">{formatPercent(percent)} تخفیف</span>
                      ) : null}
                    </div>
                  </div>
                </Link>
                <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto shrink-0 pt-space-xs sm:pt-0">
                  {discounted && <span className="font-caption text-caption text-text-cocoa line-through sm:order-1">{formatPrice(item.unitGross * item.qty)} تومان</span>}
                  <span className="font-price-card text-price-card text-accent-terracotta sm:order-2 font-bold">{formatPrice(item.unitPrice * item.qty)} تومان</span>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className={CARD}>
        <div className="flex items-center gap-space-xs mb-space-md">
          <Icon name="pin_drop" className="text-accent-terracotta text-[22px]" />
          <h3 className="font-title-card text-title-card font-bold text-text-espresso">اطلاعات تحویل و آدرس گیرنده</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
          <div className="bg-surface-cream/40 rounded-xl p-space-md flex flex-col gap-space-xs">
            <span className="font-caption text-caption text-text-cocoa">نام و نام خانوادگی تحویل‌گیرنده</span>
            <span className="font-body-md text-body-md font-semibold text-text-espresso">{order.shipTo.recipient}</span>
          </div>
          <div className="bg-surface-cream/40 rounded-xl p-space-md flex flex-col gap-space-xs">
            <span className="font-caption text-caption text-text-cocoa">شماره تماس تحویل‌گیرنده</span>
            <span className="font-body-md text-body-md font-semibold text-text-espresso tracking-wide">{formatPhone(order.shipTo.phone)}</span>
          </div>
          <div className="bg-surface-cream/40 rounded-xl p-space-md flex flex-col gap-space-xs md:col-span-2">
            <span className="font-caption text-caption text-text-cocoa">نشانی کامل پستی</span>
            <span className="font-body-md text-body-md text-text-espresso leading-relaxed">{order.shipTo.address}</span>
          </div>
          <div className="bg-surface-cream/40 rounded-xl p-space-md flex flex-col gap-space-xs">
            <span className="font-caption text-caption text-text-cocoa">کد پستی</span>
            <span className="font-body-md text-body-md font-semibold text-text-espresso tracking-wider">{toFa(order.shipTo.postalCode)}</span>
          </div>
          <div className="bg-surface-cream/40 rounded-xl p-space-md flex items-center justify-between">
            <div className="flex items-center gap-space-sm">
              <div className="w-10 h-10 rounded-full bg-stock-sage-bg flex items-center justify-center text-stock-sage shrink-0">
                <Icon name="electric_moped" className="text-[20px]" />
              </div>
              <div className="flex flex-col">
                <span className="font-label-md text-label-md font-bold text-text-espresso">{order.shippingMethod}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className={CARD}>
        <div className="flex items-center gap-space-xs mb-space-md">
          <Icon name="receipt_long" className="text-accent-terracotta text-[22px]" />
          <h3 className="font-title-card text-title-card font-bold text-text-espresso">خلاصه فاکتور و پرداخت</h3>
        </div>
        <div className="flex flex-col gap-space-sm">
          <div className="flex items-center justify-between text-text-roasted font-body-sm text-body-sm py-space-2xs">
            <span>جمع قیمت اقلام ({toFa(order.count)} کالا)</span>
            <span className="font-semibold text-text-espresso">{formatPrice(order.subtotal)} تومان</span>
          </div>
          {order.discount > 0 && (
            <div className="flex items-center justify-between text-badge-discount font-body-sm text-body-sm py-space-2xs">
              <span className="flex items-center gap-space-2xs">
                <Icon name="local_offer" className="text-[16px]" />
                <span>سود شما از تخفیف‌های پوشاک</span>
              </span>
              <span className="font-bold">-{formatPrice(order.discount)} تومان</span>
            </div>
          )}
          <div className="flex items-center justify-between text-text-roasted font-body-sm text-body-sm py-space-2xs">
            <span>هزینه ارسال</span>
            <span className="font-semibold text-text-espresso">{order.shipping > 0 ? `${formatPrice(order.shipping)} تومان` : 'رایگان'}</span>
          </div>
          <div className="h-px bg-surface-cream my-space-xs"></div>
          <div className="flex items-center justify-between py-space-xs">
            <div className="flex flex-col">
              <span className="font-headline-sm text-headline-sm font-bold text-text-espresso">{order.payment ? 'مبلغ نهایی پرداخت‌شده' : 'مبلغ نهایی سفارش'}</span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="font-headline-lg text-headline-lg font-bold text-accent-terracotta">{formatPrice(order.total)}</span>
              <span className="font-label-md text-label-md font-semibold text-text-roasted">تومان</span>
            </div>
          </div>
          {order.payment && (
            <div className="mt-space-xs bg-stock-sage-bg text-tertiary rounded-xl p-space-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-space-sm shadow-[0_1px_4px_rgba(102,137,116,0.08)]">
              <div className="flex items-center gap-space-sm">
                <Icon name="task_alt" className="text-stock-sage text-[24px]" />
                <div className="flex flex-col">
                  <span className="font-label-md text-label-md font-bold">{order.payment.test ? 'پرداخت آزمایشی؛ پولی جابه‌جا نشده است' : 'پرداخت موفق آنلاین'}</span>
                  <span className="font-caption text-caption text-text-roasted">
                    {order.payment.gateway} — شماره پیگیری: {toFa(order.payment.reference)}
                  </span>
                </div>
              </div>
              <span className="px-space-sm py-space-2xs rounded-full bg-surface-ivory font-caption text-caption font-bold text-stock-sage">{over ? 'سفارش لغوشده' : 'تسویه‌شده'}</span>
            </div>
          )}
        </div>
      </div>

      <div className="bg-surface-ivory rounded-xl p-space-md shadow-[0_2px_12px_rgba(56,37,30,0.04)] flex flex-col sm:flex-row items-center justify-between gap-space-md">
        <div className="flex items-center gap-space-sm w-full sm:w-auto">
          {order.payment && (
            <Link
              to={`/invoice/${order.id}`}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-space-xs px-space-xl py-space-sm rounded-full bg-accent-terracotta-deep text-on-primary font-label-md text-label-md font-semibold hover:bg-primary shadow-[0_4px_14px_rgba(142,76,55,0.25)] hover:shadow-[0_6px_20px_rgba(142,76,55,0.35)] transition-all transform hover:-translate-y-0.5 active:translate-y-0"
            >
              <Icon name="picture_as_pdf" className="text-[20px]" />
              <span>مشاهده و دانلود فاکتور</span>
            </Link>
          )}
        </div>
        <div className="flex items-center gap-space-md w-full sm:w-auto justify-center sm:justify-end">
          <Link className="inline-flex items-center gap-space-2xs text-text-roasted hover:text-accent-terracotta font-label-md text-label-md font-medium transition-colors" to="/account/orders">
            <Icon name="arrow_forward" className="text-[18px]" />
            <span>بازگشت به لیست سفارش‌ها</span>
          </Link>
        </div>
      </div>

      <Modal open={cancelling} onClose={() => setCancelling(false)} overlayClassName="theme-account bg-black/50 backdrop-blur-sm p-4" label="لغو سفارش">
        <div className="bg-surface-ivory rounded-[24px] max-w-sm w-full border border-border-warm shadow-boutique-lg p-6 text-center flex flex-col items-center gap-3">
          <h3 className="text-sm sm:text-base font-bold text-text-espresso">این سفارش لغو شود؟</h3>
          <p className="text-xs text-text-cocoa leading-relaxed">کالاهای سفارش آزاد می‌شوند و دیگر برای شما نگه داشته نمی‌شوند.</p>
          <div className="flex items-center justify-center gap-2.5 w-full pt-3">
            <button className="w-1/2 py-2 rounded-full border border-border-warm text-text-cocoa hover:text-text-espresso hover:bg-surface-sand text-xs font-medium transition-colors" type="button" onClick={() => setCancelling(false)}>
              انصراف
            </button>
            <button className="w-1/2 py-2 rounded-full bg-error hover:bg-red-700 text-white text-xs font-bold shadow-boutique-sm transition-colors" type="button" onClick={() => void cancel()}>
              بله، لغو کن
            </button>
          </div>
        </div>
      </Modal>
    </section>
  )
}
