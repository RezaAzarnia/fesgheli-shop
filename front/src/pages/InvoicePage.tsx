import { Link, Navigate, useLocation, useParams } from 'react-router'
import { useAccount } from '../context/account'
import { orderTotals } from '../data/account'
import { getProduct } from '../data/products'
import { itemVariant } from '../lib/account'
import { formatPercent, formatPhone, formatPrice, toFa } from '../lib/format'
import { toPersianWords } from '../lib/numberWords'
import { NotFoundPage } from './NotFoundPage'

// Decorative barcode from ui/_5 (x position, width).
const BARS: [number, number][] = [
  [0, 3], [5, 2], [10, 5], [18, 2], [23, 4], [30, 1], [34, 6], [43, 3], [49, 2], [54, 5], [62, 3], [68, 4],
  [75, 2], [80, 6], [89, 2], [94, 4], [101, 2], [106, 5], [114, 3], [120, 4], [127, 2], [132, 5], [140, 2], [145, 4],
]

const CHECK_CIRCLE =
  'M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z'

/**
 * «/invoice/:orderId» — ui/_5 (the version with product photographs; ui/pdf is an
 * alternative export kept as reference). «دانلود PDF» and «چاپ فاکتور» open the
 * browser print dialog, where the invoice can be saved as PDF.
 */
export function InvoicePage() {
  const { orderId } = useParams()
  const { pathname } = useLocation()
  const { getOrder, loggedIn } = useAccount()
  if (!loggedIn) return <Navigate to={`/auth/login?next=${encodeURIComponent(pathname)}`} replace />
  const order = getOrder(orderId)
  if (!order) return <NotFoundPage />

  const t = orderTotals(order)

  return (
    <main className="invoice-page tw-forms main-trim w-full bg-bg-canvas">
      <div className="flex flex-col w-full">
        <section className="no-print w-full py-6 px-4 md:px-margin-tablet lg:px-margin-desktop bg-surface-container-low border-b border-[#E6DDD0]">
          <div className="max-w-[860px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3 w-full sm:w-auto">
              <Link
                className="inline-flex items-center gap-2 h-11 px-5 rounded-full bg-surface-sand hover:bg-surface-cream text-text-espresso transition-colors font-label-md text-label-md shadow-sm"
                to={`/account/orders/${order.id}`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M5 12h14M12 5l7 7-7 7"></path>
                </svg>
                <span>بازگشت به سفارش</span>
              </Link>
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-stock-sage-bg text-stock-sage font-label-sm text-label-sm font-medium">
                <span className="w-2 h-2 rounded-full bg-stock-sage"></span>
                <span>فاکتور رسمی • تسویه‌شده</span>
              </div>
            </div>
            <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
              <button
                className="inline-flex items-center gap-2 h-11 px-5 rounded-full bg-surface-ivory hover:bg-surface-cream text-accent-terracotta border border-border-warm transition-colors font-label-md text-label-md shadow-sm"
                type="button"
                title="در پنجره چاپ، گزینه «ذخیره به‌عنوان PDF» را انتخاب کنید"
                onClick={() => window.print()}
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"></path>
                </svg>
                <span>دانلود PDF</span>
              </button>
              <button
                className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-accent-terracotta-deep hover:bg-primary text-on-primary transition-colors font-label-md text-label-md shadow-md hover:shadow-lg font-medium"
                type="button"
                onClick={() => window.print()}
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path>
                  <rect height="8" width="12" x="6" y="14"></rect>
                </svg>
                <span>چاپ فاکتور</span>
              </button>
            </div>
          </div>
        </section>

        <div className="w-full py-8 md:py-12 px-4 md:px-6 flex justify-center bg-bg-canvas print:bg-white print:p-0">
          <article
            className="w-full max-w-[860px] bg-surface-container-lowest rounded-2xl shadow-sm border border-[#E6DDD0] p-4 sm:p-10 text-on-surface flex flex-col gap-6 sm:gap-8 print-color-adjust"
            id="printable-invoice"
          >
            <header className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 pb-6 bg-surface-container-low rounded-xl p-5 border border-[#E6DDD0]/60">
              <div className="flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-full bg-surface-sand flex items-center justify-center text-accent-terracotta shadow-sm shrink-0 font-extrabold text-base border border-border-warm">فسقلی</div>
                <div className="flex flex-col gap-1">
                  <h1 className="font-headline-md text-headline-md text-text-espresso font-bold tracking-tight">فسقلی</h1>
                  <p className="font-caption text-caption text-text-cocoa">پوشاک لطیف نوزاد و کودک • شناسه صنفی: ۸۴۹۲۹۳۴</p>
                </div>
              </div>
              <div className="text-right md:text-center flex flex-col gap-1">
                <span className="font-headline-sm text-headline-sm text-accent-terracotta font-bold">فاکتور فروش کالا و خدمات</span>
                <span className="font-label-sm text-label-sm text-text-cocoa">
                  تاریخ صدور: {order.date} — ساعت {order.time}
                </span>
              </div>
              <div className="flex flex-col items-start md:items-end gap-2 shrink-0">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-stock-sage-bg text-stock-sage font-label-sm text-label-sm font-medium">
                  <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                    <path clipRule="evenodd" d={CHECK_CIRCLE} fillRule="evenodd"></path>
                  </svg>
                  <span>پرداخت موفق و تسویه‌شده</span>
                </div>
                <div className="font-body-sm text-body-sm text-text-espresso">
                  <span>شماره فاکتور: </span>
                  <span className="font-bold tracking-wider font-mono">{toFa(order.id)}</span>
                </div>
                <div aria-label="بارکد رهگیری فاکتور" className="pt-1 opacity-80">
                  <svg className="h-7 w-36 text-text-espresso" fill="currentColor" preserveAspectRatio="none" viewBox="0 0 150 30">
                    {BARS.map(([x, w]) => (
                      <rect key={x} height="30" width={w} x={x} y="0"></rect>
                    ))}
                  </svg>
                </div>
              </div>
            </header>

            <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-surface-cream rounded-xl p-4 flex flex-col gap-2.5 border border-[#E6DDD0]/70">
                <div className="flex items-center gap-2 pb-2 border-b border-border-warm/60">
                  <svg className="w-5 h-5 text-accent-terracotta shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
                    <polyline points="9 22 9 12 15 12 15 22"></polyline>
                  </svg>
                  <h2 className="font-headline-sm text-headline-sm text-text-espresso font-semibold">مشخصات فروشنده</h2>
                </div>
                <div className="grid grid-cols-3 gap-y-1.5 font-body-sm text-body-sm">
                  <span className="text-text-cocoa">نام واحد تجاری:</span>
                  <span className="col-span-2 text-text-espresso font-medium">بوتیک اینترنتی فسقلی</span>
                  <span className="text-text-cocoa">نشانی:</span>
                  <span className="col-span-2 text-text-espresso">تهران، خیابان ملاصدرا، پلاک ۱۸</span>
                  <span className="text-text-cocoa">تلفن:</span>
                  <span className="col-span-2 text-text-espresso font-mono">۰۲۱-۸۸۹۹۰۰۱۱ | info@fesgholi.ir</span>
                  <span className="text-text-cocoa">استاندارد:</span>
                  <span className="col-span-2 text-stock-sage font-medium">گواهی استاندارد الیاف طبیعی و لطیف کودک</span>
                </div>
              </div>
              <div className="bg-surface-sand rounded-xl p-4 flex flex-col gap-2.5 border border-[#E6DDD0]/70">
                <div className="flex items-center gap-2 pb-2 border-b border-border-warm/60">
                  <svg className="w-5 h-5 text-accent-terracotta shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                    <circle cx="12" cy="10" r="3"></circle>
                  </svg>
                  <h2 className="font-headline-sm text-headline-sm text-text-espresso font-semibold">مشخصات خریدار و تحویل</h2>
                </div>
                <div className="grid grid-cols-3 gap-y-1.5 font-body-sm text-body-sm">
                  <span className="text-text-cocoa">تحویل‌گیرنده:</span>
                  <span className="col-span-2 text-text-espresso font-medium">{order.shipTo.recipient}</span>
                  <span className="text-text-cocoa">شماره تماس:</span>
                  <span className="col-span-2 text-text-espresso font-mono">{formatPhone(order.shipTo.phone)}</span>
                  <span className="text-text-cocoa">کد پستی:</span>
                  <span className="col-span-2 text-text-espresso font-mono">{toFa(order.shipTo.postalCode)}</span>
                  <span className="text-text-cocoa">نشانی تحویل:</span>
                  <span className="col-span-2 text-text-espresso leading-relaxed">{order.shipTo.address}</span>
                  <span className="text-text-cocoa">شیوه تحویل:</span>
                  <span className="col-span-2 text-accent-terracotta font-medium">
                    {order.shippingMethod} ({order.deliverySlot})
                  </span>
                </div>
              </div>
            </section>

            <section className="overflow-x-auto rounded-xl border border-[#E6DDD0]">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="bg-surface-container text-text-espresso font-label-md text-label-md">
                    <th className="py-3 px-3.5 text-center w-12">ردیف</th>
                    <th className="py-3 px-4">شرح کالا یا خدمات</th>
                    <th className="py-3 px-3">مشخصات</th>
                    <th className="py-3 px-3 text-center">تعداد</th>
                    <th className="py-3 px-3.5 text-left">قیمت واحد (تومان)</th>
                    <th className="py-3 px-3.5 text-left">تخفیف (تومان)</th>
                    <th className="py-3 px-4 text-left">مبلغ نهایی (تومان)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle font-body-sm text-body-sm bg-white">
                  {order.items.map((item, i) => {
                    const p = getProduct(item.slug)
                    const unit = item.unitCompareAt ?? item.unitPrice
                    const off = (unit - item.unitPrice) * item.qty
                    const percent = Math.round((1 - item.unitPrice / unit) * 100)
                    return (
                      <tr key={item.slug + item.size + item.color} className="hover:bg-surface-cream/40 transition-colors">
                        <td className="py-4 px-3.5 text-center text-text-cocoa">{toFa(i + 1)}</td>
                        <td className="py-4 px-4">
                          <div className="flex items-center gap-3.5">
                            <img alt={p?.name} className="w-14 h-14 rounded-lg object-cover border border-[#E6DDD0] shrink-0 shadow-sm" src={p?.image} />
                            <div className="flex flex-col gap-0.5">
                              <span className="font-title-card text-title-card text-text-espresso font-semibold">{p?.name}</span>
                              <span className="font-caption text-caption text-text-cocoa">{item.detail ?? p?.caption}</span>
                            </div>
                          </div>
                        </td>
                        <td className="py-4 px-3 text-text-cocoa">{itemVariant(item)}</td>
                        <td className="py-4 px-3 text-center font-medium text-text-espresso">{toFa(item.qty)}</td>
                        <td className="py-4 px-3.5 text-left font-mono">{formatPrice(unit)}</td>
                        <td className="py-4 px-3.5 text-left font-mono text-badge-discount">{off > 0 ? `${formatPrice(off)} (${formatPercent(percent)})` : '۰'}</td>
                        <td className="py-4 px-4 text-left font-mono font-bold text-text-espresso">{formatPrice(item.unitPrice * item.qty)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </section>

            <section className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 items-start avoid-break">
              <div className="bg-surface-ivory rounded-xl p-5 border border-[#E6DDD0] flex flex-col justify-between gap-4 h-full">
                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-2 pb-2.5 border-b border-border-warm/70">
                    <svg className="w-5 h-5 text-accent-terracotta shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <rect height="16" rx="2" width="22" x="1" y="4"></rect>
                      <line x1="1" x2="23" y1="10" y2="10"></line>
                    </svg>
                    <h3 className="font-title-card text-title-card text-text-espresso font-semibold">اطلاعات پرداخت و تراکنش بانکی</h3>
                  </div>
                  <div className="grid grid-cols-3 gap-y-2 font-body-sm text-body-sm">
                    <span className="text-text-cocoa">درگاه پرداخت:</span>
                    <span className="col-span-2 text-text-espresso font-medium">{order.payment.gateway}</span>
                    <span className="text-text-cocoa">شماره پیگیری:</span>
                    <span className="col-span-2 text-text-espresso font-mono font-bold">{toFa(order.payment.trackingCode)}</span>
                    <span className="text-text-cocoa">شماره مرجع بانکی:</span>
                    <span className="col-span-2 text-text-espresso font-mono">{toFa(order.payment.referenceCode)}</span>
                    <span className="text-text-cocoa">شماره کارت واریز:</span>
                    <span className="col-span-2 text-text-espresso font-mono">{toFa(order.payment.maskedCard)}</span>
                    <span className="text-text-cocoa">زمان ثبت تراکنش:</span>
                    <span className="col-span-2 text-text-espresso">{order.payment.paidAt}</span>
                    <span className="text-text-cocoa">وضعیت حساب:</span>
                    <span className="col-span-2 text-stock-sage font-medium flex items-center gap-1.5">
                      <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                        <path clipRule="evenodd" d={CHECK_CIRCLE} fillRule="evenodd"></path>
                      </svg>
                      <span>تراکنش تاییدشده و تسویه‌شده</span>
                    </span>
                  </div>
                </div>
              </div>
              <div className="bg-surface-cream rounded-xl p-5 border border-[#E6DDD0] flex flex-col gap-3 font-body-sm text-body-sm">
                <div className="flex items-center gap-2 pb-2 border-b border-border-warm/70">
                  <svg className="w-5 h-5 text-accent-terracotta shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1z"></path>
                    <line x1="8" x2="16" y1="8" y2="8"></line>
                    <line x1="8" x2="16" y1="12" y2="12"></line>
                    <line x1="8" x2="13" y1="16" y2="16"></line>
                  </svg>
                  <h3 className="font-title-card text-title-card text-text-espresso font-semibold">خلاصه مالی و تسویه</h3>
                </div>
                <div className="flex justify-between items-center text-text-espresso">
                  <span className="text-text-cocoa">مجموع بهای اقلام:</span>
                  <span className="font-mono">{formatPrice(t.subtotal)} تومان</span>
                </div>
                {t.discount > 0 && (
                  <div className="flex justify-between items-center text-badge-discount">
                    <span>مجموع تخفیف‌ها:</span>
                    <span className="font-mono font-medium">{formatPrice(t.discount)}- تومان</span>
                  </div>
                )}
                <div className="flex justify-between items-center text-text-espresso">
                  <span className="text-text-cocoa">هزینه ارسال:</span>
                  <span className="font-mono">{t.shipping > 0 ? `${formatPrice(t.shipping)} تومان` : 'رایگان'}</span>
                </div>
                <div className="pt-3 border-t border-border-warm flex flex-col gap-1.5">
                  <div className="flex justify-between items-center">
                    <span className="font-headline-sm text-headline-sm text-text-espresso font-bold">مبلغ کل تسویه‌شده:</span>
                    <span className="font-price-hero text-price-hero text-accent-terracotta font-extrabold">
                      {formatPrice(t.total)} <span className="font-caption text-caption text-text-roasted font-medium">تومان</span>
                    </span>
                  </div>
                  <div className="text-left font-caption text-caption text-text-cocoa pt-0.5">به حروف: {toPersianWords(t.total)} تومان تمام</div>
                </div>
              </div>
            </section>
          </article>
        </div>
      </div>
    </main>
  )
}
