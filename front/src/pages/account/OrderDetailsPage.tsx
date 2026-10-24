import { Link, useParams } from 'react-router'
import { Icon } from '../../components/common/Icon'
import { useAccount } from '../../context/account'
import { orderStatusLabel, orderTotals } from '../../data/account'
import { getProduct } from '../../data/products'
import { cx, formatPercent, formatPhone, formatPrice, toFa } from '../../lib/format'
import type { Order, OrderItem } from '../../types'

const CARD = 'bg-surface-ivory rounded-xl p-space-lg shadow-[0_2px_12px_rgba(56,37,30,0.04)]'

/** «فردا صبح (۹ الی ۱۳)» → [«فردا صبح», «۹ الی ۱۳»]; «یکشنبه ۳ آبان، ۹ تا ۱۲ (صبح)» → [«یکشنبه ۳ آبان», «۹ تا ۱۲ (صبح)»] */
function splitSlot(slot: string): [string, string] {
  const comma = slot.indexOf('، ')
  if (comma > 0) return [slot.slice(0, comma), slot.slice(comma + 2)]
  const m = slot.match(/^(.*?)\s*\((.*)\)$/)
  return m ? [m[1], m[2]] : [slot, slot]
}

function itemLine(item: OrderItem) {
  const parts = item.size.startsWith('ابعاد') ? [item.size.replace(/^ابعاد\s*/, 'ابعاد: '), item.detail] : [`رنگ: ${item.color}`, `سایز: ${item.size}`, item.detail]
  return parts.filter(Boolean).join(' | ')
}

function Timeline({ order }: { order: Order }) {
  const stage = order.status === 'delivered' ? 4 : order.status === 'shipped' ? 3 : order.status === 'awaiting-payment' ? 0 : 2
  const [when, range] = splitSlot(order.deliverySlot)
  const steps = [
    { icon: 'check' as const, label: 'ثبت سفارش و پرداخت', sub: `${order.date.split(' ').slice(0, 2).join(' ')} — ${order.time}` },
    { icon: 'inventory_2' as const, label: 'آماده‌سازی و بسته‌بندی', sub: stage > 2 ? 'انجام شد' : 'در جریان فرایند' },
    { icon: 'local_shipping' as const, label: 'تحویل به سفیر اختصاصی', sub: stage > 3 ? 'انجام شد' : `پیش‌بینی: ${when}` },
    { icon: 'home_pin' as const, label: 'تحویل موفق به گیرنده', sub: stage >= 4 ? (order.deliveredNote?.replace(/^تحویل شده /, '') ?? 'انجام شد') : `بازه ${range}` },
  ]
  return (
    <div className="relative py-space-xs">
      <div className="absolute top-5 right-8 left-8 h-1 bg-surface-cream -z-0"></div>
      <div
        className="absolute top-5 right-8 h-1 bg-accent-terracotta -z-0 transition-all duration-700"
        style={{ width: stage >= 4 ? 'calc(100% - 4rem)' : `${(Math.max(stage, 1) - 1) * 33.333}%` }}
      ></div>
      <div className="grid grid-cols-4 relative z-10 text-center">
        {steps.map((s, i) => {
          const n = i + 1
          const done = n < stage || stage >= 4
          const current = n === stage && stage < 4
          return (
            <div key={s.label} className={cx('flex flex-col items-center gap-space-xs', !done && !current && 'opacity-60')}>
              {done ? (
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
                <span className={cx('font-label-md text-label-md text-text-espresso', done ? 'font-bold' : current ? 'font-bold !text-accent-terracotta-deep' : 'font-medium')}>{s.label}</span>
                <span className={cx('font-caption text-caption mt-[2px]', done && i === 0 ? 'text-stock-sage' : current ? 'text-text-roasted' : 'text-text-cocoa')}>{s.sub}</span>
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
  const { getOrder } = useAccount()
  const order = getOrder(orderId)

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

  const t = orderTotals(order)
  const processing = order.status === 'processing'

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
            <span className="font-body-sm text-body-sm text-text-cocoa">کد پیگیری:</span>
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
              <Icon name="check" className="text-[16px] text-stock-sage" />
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
          <span className="font-caption text-caption text-text-cocoa">بروزرسانی لحظه‌ای وضعیت</span>
        </div>
        <Timeline order={order} />
      </div>

      <div className={cx(CARD, 'flex flex-col gap-space-md')}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-space-xs">
            <Icon name="shopping_bag" className="text-accent-terracotta text-[22px]" />
            <h3 className="font-title-card text-title-card font-bold text-text-espresso">اقلام سفارش</h3>
            <span className="font-label-sm text-label-sm text-text-cocoa">({toFa(t.itemsCount)} کالا)</span>
          </div>
          <span className="font-caption text-caption text-stock-sage bg-stock-sage-bg px-space-xs py-[2px] rounded-full">بسته‌بندی در پاکت کادویی دوستدار طبیعت</span>
        </div>
        <div className="flex flex-col gap-space-md">
          {order.items.map((item) => {
            const p = getProduct(item.slug)
            const discounted = item.unitCompareAt !== undefined && item.unitCompareAt > item.unitPrice
            const percent = p?.discount ?? (discounted ? Math.round((1 - item.unitPrice / item.unitCompareAt!) * 100) : 0)
            return (
              <div
                key={item.slug + item.size + item.color}
                className="bg-surface-cream/50 rounded-xl p-space-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-space-md hover:bg-surface-cream transition-colors"
              >
                <Link to={`/product/${item.slug}`} className="flex items-center gap-space-md min-w-0 w-full sm:w-auto">
                  <img className="w-20 h-20 rounded-lg object-cover shadow-[0_2px_8px_rgba(56,37,30,0.06)] shrink-0" alt={p?.name} src={p?.image} />
                  <div className="flex flex-col min-w-0">
                    <h4 className="font-title-card text-title-card font-semibold text-text-espresso truncate">{p?.name}</h4>
                    <p className="font-caption text-caption text-text-cocoa mt-space-2xs">{itemLine(item)}</p>
                    <div className="flex items-center gap-space-xs mt-space-xs">
                      <span className="px-space-xs py-[2px] rounded-full bg-surface-sand text-text-roasted font-label-sm text-[11px] font-medium">تعداد: {toFa(item.qty)} عدد</span>
                      {discounted ? (
                        <span className="px-space-xs py-[2px] rounded-full bg-badge-discount-bg text-badge-discount font-label-sm text-[11px] font-semibold">{formatPercent(percent)} تخفیف</span>
                      ) : (
                        <span className="px-space-xs py-[2px] rounded-full bg-stock-sage-bg text-stock-sage font-label-sm text-[11px] font-medium">تضمین سلامت پوست</span>
                      )}
                    </div>
                  </div>
                </Link>
                <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto shrink-0 pt-space-xs sm:pt-0">
                  {discounted && <span className="font-caption text-caption text-text-cocoa line-through sm:order-1">{formatPrice(item.unitCompareAt! * item.qty)} تومان</span>}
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
          <div className="bg-surface-cream/40 rounded-xl p-space-md flex flex-col gap-space-xs">
            <span className="font-caption text-caption text-text-cocoa">بازه زمانی تحویل</span>
            <div className="flex items-center gap-space-xs text-accent-terracotta-deep font-semibold">
              <Icon name="schedule" className="text-[18px]" />
              <span className="font-body-md text-body-md">{order.deliverySlot}</span>
            </div>
          </div>
          <div className="bg-surface-cream/40 rounded-xl p-space-md flex items-center justify-between md:col-span-2">
            <div className="flex items-center gap-space-sm">
              <div className="w-10 h-10 rounded-full bg-stock-sage-bg flex items-center justify-center text-stock-sage shrink-0">
                <Icon name="electric_moped" className="text-[20px]" />
              </div>
              <div className="flex flex-col">
                <span className="font-label-md text-label-md font-bold text-text-espresso">{order.shippingMethod}</span>
                <span className="font-caption text-caption text-text-cocoa">{order.shippingNote}</span>
              </div>
            </div>
            <Icon name="verified" className="text-stock-sage text-[22px]" />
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
            <span>جمع قیمت اقلام ({toFa(t.itemsCount)} کالا)</span>
            <span className="font-semibold text-text-espresso">{formatPrice(t.subtotal)} تومان</span>
          </div>
          {t.discount > 0 && (
            <div className="flex items-center justify-between text-badge-discount font-body-sm text-body-sm py-space-2xs">
              <span className="flex items-center gap-space-2xs">
                <Icon name="local_offer" className="text-[16px]" />
                <span>سود شما از تخفیف‌های پوشاک</span>
              </span>
              <span className="font-bold">-{formatPrice(t.discount)} تومان</span>
            </div>
          )}
          <div className="flex items-center justify-between text-text-roasted font-body-sm text-body-sm py-space-2xs">
            <span>هزینه بسته‌بندی، ارسال و بیمه مرسوله</span>
            <span className="font-semibold text-text-espresso">{t.shipping > 0 ? `${formatPrice(t.shipping)} تومان` : 'رایگان'}</span>
          </div>
          <div className="h-px bg-surface-cream my-space-xs"></div>
          <div className="flex items-center justify-between py-space-xs">
            <div className="flex flex-col">
              <span className="font-headline-sm text-headline-sm font-bold text-text-espresso">مبلغ نهایی پرداخت‌شده</span>
              <span className="font-caption text-caption text-text-cocoa">شامل مالیات و عوارض ارزش افزوده</span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="font-headline-lg text-headline-lg font-bold text-accent-terracotta">{formatPrice(t.total)}</span>
              <span className="font-label-md text-label-md font-semibold text-text-roasted">تومان</span>
            </div>
          </div>
          <div className="mt-space-xs bg-stock-sage-bg text-tertiary rounded-xl p-space-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-space-sm shadow-[0_1px_4px_rgba(102,137,116,0.08)]">
            <div className="flex items-center gap-space-sm">
              <Icon name="task_alt" className="text-stock-sage text-[24px]" />
              <div className="flex flex-col">
                <span className="font-label-md text-label-md font-bold">پرداخت موفق آنلاین</span>
                <span className="font-caption text-caption text-text-roasted">
                  {order.payment.gateway} — شماره ارجاع تراکنش: {toFa(order.payment.referenceCode)}
                </span>
              </div>
            </div>
            <span className="px-space-sm py-space-2xs rounded-full bg-surface-ivory font-caption text-caption font-bold text-stock-sage">تسویه‌شده</span>
          </div>
        </div>
      </div>

      <div className="bg-surface-ivory rounded-xl p-space-md shadow-[0_2px_12px_rgba(56,37,30,0.04)] flex flex-col sm:flex-row items-center justify-between gap-space-md">
        <div className="flex items-center gap-space-sm w-full sm:w-auto">
          <Link
            to={`/invoice/${order.id}`}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-space-xs px-space-xl py-space-sm rounded-full bg-accent-terracotta-deep text-on-primary font-label-md text-label-md font-semibold hover:bg-primary shadow-[0_4px_14px_rgba(142,76,55,0.25)] hover:shadow-[0_6px_20px_rgba(142,76,55,0.35)] transition-all transform hover:-translate-y-0.5 active:translate-y-0"
          >
            <Icon name="picture_as_pdf" className="text-[20px]" />
            <span>مشاهده و دانلود فاکتور رسمی</span>
          </Link>
        </div>
        <div className="flex items-center gap-space-md w-full sm:w-auto justify-center sm:justify-end">
          <Link className="inline-flex items-center gap-space-2xs text-text-roasted hover:text-accent-terracotta font-label-md text-label-md font-medium transition-colors" to="/account/orders">
            <Icon name="arrow_forward" className="text-[18px]" />
            <span>بازگشت به لیست سفارش‌ها</span>
          </Link>
        </div>
      </div>
    </section>
  )
}
