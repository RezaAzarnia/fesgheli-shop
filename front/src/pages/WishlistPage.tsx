import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { getCategory } from '../data/categories'
import { getProduct, product as productBySlug, wishlistRecommendationSlugs } from '../data/products'
import { useShop } from '../context/shop'
import { cx, formatPercent, formatPrice, toFa } from '../lib/format'
import type { Product, WishlistPresentation } from '../types'

type FilterId = 'all' | 'in-stock' | 'discounted'
type SortId = 'newest' | 'discount' | 'price-asc' | 'popular'

const HEART = 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z'
const LEAF = 'M17 8C8 10 5.9 16.17 3.82 21.34L5.71 22l1-2.3C12.8 17.5 19 12 19 8c0-4.42-3.58-8-8-8-3.13 0-5.84 1.8-7.14 4.42l1.79.89C6.46 3.65 8.55 2.2 11 2.2c3.2 0 5.8 2.6 5.8 5.8H17z'
const STAR = 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z'
const SHIELD = 'M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z'
const BAG =
  'M19 6h-2c0-2.76-2.24-5-5-5S7 3.24 7 6H5c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-7-3c1.66 0 3 1.34 3 3H9c0-1.66 1.34-3 3-3zm7 17H5V8h14v12zm-7-8c-1.66 0-3-1.34-3-3H7c0 2.76 2.24 5 5 5s5-2.24 5-5h-2c0 1.66-1.34 3-3 3z'

const FABRIC_BADGE: Record<string, string> = {
  organic: '۱۰۰٪ پنبه ارگانیک',
  merino: '۱۰۰٪ پشم مرینوس',
  waffle: 'بافت وافل تنفس‌پذیر',
  linen: 'کتان شسته‌شده',
}

/** Card details: the approved per-product copy from ui/_1, or the same fields derived from the catalogue. */
function presentation(p: Product): WishlistPresentation {
  if (p.wishlist) return p.wishlist
  const cat = getCategory(p.categories.find((c) => c !== 'newborn') ?? p.categories[0])
  return {
    typeLabel: cat?.name ?? p.caption,
    stockLabel: p.inStock ? 'موجود در انبار' : 'ناموجود',
    detailLine: `رنگ: ${p.colors[0]?.name ?? '—'} | سایز: ${p.sizeOptions[0] ?? 'تک‌سایز'}`,
    badge: p.discount ? { label: `${formatPercent(p.discount)} تخفیف`, style: 'discount' } : p.isNew ? { label: 'جدید', style: 'collection' } : undefined,
    material: p.fabric ? { label: FABRIC_BADGE[p.fabric], icon: 'leaf' } : undefined,
  }
}

function WishlistCard({ product }: { product: Product }) {
  const { removeWish, addToCart } = useShop()
  const info = presentation(product)
  const href = `/product/${product.slug}`
  return (
    <article className="wishlist-item group flex flex-col justify-between bg-surface-ivory rounded-xl sm:rounded-2xl p-2 sm:p-space-sm shadow-[0_2px_14px_rgba(56,37,30,0.04)] hover:shadow-[0_12px_30px_rgba(56,37,30,0.09)] hover:-translate-y-1 transition-all duration-300 border border-border-subtle">
      <div className="flex flex-col">
        <div className="relative w-full aspect-[4/5] rounded-lg sm:rounded-xl overflow-hidden bg-surface-sand mb-2 sm:mb-space-sm">
          <Link to={href} className="block w-full h-full">
            <img alt={product.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ease-out" src={product.image} loading="lazy" />
          </Link>
          <div className="absolute inset-x-1 sm:inset-x-space-xs top-1 sm:top-space-xs flex items-center justify-between z-10 pointer-events-none">
            {info.badge ? (
              info.badge.style === 'discount' ? (
                <span className="pointer-events-auto inline-flex items-center px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-badge-discount-bg text-badge-discount font-bold text-[10px] sm:text-label-sm shadow-sm border border-badge-discount/10">
                  {info.badge.label}
                </span>
              ) : (
                <span className="pointer-events-auto inline-flex items-center px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-surface-sand text-text-roasted text-[10px] sm:text-label-sm font-semibold shadow-sm border border-border-warm">
                  {info.badge.label}
                </span>
              )
            ) : (
              <span />
            )}
            <button
              aria-label="حذف از علاقه‌مندی‌ها"
              className="pointer-events-auto w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-surface-ivory/95 backdrop-blur-md text-accent-terracotta flex items-center justify-center shadow-md hover:bg-surface-ivory hover:scale-110 active:scale-95 transition-all"
              title="حذف از لیست"
              type="button"
              onClick={() => removeWish(product.slug)}
            >
              <svg className="w-4 h-4 sm:w-5 sm:h-5 fill-accent-terracotta" viewBox="0 0 24 24">
                <path d={HEART}></path>
              </svg>
            </button>
          </div>
          {info.material && (
            <div className="absolute bottom-1 right-1 sm:bottom-space-xs sm:right-space-xs z-10 hidden xs:block">
              {info.material.icon === 'leaf' ? (
                <span className="inline-flex items-center gap-1 px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-stock-sage-bg/95 text-stock-sage font-caption text-[10px] sm:text-caption font-semibold shadow-sm backdrop-blur-sm border border-stock-sage/20">
                  <svg className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-current" viewBox="0 0 24 24">
                    <path d={LEAF}></path>
                  </svg>
                  <span>{info.material.label}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-surface-ivory/90 text-text-espresso font-caption text-[10px] sm:text-caption font-semibold shadow-sm backdrop-blur-sm border border-border-warm">
                  <svg className={cx('w-3 h-3 sm:w-3.5 sm:h-3.5 fill-current', info.material.icon === 'star' ? 'text-accent-terracotta' : 'text-accent-caramel')} viewBox="0 0 24 24">
                    <path d={info.material.icon === 'star' ? STAR : SHIELD}></path>
                  </svg>
                  <span>{info.material.label}</span>
                </span>
              )}
            </div>
          )}
        </div>
        <div className="flex flex-col gap-0.5 sm:gap-1 px-0.5 sm:px-1">
          <div className="flex items-center justify-between text-caption text-text-cocoa text-[10px] sm:text-xs">
            <span>{info.typeLabel}</span>
            <span className="inline-flex items-center gap-1 text-stock-sage font-medium text-[10px] sm:text-[11px]">
              <svg className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-current" viewBox="0 0 24 24">
                <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z"></path>
              </svg>
              <span>{info.stockLabel}</span>
            </span>
          </div>
          <h2 className="font-title-card text-xs sm:text-title-card text-text-espresso line-clamp-1 group-hover:text-accent-terracotta transition-colors mt-0.5">
            <Link to={href}>{product.name}</Link>
          </h2>
          <p className="hidden sm:block font-body-sm text-body-sm text-text-cocoa">{info.detailLine}</p>
        </div>
      </div>
      <div className="mt-2 sm:mt-space-md pt-1.5 sm:pt-space-xs px-0.5 sm:px-1 flex flex-col gap-1 sm:gap-space-xs border-t border-border-subtle/80">
        <div className="flex items-baseline justify-between mb-0.5 sm:mb-1">
          <div className="flex items-baseline gap-1">
            <span className="font-price-card text-xs sm:text-price-card text-accent-terracotta font-bold price-num">{formatPrice(product.price)}</span>
            <span className="font-caption text-[10px] sm:text-caption text-text-roasted">تومان</span>
          </div>
          {product.compareAt ? (
            <span className="text-[10px] sm:text-body-sm text-text-cocoa/60 line-through price-num">{formatPrice(product.compareAt)}</span>
          ) : (
            <span className="text-[10px] sm:text-body-sm text-stock-sage font-medium">{product.inStock ? 'موجود' : 'ناموجود'}</span>
          )}
        </div>
        <button
          className="w-full py-1.5 sm:py-2.5 px-2 sm:px-space-md rounded-lg sm:rounded-full bg-accent-terracotta hover:bg-accent-terracotta-deep text-surface-ivory font-semibold text-[11px] sm:text-label-md text-center transition-all duration-200 flex items-center justify-center gap-1 shadow-sm hover:shadow active:scale-98 disabled:opacity-60"
          type="button"
          disabled={!product.inStock}
          onClick={() => addToCart(product.slug)}
        >
          <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" viewBox="0 0 24 24">
            <path d={BAG}></path>
          </svg>
          <span>افزودن به سبد خرید</span>
        </button>
        <div className="flex items-center justify-between pt-1">
          <Link className="text-text-cocoa hover:text-accent-terracotta text-[10px] sm:text-body-sm transition-colors flex items-center gap-0.5" to={href}>
            <span>مشاهده جزئیات</span>
            <svg className="w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-current fill-none rotate-180" strokeWidth="2" viewBox="0 0 24 24">
              <path d="M5 12h14M12 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round"></path>
            </svg>
          </Link>
          <button className="text-text-cocoa/60 hover:text-error transition-colors p-1" title="حذف کالا" aria-label="حذف کالا" type="button" onClick={() => removeWish(product.slug)}>
            <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-current fill-none" strokeWidth="2" viewBox="0 0 24 24">
              <path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" strokeLinecap="round" strokeLinejoin="round"></path>
            </svg>
          </button>
        </div>
      </div>
    </article>
  )
}

function RecommendationCard({ product }: { product: Product }) {
  const { isWished, toggleWish, addToCart } = useShop()
  const wished = isWished(product.slug)
  const href = `/product/${product.slug}`
  return (
    <div className="bg-surface-ivory rounded-2xl p-space-sm border border-border-subtle shadow-sm hover:shadow-md transition-all group flex flex-col justify-between">
      <div>
        <div className="relative aspect-square rounded-xl overflow-hidden bg-surface-sand mb-space-xs">
          <Link to={href} className="block w-full h-full">
            <img alt={product.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" src={product.image} />
          </Link>
          <button
            aria-label="افزودن به علاقه‌مندی"
            aria-pressed={wished}
            className={cx('absolute top-2 left-2 w-7 h-7 rounded-full bg-surface-ivory/90 hover:text-accent-terracotta flex items-center justify-center transition-all shadow-sm', wished ? 'text-accent-terracotta' : 'text-text-cocoa')}
            type="button"
            onClick={() => toggleWish(product.slug)}
          >
            <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
              <path d={HEART}></path>
            </svg>
          </button>
        </div>
        <span className="font-caption text-[11px] text-text-cocoa">{product.caption}</span>
        <h4 className="font-label-md text-label-md text-text-espresso line-clamp-1 group-hover:text-accent-terracotta transition-colors mt-0.5">
          <Link to={href}>{product.name}</Link>
        </h4>
      </div>
      <div className="flex items-center justify-between mt-space-sm pt-space-xs border-t border-border-subtle">
        <div className="flex items-baseline gap-1">
          <span className="font-price-card text-[15px] text-accent-terracotta">{formatPrice(product.price)}</span>
          <span className="text-[11px] text-text-roasted">تومان</span>
        </div>
        <button
          className="w-8 h-8 rounded-full bg-surface-cream text-accent-terracotta hover:bg-accent-terracotta hover:text-surface-ivory flex items-center justify-center transition-colors shadow-sm"
          title="افزودن سریع"
          aria-label="افزودن سریع به سبد"
          type="button"
          onClick={() => addToCart(product.slug)}
        >
          <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
            <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"></path>
          </svg>
        </button>
      </div>
    </div>
  )
}

/** «/wishlist» — ui/_1 (standalone page, not part of the account sidebar). */
export function WishlistPage() {
  const { wishlist } = useShop()
  const [filter, setFilter] = useState<FilterId>('all')
  const [sort, setSort] = useState<SortId>('newest')

  const items = useMemo(() => {
    const list = wishlist.map(getProduct).filter((p): p is Product => Boolean(p))
    const filtered = list.filter((p) => (filter === 'in-stock' ? p.inStock : filter === 'discounted' ? Boolean(p.discount) : true))
    if (sort === 'discount') return [...filtered].sort((a, b) => (b.discount ?? 0) - (a.discount ?? 0))
    if (sort === 'price-asc') return [...filtered].sort((a, b) => a.price - b.price)
    if (sort === 'popular') return [...filtered].sort((a, b) => b.rating - a.rating)
    return filtered
  }, [wishlist, filter, sort])

  const pill = (id: FilterId, label: string) => (
    <button
      key={id}
      className={
        filter === id
          ? 'filter-pill active-pill px-4 py-1.5 rounded-full bg-accent-terracotta text-surface-ivory text-label-sm font-bold shadow-sm transition-all duration-200'
          : 'filter-pill px-3.5 py-1.5 rounded-full bg-surface-ivory border border-border-warm text-on-surface-variant hover:bg-surface-cream text-label-sm font-medium transition-colors duration-200'
      }
      type="button"
      aria-pressed={filter === id}
      onClick={() => setFilter(id)}
    >
      {label}
    </button>
  )

  return (
    <main className="main-trim tw-forms w-full bg-bg-canvas">
      <div className="flex flex-col w-full">
        <div className="w-full max-w-7xl mx-auto px-margin md:px-margin-tablet lg:px-margin-desktop py-space-xl">
          <nav aria-label="Breadcrumb" className="flex items-center gap-space-2xs text-text-cocoa font-body-sm text-body-sm mb-space-md">
            <Link className="hover:text-accent-terracotta transition-colors" to="/">خانه</Link>
            <span className="inline-flex items-center justify-center text-text-cocoa/50">/</span>
            <Link className="hover:text-accent-terracotta transition-colors" to="/shop">بوتیک نوزاد</Link>
            <span className="inline-flex items-center justify-center text-text-cocoa/50">/</span>
            <span className="text-text-espresso font-semibold">علاقه‌مندی‌های من</span>
          </nav>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm mb-space-lg pb-space-md border-b border-border-subtle">
            <div className="flex flex-col gap-1">
              <h1 className="text-[26px] font-bold text-text-espresso tracking-tight">علاقه‌مندی‌های من</h1>
              <p className="font-body-sm text-body-sm text-text-cocoa">محصولاتی که دوست داشتی و ذخیره کردی.</p>
            </div>
            <div className="flex items-center">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-ivory border border-border-warm text-accent-terracotta text-label-sm font-medium shadow-sm">
                {toFa(wishlist.length)} محصول ذخیره‌شده
              </span>
            </div>
          </div>

          {wishlist.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-space-sm mb-space-lg">
              <div className="flex items-center gap-2">
                {pill('all', 'همه')}
                {pill('in-stock', 'موجود')}
                {pill('discounted', 'تخفیف‌دار')}
              </div>
              <div className="relative inline-flex items-center">
                <select
                  aria-label="مرتب‌سازی لیست"
                  className="appearance-none bg-surface-ivory border border-border-warm rounded-full pr-3 pl-8 py-1.5 font-label-sm text-label-sm text-text-espresso focus:ring-1 focus:ring-accent-terracotta focus:outline-none cursor-pointer shadow-sm transition-all"
                  value={sort}
                  onChange={(e) => setSort(e.target.value as SortId)}
                >
                  <option value="newest">مرتب‌سازی: جدیدترین</option>
                  <option value="discount">بیشترین تخفیف</option>
                  <option value="price-asc">ارزان‌ترین</option>
                  <option value="popular">محبوب‌ترین</option>
                </select>
                <svg className="w-3.5 h-3.5 text-text-cocoa pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M19 9l-7 7-7-7" strokeLinecap="round" strokeLinejoin="round"></path>
                </svg>
              </div>
            </div>
          )}

          {items.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-space-lg transition-all duration-500">
              {items.map((p) => (
                <WishlistCard key={p.slug} product={p} />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center text-center py-space-3xl px-space-md max-w-lg mx-auto bg-surface-ivory rounded-3xl border border-border-subtle shadow-sm my-space-lg transition-all duration-500">
              <div className="w-24 h-24 rounded-full bg-surface-cream flex items-center justify-center mb-space-md shadow-inner text-accent-terracotta border border-border-warm">
                <svg className="w-12 h-12 stroke-current fill-none" strokeWidth="1.6" viewBox="0 0 24 24">
                  <path d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z" strokeLinecap="round" strokeLinejoin="round"></path>
                </svg>
              </div>
              <h3 className="font-headline-md text-headline-md text-text-espresso mb-space-2xs">
                {wishlist.length === 0 ? 'هنوز محصولی به علاقه‌مندی‌های خود اضافه نکرده‌اید' : 'محصولی با این فیلتر در لیست شما نیست'}
              </h3>
              <p className="font-body-md text-body-md text-text-cocoa mb-space-lg leading-relaxed">
                محصولات دلخواه‌تان را با لمس علامت قلب در صفحات محصولات به این لیست اضافه کنید تا هر زمان مایل بودید سر فرصت مقایسه و خرید فرمایید.
              </p>
              <Link
                className="inline-flex items-center gap-space-xs px-space-xl py-space-sm rounded-full bg-accent-terracotta text-surface-ivory font-label-md text-label-md hover:bg-accent-terracotta-deep shadow-md hover:shadow-lg transition-all duration-200"
                to="/shop"
              >
                <span>مشاهده جدیدترین‌های فروشگاه</span>
                <svg className="w-4 h-4 stroke-current fill-none rotate-180" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M5 12h14M12 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round"></path>
                </svg>
              </Link>
            </div>
          )}

          <div className="mt-space-2xl p-space-lg rounded-2xl bg-surface-ivory border border-border-subtle shadow-[0_2px_12px_rgba(56,37,30,0.03)] flex flex-col md:flex-row items-center justify-between gap-space-lg">
            <div className="flex items-center gap-space-md">
              <div className="w-12 h-12 rounded-full bg-surface-cream border border-border-warm text-accent-terracotta flex items-center justify-center shrink-0 shadow-sm">
                <svg className="w-6 h-6 stroke-current fill-none" strokeWidth="1.8" viewBox="0 0 24 24">
                  <path
                    d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  ></path>
                </svg>
              </div>
              <div className="flex flex-col gap-1">
                <h4 className="font-title-card text-title-card text-text-espresso">نگهداری اختصاصی اقلام در لیست علاقه‌مندی</h4>
                <p className="font-body-sm text-body-sm text-text-cocoa max-w-3xl leading-relaxed">
                  موجودی و تخفیف‌های ویژه اقلام برگزیده شما تا زمان تکمیل سفارش ذخیره و رصد می‌شوند. در صورت کاهش موجودی یا اعمال تخفیف شگفت‌انگیز، سریعاً مطلع خواهید شد.
                </p>
              </div>
            </div>
            <Link
              className="whitespace-nowrap px-space-lg py-2.5 rounded-full border border-border-warm bg-surface-cream/50 text-text-espresso hover:bg-surface-cream hover:border-accent-terracotta/40 font-label-md text-label-md transition-all shrink-0"
              to="/shop"
            >
              ادامه گشت‌وگذار در بوتیک
            </Link>
          </div>

          <div className="mt-space-3xl pt-space-2xl border-t border-border-subtle">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-space-sm mb-space-xl">
              <div>
                <span className="font-label-sm text-label-sm text-accent-terracotta font-semibold uppercase tracking-wider">انتخاب استایلیست‌های فسقلی</span>
                <h3 className="font-headline-md text-headline-md text-text-espresso mt-1">پیشنهادهای مکمل و محبوب بوتیک برای شما</h3>
              </div>
              <Link className="text-accent-terracotta hover:text-accent-terracotta-deep font-label-md text-label-md transition-colors flex items-center gap-1" to="/shop">
                <span>مشاهده تمام کالکشن جدید</span>
                <svg className="w-4 h-4 stroke-current fill-none rotate-180" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M5 12h14M12 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round"></path>
                </svg>
              </Link>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-space-sm md:gap-space-md">
              {wishlistRecommendationSlugs.map((slug) => (
                <RecommendationCard key={slug} product={productBySlug(slug)} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
