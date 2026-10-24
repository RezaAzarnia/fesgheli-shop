import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Icon } from '../components/common/Icon'
import { FREE_SHIPPING_THRESHOLD, useShop } from '../context/shop'
import { cx, formatPrice, toFa } from '../lib/format'

/** «/cart» — ui/v2. */
export function CartPage() {
  const { cart, totals, setQty, removeLine, promoCode, applyPromo } = useShop()
  const navigate = useNavigate()
  const [code, setCode] = useState(promoCode ?? '')
  const [codeError, setCodeError] = useState(false)
  const [removing, setRemoving] = useState<string | null>(null)

  const remove = (id: string) => {
    setRemoving(id)
    window.setTimeout(() => {
      removeLine(id)
      setRemoving(null)
    }, 250)
  }

  const onApply = () => {
    if (code.trim().length < 2) return
    setCodeError(!applyPromo(code))
  }

  const paid = totals.subtotal - totals.discount
  const remaining = Math.max(0, FREE_SHIPPING_THRESHOLD - paid)

  return (
    <main className="theme-cart main-trim w-full pt-8 lg:pt-4 pb-20 min-h-[calc(100vh-280px)]">
      <div className="max-w-7xl mx-auto px-4 md:px-8">
        {/* THREE-STEP CHECKOUT PROGRESS INDICATOR */}
        <div className="w-full max-w-xl mx-auto mb-10 select-none">
          <div className="relative flex items-center justify-between">
            <div className="absolute top-1/2 -translate-y-1/2 right-[18%] left-[50%] h-[2px] bg-border-warm -z-0"></div>
            <div className="absolute top-1/2 -translate-y-1/2 right-[50%] left-[18%] h-[2px] bg-border-warm -z-0"></div>
            <div className="relative z-10 flex flex-col items-center gap-1.5">
              <div className="w-10 h-10 rounded-full bg-accent-terracotta text-white flex items-center justify-center font-bold text-sm shadow-sm ring-4 ring-surface-page">
                <Icon name="shopping_bag" className="text-[20px]" />
              </div>
              <span className="font-vazir-step-label font-bold text-accent-terracotta">۱. سبد خرید</span>
            </div>
            <div className="relative z-10 flex flex-col items-center gap-1.5">
              <div className="w-10 h-10 rounded-full bg-surface-secondary text-text-muted border border-border-warm flex items-center justify-center font-medium text-sm ring-4 ring-surface-page">
                <Icon name="local_shipping" className="text-[19px]" />
              </div>
              <span className="font-vazir-step-label font-medium text-text-muted">۲. مشخصات ارسال</span>
            </div>
            <div className="relative z-10 flex flex-col items-center gap-1.5">
              <div className="w-10 h-10 rounded-full bg-surface-secondary text-text-muted border border-border-warm flex items-center justify-center font-medium text-sm ring-4 ring-surface-page">
                <Icon name="credit_card" className="text-[19px]" />
              </div>
              <span className="font-vazir-step-label font-medium text-text-muted">۳. پرداخت نهایی</span>
            </div>
          </div>
        </div>

        <nav className="flex items-center gap-1.5 text-xs text-text-muted mb-6 select-none">
          <Link className="hover:text-accent-terracotta transition-colors" to="/">خانه</Link>
          <span className="text-border-warm">/</span>
          <Link className="hover:text-accent-terracotta transition-colors" to="/shop">فروشگاه</Link>
          <span className="text-border-warm">/</span>
          <span className="text-text-espresso font-medium">سبد خرید</span>
        </nav>

        {cart.length > 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            <section className="lg:col-span-8 flex flex-col gap-4">
              <div className="flex items-center justify-between pb-3 border-b border-border-warm/70">
                <div className="flex items-baseline gap-2">
                  <h1 className="font-vazir-page-title text-[#38251E]">سبد خرید</h1>
                  <span className="text-xs md:text-sm text-text-muted">
                    (<span className="font-bold text-accent-terracotta">{toFa(totals.count)}</span> کالا)
                  </span>
                </div>
                <Link className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-accent-terracotta hover:text-accent-terracotta-deep transition-colors" to="/shop">
                  <span>ادامه خرید از فروشگاه</span> <Icon name="arrow_left_alt" className="text-[16px]" />
                </Link>
              </div>

              <div className="bg-surface-secondary/70 border border-border-warm/80 rounded-xl p-3.5 flex items-center justify-between gap-2 text-xs text-text-espresso">
                <div className="flex items-center gap-2">
                  <Icon name="verified" className="text-accent-terracotta text-[18px]" />
                  <span>
                    {totals.freeShipping
                      ? 'ارسال این سفارش رایگان است (خرید بالای ۸۰۰ هزار تومان).'
                      : `با ${formatPrice(remaining)} تومان خرید بیشتر، ارسال این سفارش رایگان می‌شود.`}
                  </span>
                </div>
                {totals.freeShipping && (
                  <span className="text-[11px] font-bold text-stock-in bg-stock-in-bg px-2.5 py-0.5 rounded-full border border-stock-in/20 shrink-0">ارسال رایگان</span>
                )}
              </div>

              <div className="flex flex-col gap-3.5">
                {cart.map((row) => {
                  const href = `/product/${row.slug}`
                  return (
                    <div
                      key={row.id}
                      className="bg-surface-card rounded-2xl p-4 md:p-5 border border-border-warm/80 shadow-xs hover:border-border-warm transition-all duration-200"
                      style={removing === row.id ? { opacity: 0, transform: 'scale(0.96)', transition: 'all 0.25s ease' } : undefined}
                    >
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-4 flex-1 min-w-0 w-full sm:w-auto">
                          <Link to={href} className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-surface-secondary/60 shrink-0 border border-border-warm/70">
                            <img alt={row.product.name} className="w-full h-full object-cover" src={row.product.image} />
                          </Link>
                          <div className="flex flex-col gap-1 min-w-0">
                            <Link className="font-vazir-product-title text-text-espresso hover:text-accent-terracotta transition-colors truncate" to={href}>
                              {row.product.name}
                            </Link>
                            <div className="flex flex-wrap items-center gap-1.5 font-vazir-product-spec text-text-muted">
                              <span>رنگ: {row.color}</span>
                              <span className="text-border-warm">•</span>
                              <span>سایز: {row.size}</span>
                            </div>
                            <span className={cx('text-[12px] font-medium flex items-center gap-1 mt-0.5', row.product.inStock ? 'text-stock-in' : 'text-badge-discount')}>
                              <span className={cx('w-1.5 h-1.5 rounded-full', row.product.inStock ? 'bg-stock-in' : 'bg-badge-discount')}></span>
                              {row.product.inStock ? 'آماده ارسال' : 'ناموجود'}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center justify-between sm:justify-end gap-4 w-full sm:w-auto pt-3 sm:pt-0 border-t sm:border-t-0 border-border-warm/50">
                          <div className="flex flex-col items-start sm:items-end">
                            <div className="flex items-baseline gap-1 font-vazir-product-price text-accent-terracotta">
                              <span className="price-num font-semibold">{formatPrice(row.product.price)}</span>
                              <span className="text-[12px] text-text-espresso font-medium">تومان</span>
                            </div>
                            {row.product.compareAt && <span className="font-vazir-struck-price text-text-muted line-through price-num">{formatPrice(row.product.compareAt)}</span>}
                          </div>
                          <div className="inline-flex items-center bg-surface-secondary rounded-full p-1 border border-border-warm shadow-xs">
                            <button
                              aria-label="افزایش"
                              className="w-6 h-6 rounded-full bg-surface-card hover:bg-surface-page text-text-espresso flex items-center justify-center transition-all active:scale-95"
                              type="button"
                              onClick={() => setQty(row.id, row.qty + 1)}
                            >
                              <Icon name="add" className="text-[14px]" />
                            </button>
                            <span className="w-7 text-center text-xs font-bold text-text-espresso select-none price-num">{toFa(row.qty)}</span>
                            <button
                              aria-label="کاهش"
                              className="w-6 h-6 rounded-full bg-surface-card hover:bg-surface-page text-text-espresso flex items-center justify-center transition-all active:scale-95"
                              type="button"
                              onClick={() => (row.qty <= 1 ? remove(row.id) : setQty(row.id, row.qty - 1))}
                            >
                              <Icon name="remove" className="text-[14px]" />
                            </button>
                          </div>
                          <button
                            aria-label="حذف"
                            className="w-8 h-8 rounded-full text-text-muted hover:text-badge-discount hover:bg-badge-discount-bg flex items-center justify-center transition-colors shrink-0"
                            title="حذف از سبد"
                            type="button"
                            onClick={() => remove(row.id)}
                          >
                            <Icon name="delete_outline" className="text-[18px]" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
              <div className="sm:hidden pt-2">
                <Link className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-terracotta" to="/shop">
                  <Icon name="arrow_forward" className="text-[17px]" />
                  <span>ادامه خرید از فروشگاه</span>
                </Link>
              </div>
            </section>

            <aside className="lg:col-span-4 lg:sticky top-40">
              <div className="bg-[#FFFBF7] rounded-2xl p-6 border border-[#E9D9CA] shadow-xs">
                <div className="flex items-center justify-between pb-3 border-b border-[#E9D9CA]">
                  <h2 className="font-vazir-section-title text-[#38251E]">خلاصه فاکتور سفارش</h2>
                  <span className="bg-[#F7EDE2] text-[#38251E] font-medium text-[12px] px-2.5 py-0.5 rounded-full border border-[#E9D9CA]">{toFa(totals.count)} کالا</span>
                </div>
                <div className="mt-4 mb-5">
                  <label className="block font-vazir-summary-label text-[#7A695C] mb-2" htmlFor="couponCodeInput">کد تخفیف دارید؟</label>
                  <div className="flex items-center gap-2">
                    <input
                      className="flex-1 min-w-0 bg-[#FAF2E9] border border-[#E9D9CA] rounded-xl px-3 py-2 text-[14px] text-[#38251E] placeholder-[#7A695C]/60 outline-none focus:border-[#AE6047]"
                      id="couponCodeInput"
                      placeholder="کد تخفیف خود را وارد کنید..."
                      type="text"
                      value={code}
                      onChange={(e) => {
                        setCode(e.target.value)
                        setCodeError(false)
                      }}
                      onKeyDown={(e) => e.key === 'Enter' && onApply()}
                    />
                    <button className="bg-[#AE6047] text-white px-4 py-2 rounded-xl text-[14px] font-semibold hover:bg-[#8F3E29] transition-colors shrink-0" type="button" onClick={onApply}>
                      اعمال
                    </button>
                  </div>
                  {promoCode && !codeError && <div className="text-[12px] text-stock-in mt-2 font-medium">کد تخفیف ۵۰,۰۰۰ تومانی با موفقیت اعمال شد.</div>}
                  {codeError && <div className="text-[12px] text-badge-discount mt-2 font-medium">این کد تخفیف معتبر نیست.</div>}
                </div>
                <div className="space-y-3 py-4 border-t border-[#E9D9CA]">
                  <div className="flex items-center justify-between">
                    <span className="font-vazir-summary-label text-[#7A695C]">قیمت کالاها</span>
                    <span className="font-semibold text-[15px] text-[#38251E] whitespace-nowrap">
                      <span className="price-num">{formatPrice(totals.subtotal)}</span> تومان
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-vazir-summary-label text-[#7A695C]">سود شما از خرید</span>
                    <span className="font-semibold text-[15px] text-[#AE6047] whitespace-nowrap">
                      <span className="price-num">{formatPrice(totals.discount)}-</span> تومان
                    </span>
                  </div>
                  {totals.promo > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="font-vazir-summary-label text-[#7A695C]">تخفیف کد تخفیف</span>
                      <span className="font-semibold text-[15px] text-[#AE6047] whitespace-nowrap">{formatPrice(totals.promo)}- تومان</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="font-vazir-summary-label text-[#7A695C]">هزینه ارسال</span>
                    {totals.freeShipping ? (
                      <span className="font-bold text-[#4F7359] bg-[#EFF5F1] px-2.5 py-0.5 rounded text-[13px]">رایگان (سفارش بالای ۸۰۰ ت)</span>
                    ) : (
                      <span className="font-semibold text-[15px] text-[#38251E] whitespace-nowrap">{formatPrice(totals.shipping)} تومان</span>
                    )}
                  </div>
                </div>
                <div className="pt-4 border-t border-[#E9D9CA] mb-5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-bold text-[16px] text-[#38251E]">مبلغ نهایی قابل پرداخت:</span>
                    <div className="flex items-baseline gap-1.5 whitespace-nowrap">
                      <span className="font-vazir-final-amount text-[#AE6047] price-num">{formatPrice(totals.total)}</span>
                      <span className="text-[14px] font-medium text-[#38251E]">تومان</span>
                    </div>
                  </div>
                </div>
                <div className="flex flex-col gap-2.5">
                  <button
                    className="w-full bg-[#AE6047] hover:bg-[#8F3E29] text-white font-vazir-primary-btn py-3 px-4 rounded-xl flex items-center justify-center gap-2 shadow-sm transition-colors"
                    type="button"
                    onClick={() => navigate('/checkout/shipping')}
                  >
                    <span>ادامه جهت تسویه‌حساب</span>
                    <Icon name="arrow_back" className="text-[18px]" />
                  </button>
                  <Link className="text-center text-[14px] text-[#7A695C] hover:text-[#AE6047] py-1 transition-colors font-medium" to="/shop">
                    ادامه خرید از فروشگاه
                  </Link>
                </div>
              </div>
            </aside>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center text-center py-20 px-4 max-w-md mx-auto">
            <div className="w-20 h-20 rounded-full bg-surface-secondary text-text-muted flex items-center justify-center mb-4 border border-border-warm shadow-xs">
              <Icon name="shopping_bag" className="text-[36px] text-accent-caramel" />
            </div>
            <h2 className="text-xl font-bold text-text-espresso mb-2">سبد خرید شما در حال حاضر خالی است</h2>
            <p className="text-xs text-text-muted leading-relaxed mb-6">می‌توانید از کالکشن‌های دست‌دوز و لطیف نوزادی و کودک دیدن کنید و لباس‌های مورد علاقه نوزاد را برگزینید.</p>
            <Link className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-accent-terracotta text-white text-xs font-bold hover:bg-accent-terracotta-deep shadow-sm transition-all" to="/shop">
              <Icon name="storefront" className="text-[18px]" />
              <span>مشاهده محصولات فروشگاه</span>
            </Link>
          </div>
        )}
      </div>
    </main>
  )
}
