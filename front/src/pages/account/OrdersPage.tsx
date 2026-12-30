import { useState } from 'react'
import { Link } from 'react-router'
import { useMineHere } from '../../context/account'
import { itemVariant, orderDestination } from '../../lib/account'
import { cx, formatPrice, toFa } from '../../lib/format'
import { hasInvoice, orderStatusLabel } from '../../lib/orders'
import type { Order, OrderStatus } from '../../types'

type Filter = 'all' | 'ended' | OrderStatus
const fits = (o: Order, f: Filter) => f === 'all' || (f === 'ended' ? o.status === 'cancelled' || o.status === 'expired' : f === 'awaiting-payment' ? o.status === f || o.status === 'review' : o.status === f)

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'همه سفارش‌ها' },
  { id: 'processing', label: 'در حال آماده‌سازی' },
  { id: 'delivered', label: 'تحویل‌شده' },
  { id: 'shipped', label: 'ارسال‌شده' },
  { id: 'awaiting-payment', label: 'در انتظار پرداخت' },
  { id: 'ended', label: 'لغوشده و پایان‌یافته' },
]

const DOC_ICON =
  'M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z'
const TRUCK_ICON =
  'M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 00-3.213-9.193 2.056 2.056 0 00-1.58-.86H14.25M16.5 18.75h-2.25m0-11.25V3.375c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v10.875'

function OrderCard({ order }: { order: Order }) {
  const active = order.status === 'processing'
  const count = order.items.length
  return (
    <div className="bg-surface-ivory rounded-[20px] p-5 md:p-6 border border-border-warm shadow-boutique flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border-warm/60">
        <div className="flex flex-wrap items-center gap-4 sm:gap-6">
          <div>
            <span className="block text-[11px] text-text-cocoa mb-0.5">شماره سفارش</span>
            <span className="text-xs sm:text-sm font-bold text-text-espresso font-mono">{toFa(order.id)}</span>
          </div>
          <div className="w-px h-6 bg-border-warm hidden sm:block"></div>
          <div>
            <span className="block text-[11px] text-text-cocoa mb-0.5">تاریخ ثبت</span>
            <span className="text-xs sm:text-sm font-medium text-text-roasted">{active ? `${order.date} — ساعت ${order.time}` : order.date}</span>
          </div>
          <div className="w-px h-6 bg-border-warm hidden sm:block"></div>
          <div>
            <span className="block text-[11px] text-text-cocoa mb-0.5">مبلغ سفارش</span>
            <span className="text-xs sm:text-sm font-bold text-accent-terracotta">
              {formatPrice(order.total)} <span className="text-[10px] font-normal text-text-cocoa">تومان</span>
            </span>
          </div>
        </div>
        {active ? (
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-stock-sage-bg text-stock-sage text-xs font-semibold border border-stock-sage/20">
            <span className="w-2 h-2 rounded-full bg-stock-sage animate-pulse"></span>
            {orderStatusLabel.processing}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-cream text-text-roasted text-xs font-semibold border border-border-warm">
            {hasInvoice(order) && (
              <svg className="w-3.5 h-3.5 text-stock-sage stroke-current fill-none stroke-2" viewBox="0 0 24 24">
                <path d="M4.5 12.75l6 6 9-13.5" strokeLinecap="round" strokeLinejoin="round"></path>
              </svg>
            )}
            {orderStatusLabel[order.status]}
          </span>
        )}
      </div>

      <div className="flex flex-col gap-2.5">
        <span className="text-[11px] text-text-cocoa font-medium">اقلام سفارش ({toFa(count)} قلم کالا):</span>
        <div className={count >= 3 ? 'grid grid-cols-1 md:grid-cols-3 gap-3' : count === 2 ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'max-w-md'}>
          {order.items.map((item) => {
            return (
              <Link
                key={item.key}
                to={item.slug ? `/product/${item.slug}` : `/account/orders/${order.id}`}
                className="flex items-center gap-3 p-2.5 rounded-xl bg-surface-cream/45 border border-border-warm/50"
              >
                <img alt={item.name} className="w-20 h-20 rounded-xl object-cover bg-surface-sand shrink-0 border border-border-warm/70 shadow-sm" src={item.image} />
                <div className="flex flex-col justify-between min-w-0 flex-1 py-0.5">
                  <span className="text-xs font-bold text-text-espresso truncate" title={item.name}>
                    {item.name}
                  </span>
                  <span className="text-[11px] text-text-cocoa mt-0.5 truncate">{itemVariant(item)}</span>
                  <div className="flex items-center justify-between mt-1 text-[11px]">
                    <span className="text-text-cocoa">تعداد: {toFa(item.qty)}</span>
                    <span className="font-bold text-text-roasted">{formatPrice(item.unitPrice * item.qty)} تومان</span>
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        {active ? (
          <span className="text-[11px] text-text-cocoa flex items-center gap-1.5">
            <svg className="w-3.5 h-3.5 text-stock-sage stroke-current fill-none stroke-2" viewBox="0 0 24 24">
              <path d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" strokeLinecap="round" strokeLinejoin="round"></path>
              <path d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" strokeLinecap="round" strokeLinejoin="round"></path>
            </svg>
            <span>مقصد: {orderDestination(order)}</span>
          </span>
        ) : (
          <span className="text-[11px] text-text-cocoa flex items-center gap-1.5">
            <svg className="w-3.5 h-3.5 text-accent-terracotta stroke-current fill-none stroke-2" viewBox="0 0 24 24">
              <path d={TRUCK_ICON} strokeLinecap="round" strokeLinejoin="round"></path>
            </svg>
            <span>{order.trackingCode ? `کد رهگیری مرسوله: ${toFa(order.trackingCode)}` : `مقصد: ${orderDestination(order)}`}</span>
          </span>
        )}
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {hasInvoice(order) && (
            <Link
              to={`/invoice/${order.id}`}
              className="px-3.5 py-1.5 rounded-full border border-accent-terracotta text-accent-terracotta hover:bg-accent-terracotta/5 text-xs font-medium transition-colors flex items-center gap-1.5"
            >
              <svg className="w-3.5 h-3.5 stroke-current fill-none stroke-2" viewBox="0 0 24 24">
                <path d={DOC_ICON} strokeLinecap="round" strokeLinejoin="round"></path>
              </svg>
              <span>دانلود فاکتور</span>
            </Link>
          )}
          <Link
            to={`/account/orders/${order.id}`}
            className="px-4 py-1.5 rounded-full bg-accent-terracotta hover:bg-accent-terracotta-deep text-white text-xs font-semibold shadow-boutique-sm transition-colors flex items-center gap-1.5"
          >
            <span>مشاهده جزئیات سفارش</span>
            <svg className="w-3.5 h-3.5 stroke-current fill-none stroke-2" viewBox="0 0 24 24">
              <path d="M15.75 19.5L8.25 12l7.5-7.5" strokeLinecap="round" strokeLinejoin="round"></path>
            </svg>
          </Link>
        </div>
      </div>
    </div>
  )
}

/** «/account/orders» — ui/_15. */
export function OrdersPage() {
  const { orders, orderCount } = useMineHere()
  const [filter, setFilter] = useState<Filter>('all')
  const count = (f: Filter) => orders.filter((o) => fits(o, f)).length
  const visible = orders.filter((o) => fits(o, filter))

  return (
    <>
      <div className="bg-surface-ivory rounded-[20px] p-6 sm:p-7 border border-border-warm shadow-boutique flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1.5 max-w-xl">
          <div className="flex items-center gap-2.5">
            <span className="w-1.5 h-5 bg-accent-terracotta rounded-full"></span>
            <h1 className="text-lg sm:text-xl font-bold text-text-espresso">سفارش‌های من</h1>
            <span className="px-2.5 py-0.5 rounded-full bg-surface-cream text-accent-terracotta text-xs font-semibold border border-border-warm/70 mr-1">مجموع: {toFa(orderCount)} سفارش</span>
          </div>
          <p className="text-xs sm:text-sm text-text-cocoa leading-relaxed">سفارش‌هات رو ببین و از وضعیت هر کدوم باخبر شو.</p>
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs select-none" role="tablist">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={cx(
              'px-4 py-2 rounded-full shrink-0 transition-colors',
              filter === f.id
                ? 'bg-accent-terracotta text-white font-semibold shadow-boutique-sm'
                : 'bg-surface-ivory hover:bg-surface-cream text-text-cocoa hover:text-text-espresso border border-border-warm font-medium',
            )}
          >
            {f.label} ({toFa(count(f.id))})
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-5">
        {visible.map((o) => (
          <OrderCard key={o.id} order={o} />
        ))}
        {visible.length === 0 && (
          <div className="bg-surface-ivory rounded-[20px] p-10 border border-border-warm shadow-boutique text-center text-xs text-text-cocoa">سفارشی در این وضعیت وجود ندارد.</div>
        )}
      </div>
    </>
  )
}
