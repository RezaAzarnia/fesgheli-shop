import { Fragment, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router'
import { Icon } from '../components/common/Icon'
import { Modal } from '../components/common/Modal'
import { RelatedProductCard } from '../components/products/RelatedProductCard'
import { CardsWaiting, ServerAwayPage } from '../components/common/ServerAway'
import { demoRating } from '../data/demoRatings'
import { demoReviews } from '../data/demoReviews'
import { useShop } from '../context/shop'
import { useApi, type CardDto, type ProductDto } from '../lib/api'
import { cardOf, pictureUrl, prices, variantCard } from '../lib/catalog'
import { cx, formatPercent, formatPrice, toFa } from '../lib/format'
import { NotFoundPage } from './NotFoundPage'

/** For goods without a size guide of their own. */
const SIZE_GUIDE = [
  ['۰ تا ۳ ماه', '۵۰ سانتی‌متر', '۲۴ سانتی‌متر', '۳.۵ تا ۶ کیلو'],
  ['۳ تا ۶ ماه', '۵۵ سانتی‌متر', '۲۶ سانتی‌متر', '۶ تا ۸ کیلو'],
  ['۶ تا ۹ ماه', '۶۰ سانتی‌متر', '۲۸ سانتی‌متر', '۸ تا ۱۰ کیلو'],
  ['۹ تا ۱۲ ماه', '۶۵ سانتی‌متر', '۳۰ سانتی‌متر', '۱۰ تا ۱۲ کیلو'],
]

const CARE = [
  { icon: 'thermostat', text: 'شست‌وشو با آب ولرم حداکثر ۳۰ درجه سانتی‌گراد ترجیحاً به‌صورت دستی یا دور ملایم ماشین لباسشویی' },
  { icon: 'soap', text: 'استفاده از شوینده‌های مایع ملایم و سازگار با پوست کودک فاقد سفیدکننده و آنزیم‌های شیمیایی تند' },
  { icon: 'horizontal_distribute', text: 'خشک کردن افقی روی سطح صاف و دور از تابش مستقیم آفتاب جهت ماندگاری شکل و قواره بافت' },
  { icon: 'iron', text: 'عدم استفاده از خشک‌کن حرارتی؛ اتوکشی تنها در صورت ضرورت با بخار ملایم و از فاصله' },
] as const

function Stars({ rating, size }: { rating: number; size: string }) {
  const full = Math.floor(rating)
  const half = rating - full > 0
  return (
    <>
      {Array.from({ length: full }, (_, i) => (
        <Icon key={i} name="star" className={size} />
      ))}
      {half && <Icon name="star_half" className={size} />}
    </>
  )
}

/** «/product/:slug» — ui/v3_1. */
export function ProductPage() {
  const { slug = '' } = useParams()
  return <ProductAt key={slug} slug={slug} />
}

function ProductAt({ slug }: { slug: string }) {
  const product = useApi<ProductDto>(`/products/${encodeURIComponent(slug)}`)
  const unknown = product.error?.status === 404
  // A renamed product: its old address leads to the new one.
  const moved = useApi<{ toPath: string }>(unknown && /^[a-z0-9-]+$/.test(slug) ? `/redirects?path=/product/${slug}` : null)
  if (product.data) return product.data.variants.length ? <ProductView product={product.data} /> : <NotFoundPage />
  if (moved.data) return <Navigate to={moved.data.toPath} replace />
  if (product.error && !unknown) return <ServerAwayPage retry={product.retry} />
  if (moved.error && moved.error.status !== 404) return <ServerAwayPage retry={product.retry} />
  if (unknown && !moved.loading) return <NotFoundPage />
  return (
    <main aria-busy="true" className="theme-product main-trim w-full pt-8 pb-20">
      <div className="max-w-7xl mx-auto px-4 md:px-8 grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
        <CardsWaiting n={2} className="min-h-[32rem]" />
      </div>
    </main>
  )
}

function ProductView({ product }: { product: ProductDto }) {
  const { addToCart, isWished, toggleWish } = useShop()
  const [params, setParams] = useSearchParams()
  const others = useApi<CardDto[]>(`/products/${product.slug}/related`)
  const reviews = demoReviews[product.slug]
  const rated = demoRating(product.slug)
  const gallery = product.pictures

  const pair = (color: string, size: string) => product.variants.find((v) => v.color === color && v.size === size)
  const toBuy = (color: string, size: string) => { const v = pair(color, size); return v !== undefined && v.stock !== 'OUT' }
  // At first the second size, as designed; when it cannot be bought, the first pair that can.
  const [chosen, setChosen] = useState(() => {
    const color = product.colors[0].code
    const size = product.sizes[Math.min(1, product.sizes.length - 1)].label
    const v = toBuy(color, size) ? pair(color, size) : product.variants.find((x) => x.stock !== 'OUT')
    return v ?? product.variants[0]
  })
  const [imageIdx, setImageIdx] = useState(0)
  const [qty, setQty] = useState(1)
  const [added, setAdded] = useState(false)
  const [tab, setTab] = useState<'desc' | 'specs' | 'reviews'>('desc')
  const [zoomOpen, setZoomOpen] = useState(false)
  const sizeGuideOpen = params.get('size-guide') === '1'
  const addedTimer = useRef<number | undefined>(undefined)
  const touchStartXRef = useRef<number | null>(null)
  const touchEndXRef = useRef<number | null>(null)
  useEffect(() => () => window.clearTimeout(addedTimer.current), [])

  const nextImage = () => setImageIdx((prev) => (prev + 1) % gallery.length)
  const prevImage = () => setImageIdx((prev) => (prev - 1 + gallery.length) % gallery.length)

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.targetTouches[0].clientX
    touchEndXRef.current = null
  }

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndXRef.current = e.targetTouches[0].clientX
  }

  const handleTouchEnd = () => {
    if (touchStartXRef.current === null || touchEndXRef.current === null) return
    const diff = touchStartXRef.current - touchEndXRef.current
    if (diff > 40) {
      nextImage()
    } else if (diff < -40) {
      prevImage()
    }
    touchStartXRef.current = null
    touchEndXRef.current = null
  }

  const wished = isWished(product.slug)
  const color = product.colors.find((c) => c.code === chosen.color)
  const size = chosen.size
  const { price, compareAt, discount } = prices(chosen)
  const inStock = chosen.stock !== 'OUT'
  const mainCat = product.path.at(-1)
  const paragraphs = (product.description ?? '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)
  const note = paragraphs[0] ?? product.subtitle ?? ''
  const fabrics = product.attributes.filter((a) => a.group === 'FABRIC').map((a) => a.label)

  const chooseColor = (code: string) => {
    const v = toBuy(code, size) ? pair(code, size) : (product.variants.find((x) => x.color === code && x.stock !== 'OUT') ?? product.variants.find((x) => x.color === code))
    if (v) setChosen(v)
    const picture = gallery.findIndex((p) => p.color === code)
    if (picture >= 0) setImageIdx(picture)
  }

  const setSizeGuide = (open: boolean) => {
    const next = new URLSearchParams(params)
    if (open) next.set('size-guide', '1')
    else next.delete('size-guide')
    setParams(next, { replace: true })
  }

  const onAdd = () => {
    addToCart({ variantId: chosen.id, color: color?.name ?? '', size, shown: variantCard(product, chosen) }, qty)
    setAdded(true)
    window.clearTimeout(addedTimer.current)
    addedTimer.current = window.setTimeout(() => setAdded(false), 2000)
  }

  const specs: [string, string][] = [
    ...product.specs.map((x): [string, string] => [x.label, x.value]),
    ...(fabrics.length ? [['جنس الیاف و نخ:', fabrics.join('، ')] as [string, string]] : []),
    ['رنگ‌های موجود:', product.colors.map((c) => c.name).join('، ')],
    ['سایزبندی:', product.sizes.map((x) => x.label).join('، ')],
    ...(mainCat ? [['دسته‌بندی:', mainCat.name] as [string, string]] : []),
  ]
  const guide = product.sizeGuide ?? { name: 'راهنمای سایزبندی استاندارد نوزادی فسقلی', columns: ['رده سنی', 'قد سرهمی', 'دور سینه', 'وزن تخمینی'], rows: SIZE_GUIDE, note: 'در صورت تردید میان دو سایز، انتخاب سایز بزرگ‌تر توصیه می‌شود.' }

  return (
    <main className="theme-product main-trim w-full pt-8 pb-20">
      <div className="max-w-7xl mx-auto px-4 md:px-8">
        {/* Breadcrumbs */}
        <nav className="flex items-center gap-1.5 text-xs text-text-muted mb-6 select-none">
          <Link className="hover:text-accent-terracotta transition-colors" to="/">صفحه اصلی</Link>
          {product.path.map((c) => (
            <Fragment key={c.slug}>
              <span className="text-border-warm font-light">/</span>
              <Link className="hover:text-accent-terracotta transition-colors" to={`/category/${c.slug}`}>{c.name}</Link>
            </Fragment>
          ))}
          <span className="text-border-warm font-light">/</span>
          <span className="text-text-espresso font-medium truncate max-w-xs md:max-w-none">{product.name}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start mb-20">
          {/* Purchase information */}
          <div className="lg:col-span-6 flex flex-col bg-surface-card p-6 md:p-8 rounded-2xl border border-border-warm/70 shadow-sm order-2 lg:order-1">
            <div className="flex items-center justify-between gap-2 mb-3 text-xs text-text-muted">
              <span className="bg-surface-secondary/70 px-2.5 py-1 rounded-full text-text-roasted text-[11px] font-medium">{mainCat?.name ?? product.subtitle}</span>
              <div className="flex items-center gap-1.5 text-[11px]">
                <span className={cx('w-1.5 h-1.5 rounded-full', inStock ? 'bg-stock-in' : 'bg-badge-discount')}></span>
                <span className={cx('font-medium', inStock ? 'text-stock-in' : 'text-badge-discount')}>{inStock ? 'موجود در انبار مرکزی' : 'ناموجود'}</span>
              </div>
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-text-espresso leading-snug mb-3">{product.name}</h1>
            <p className="text-xs text-text-muted leading-relaxed mb-5">{note}</p>

            <div className="mb-6 pb-6 border-b border-border-warm/60 flex items-baseline justify-between">
              <div className="flex flex-col">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl md:text-3xl font-extrabold text-accent-terracotta price-num">{formatPrice(price)}</span>
                  <span className="text-xs font-semibold text-text-espresso">تومان</span>
                </div>
                {compareAt && (
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-xs text-text-muted line-through price-num">{formatPrice(compareAt)} تومان</span>
                    {discount && <span className="text-[11px] text-badge-discount font-bold bg-badge-discount-bg px-2 py-0.5 rounded-full">{formatPercent(discount)} تخفیف</span>}
                  </div>
                )}
              </div>
              <div className="hidden sm:flex items-center gap-1.5 text-xs text-stock-in font-medium">
                <Icon name="verified" className="text-[16px]" /> <span>ضمانت اصالت بافت</span>
              </div>
            </div>

            {/* Color Selection */}
            <div className="mb-6 pb-6 border-b border-border-warm/60">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-text-muted">رنگ انتخابی:</span>
                  <span className="font-bold text-text-espresso">{color?.name}</span>
                </div>
                <span className="text-[11px] text-text-muted">{toFa(product.colors.length)} رنگ طبیعی</span>
              </div>
              <div className="flex items-center gap-3">
                {product.colors.map((c) => (
                  <button
                    key={c.code}
                    className={cx(
                      'color-swatch relative w-9 h-9 rounded-full ring-offset-2 ring-offset-surface-card transition-all',
                      c.code === chosen.color ? 'ring-2 ring-accent-terracotta' : 'ring-1 ring-border-warm hover:ring-accent-caramel',
                    )}
                    title={c.name}
                    type="button"
                    aria-pressed={c.code === chosen.color}
                    onClick={() => chooseColor(c.code)}
                  >
                    <span className="w-full h-full rounded-full border border-border-warm flex items-center justify-center text-text-espresso" style={{ backgroundColor: c.hex }}>
                      <Icon name="check" className={cx('text-[14px]', c.code !== chosen.color && 'opacity-0')} />
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Size Selection */}
            <div className="mb-6 pb-6 border-b border-border-warm/60">
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-text-muted">انتخاب سایز نوزاد:</span>
                  <span className="font-bold text-accent-terracotta">{size}</span>
                </div>
                <button
                  className="inline-flex items-center gap-1 text-xs text-accent-terracotta hover:text-accent-terracotta-deep underline underline-offset-4 transition-colors font-medium"
                  type="button"
                  onClick={() => setSizeGuide(true)}
                >
                  <Icon name="straighten" className="text-[15px]" />
                  <span>راهنمای سایزبندی</span>
                </button>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {product.sizes.map(({ label: s }) => (
                  <button
                    key={s}
                    disabled={!toBuy(chosen.color, s)}
                    title={toBuy(chosen.color, s) ? undefined : 'ناموجود'}
                    className={
                      s === size
                        ? 'size-btn py-2 px-1 rounded-xl text-xs font-bold border border-accent-terracotta bg-accent-terracotta text-white shadow-xs transition-all ring-1 ring-accent-terracotta'
                        : 'size-btn py-2 px-1 rounded-xl text-xs font-medium border border-border-subtle bg-surface-secondary/40 text-text-espresso hover:bg-surface-secondary transition-all disabled:opacity-45 disabled:line-through disabled:cursor-not-allowed'
                    }
                    type="button"
                    aria-pressed={s === size}
                    onClick={() => setChosen(pair(chosen.color, s)!)}
                  >
                    {s}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-text-muted mt-2 flex items-center gap-1">
                <Icon name="check_circle" className="text-[14px] text-stock-in" />
                <span>قالب استاندارد؛ برای انتخاب دقیق از راهنمای سایزبندی کمک بگیرید.</span>
              </p>
            </div>

            {/* Purchase controls */}
            <div className="flex items-center gap-2.5 mb-5">
              <button
                className={cx(
                  'flex-1 h-12 rounded-xl text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm hover:shadow transition-all active:scale-[0.99] disabled:opacity-60',
                  added ? 'bg-stock-in' : 'bg-accent-terracotta hover:bg-accent-terracotta-deep',
                )}
                type="button"
                disabled={!inStock}
                onClick={onAdd}
              >
                <Icon name="shopping_bag" className="text-[20px]" />
                <span aria-live="polite">{added ? 'به سبد اضافه شد!' : 'افزودن به سبد خرید'}</span>
              </button>
              <div className="flex items-center justify-between bg-surface-secondary/60 rounded-xl px-2 h-12 border border-border-subtle shrink-0 w-28">
                <button
                  className="w-7 h-7 rounded-lg hover:bg-surface-card text-text-espresso hover:text-accent-terracotta flex items-center justify-center transition-colors"
                  title="افزایش"
                  type="button"
                  onClick={() => setQty((q) => Math.min(8, q + 1))}
                >
                  <Icon name="add" className="text-[16px]" />
                </button>
                <span className="text-center font-bold text-sm text-text-espresso select-none price-num">{toFa(qty)}</span>
                <button
                  className="w-7 h-7 rounded-lg hover:bg-surface-card text-text-espresso hover:text-accent-terracotta flex items-center justify-center transition-colors"
                  title="کاهش"
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                >
                  <Icon name="remove" className="text-[16px]" />
                </button>
              </div>
              <button
                className={cx(
                  'w-12 h-12 rounded-xl bg-surface-secondary/60 hover:bg-surface-secondary hover:text-accent-terracotta flex items-center justify-center border border-border-subtle shrink-0 transition-colors shadow-xs',
                  wished ? 'text-accent-terracotta' : 'text-text-espresso',
                )}
                title="افزودن به علاقه‌مندی‌ها"
                type="button"
                aria-pressed={wished}
                onClick={() => toggleWish(product.slug)}
              >
                <Icon name="favorite_border" fill={wished} className="text-[20px]" />
              </button>
            </div>
            <div className="flex items-center justify-center gap-1.5 py-2 text-xs text-text-muted">
              <Icon name="local_shipping" className="text-accent-terracotta text-[16px]" />
              <span>ارسال سریع سراسری • ۷ روز ضمانت تعویض و بازگشت کالا</span>
            </div>
          </div>

          {/* Gallery */}
          <div className="lg:col-span-6 flex flex-col gap-4 order-1 lg:order-2">
            <div
              className="relative w-full aspect-[4/4.8] rounded-2xl overflow-hidden bg-surface-secondary/60 border border-border-warm/70 shadow-sm group select-none touch-pan-y"
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
            >
              <img
                alt={gallery[imageIdx]?.altText ?? product.name}
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 cursor-zoom-in"
                src={pictureUrl(gallery[imageIdx], 1080)}
                onClick={() => setZoomOpen(true)}
              />

              {/* Navigation Chevrons */}
              {gallery.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      prevImage()
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-surface-card/85 text-text-espresso hover:bg-surface-card hover:text-accent-terracotta flex items-center justify-center backdrop-blur-xs shadow-md transition-all z-10 opacity-80 hover:opacity-100"
                    aria-label="تصویر قبلی"
                  >
                    <Icon name="chevron_right" className="text-xl" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      nextImage()
                    }}
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-surface-card/85 text-text-espresso hover:bg-surface-card hover:text-accent-terracotta flex items-center justify-center backdrop-blur-xs shadow-md transition-all z-10 opacity-80 hover:opacity-100"
                    aria-label="تصویر بعدی"
                  >
                    <Icon name="chevron_left" className="text-xl" />
                  </button>
                </>
              )}

              {/* Badges */}
              <div className="absolute top-4 right-4 flex flex-col gap-1.5 pointer-events-none">
                {discount && <span className="bg-badge-discount text-white text-[11px] font-bold px-2.5 py-0.5 rounded-full shadow-xs">{formatPercent(discount)} تخفیف</span>}
                {inStock && (
                  <span className="bg-surface-card/95 text-stock-in text-[10px] font-semibold px-2 py-0.5 rounded-full backdrop-blur-sm border border-border-subtle shadow-xs">آماده ارسال</span>
                )}
              </div>

              {/* Mobile Dot Indicators */}
              {gallery.length > 1 && (
                <div className="absolute bottom-3 right-1/2 translate-x-1/2 flex items-center gap-1.5 z-10 pointer-events-none">
                  {gallery.map((_, i) => (
                    <span
                      key={i}
                      className={cx(
                        'h-1.5 rounded-full transition-all duration-300',
                        i === imageIdx ? 'w-4 bg-accent-terracotta shadow-xs' : 'w-1.5 bg-black/30 backdrop-blur-xs',
                      )}
                    />
                  ))}
                </div>
              )}

              {/* Zoom hint */}
              <div className="hidden sm:flex absolute bottom-3 left-3 bg-surface-card/90 backdrop-blur-sm text-text-muted text-[11px] px-2.5 py-1 rounded-full border border-border-subtle items-center gap-1 pointer-events-none">
                <Icon name="zoom_in" className="text-[14px]" />
                <span>کلیک برای بزرگنمایی بافت</span>
              </div>
            </div>

            {/* Thumbnail Carousel / Strip */}
            {gallery.length > 1 && (
              <div className="flex items-center gap-2.5 sm:gap-3 overflow-x-auto pb-1 scrollbar-none">
                {gallery.map((p, i) => (
                  <button
                    key={i}
                    className={cx(
                      'thumb-btn w-16 h-16 sm:w-20 sm:h-20 shrink-0 rounded-xl overflow-hidden bg-surface-card shadow-xs transition-all relative',
                      i === imageIdx ? 'border-2 border-accent-terracotta ring-2 ring-accent-terracotta/25' : 'border border-border-warm hover:border-accent-terracotta/60 opacity-80 hover:opacity-100',
                    )}
                    type="button"
                    aria-label={`تصویر ${toFa(i + 1)}`}
                    aria-pressed={i === imageIdx}
                    onClick={() => setImageIdx(i)}
                  >
                    <img alt="" className="w-full h-full object-cover" src={pictureUrl(p, 320)} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* PRODUCT INFORMATION TABS */}
        <section className="w-full mb-20 bg-surface-card rounded-2xl p-6 md:p-8 lg:p-10 border border-border-subtle/80 shadow-sm">
          <div className="mb-8 text-right">
            <h2 className="text-2xl md:text-3xl font-extrabold text-text-espresso mb-2 tracking-tight">درباره این محصول</h2>
            <p className="text-xs md:text-sm text-text-muted leading-relaxed max-w-2xl">
              جزئیات بافت، الیاف طبیعی و تجربیات خانواده‌هایی که این ست نرم و لطیف را برای نوزاد خود انتخاب کرده‌اند.
            </p>
          </div>
          <div className="flex items-center gap-4 md:gap-8 border-b border-border-warm/70 mb-8 overflow-x-auto select-none" role="tablist">
            {(
              [
                { id: 'desc', icon: 'description', label: 'توضیحات و جزئیات محصول' },
                { id: 'specs', icon: 'tune', label: 'مشخصات و راهنمای نگهداری' },
                { id: 'reviews', icon: 'rate_review', label: 'نظرات خریداران' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                className={
                  tab === t.id
                    ? 'info-tab-trigger pb-3 text-xs md:text-sm font-bold text-accent-terracotta border-b-2 border-accent-terracotta -mb-px transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5'
                    : 'info-tab-trigger pb-3 text-xs md:text-sm font-medium text-text-muted hover:text-text-espresso border-b-2 border-transparent hover:border-border-warm -mb-px transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5'
                }
                type="button"
                onClick={() => setTab(t.id)}
              >
                <Icon name={t.icon} className="text-[18px]" />
                <span>{t.label}</span>
                {t.id === 'reviews' && rated && <span className="bg-surface-secondary/80 text-text-muted px-2 py-0.5 rounded-full text-[11px] font-normal">{toFa(rated.reviewCount)}</span>}
              </button>
            ))}
          </div>
          <div className="min-h-[280px]">
            {tab === 'desc' && (
              <div className="info-content-panel block">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
                  <div className="lg:col-span-7 space-y-4 text-right order-2 lg:order-1">
                    <h3 className="text-lg md:text-xl font-bold text-text-espresso leading-snug">{product.name}</h3>
                    {(paragraphs.length > 1 ? paragraphs.slice(1) : [note]).map((para, i) => (
                      <p key={i} className="text-xs md:text-sm text-text-roasted leading-relaxed">{para}</p>
                    ))}
                    <div className="pt-4 flex flex-wrap items-center gap-2 md:gap-3 text-xs text-text-muted border-t border-border-subtle/80">
                      {[...product.attributes.map((a) => a.label), ...(product.subtitle ? [product.subtitle] : [])].map((h, i) => (
                        <span key={h} className="contents">
                          {i > 0 && <span className="text-border-warm">•</span>}
                          <span className="flex items-center gap-1.5 text-text-espresso font-medium">
                            <span className="w-1.5 h-1.5 rounded-full bg-accent-terracotta"></span>
                            {h}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="lg:col-span-5 order-1 lg:order-2">
                    <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-surface-secondary/50 border border-border-warm/70 shadow-sm group">
                      <img alt={`بافت ${product.name}`} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" src={pictureUrl(gallery.at(-1), 640)} />
                    </div>
                  </div>
                </div>
              </div>
            )}
            {tab === 'specs' && (
              <div className="info-content-panel block">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-10">
                  <div className="bg-surface-secondary/30 p-6 rounded-2xl border border-border-warm/60 shadow-xs">
                    <div className="flex items-center gap-2 mb-4 pb-3 border-b border-border-subtle">
                      <Icon name="tune" className="text-accent-terracotta text-[20px]" />
                      <h3 className="text-sm md:text-base font-bold text-text-espresso">مشخصات ساختاری و مواد مصرفی</h3>
                    </div>
                    <div className="divide-y divide-border-subtle/70 text-xs md:text-sm">
                      {specs.map(([k, v]) => (
                        <div key={k} className="flex items-center justify-between gap-4 py-3">
                          <span className="text-text-muted shrink-0">{k}</span>
                          <span className="font-semibold text-text-espresso text-left">{v}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="bg-surface-secondary/30 p-6 rounded-2xl border border-border-warm/60 shadow-xs">
                    <div className="flex items-center gap-2 mb-4 pb-3 border-b border-border-subtle">
                      <Icon name="local_laundry_service" className="text-accent-terracotta text-[20px]" />
                      <h3 className="text-sm md:text-base font-bold text-text-espresso">راهنمای شست‌وشو و مراقبت از بافت</h3>
                    </div>
                    <ul className="space-y-3.5 text-xs md:text-sm text-text-roasted leading-relaxed">
                      {CARE.map((c) => (
                        <li key={c.icon} className="flex items-start gap-2.5">
                          <Icon name={c.icon} className="text-accent-terracotta text-[18px] mt-0.5 shrink-0" />
                          <span>{c.text}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
            {tab === 'reviews' && !rated && (
              <div className="info-content-panel flex flex-col items-center gap-4 py-10 text-center">
                <p className="text-sm text-text-muted">هنوز نظری برای این محصول ثبت نشده است.</p>
              </div>
            )}
            {tab === 'reviews' && rated && (
              <div className="info-content-panel block">
                <div className="bg-surface-secondary/40 p-6 rounded-2xl border border-border-warm/70 shadow-xs mb-8 flex flex-col md:flex-row items-center justify-between gap-6">
                  <div className="flex items-center gap-6 text-center md:text-right">
                    <div>
                      <div className="text-3xl md:text-4xl font-extrabold text-accent-terracotta price-num leading-none mb-1">{toFa(rated.rating.toFixed(1))}</div>
                      <div className="flex items-center justify-center text-accent-caramel text-[15px] mb-1">
                        <Stars rating={rated.rating} size="text-[18px]" />
                      </div>
                      <span className="text-[11px] text-text-muted">از مجموع {toFa(rated.reviewCount)} نظر ثبت‌شده</span>
                    </div>
                    {reviews && (
                      <div className="hidden sm:flex flex-col gap-1.5 w-48 text-[11px] text-text-muted border-r border-border-subtle pr-5">
                        {reviews.ratingBars.map((bar) => (
                          <div key={bar.label} className="flex items-center gap-2">
                            <span>{bar.label}</span>
                            <div className="flex-1 h-1.5 bg-surface-secondary rounded-full overflow-hidden">
                              <div className="h-full bg-accent-terracotta rounded-full" style={{ width: `${bar.percent}%` }}></div>
                            </div>
                            <span className="price-num">{toFa(bar.count)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <Link
                    className="px-5 py-2.5 rounded-xl bg-accent-terracotta hover:bg-accent-terracotta-deep text-white text-xs font-bold transition-all shadow-xs flex items-center gap-2"
                    to="/contact"
                  >
                    <Icon name="photo_camera" className="text-[16px]" />
                    <span>ثبت تجربه و عکس محصول</span>
                  </Link>
                </div>
                {reviews && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                    {reviews.reviews.map((r) => (
                      <div key={r.name} className="bg-surface-secondary/30 p-5 rounded-2xl border border-border-warm/60 shadow-xs flex flex-col justify-between">
                        <div>
                          <div className="flex items-start justify-between mb-3">
                            <div>
                              <div className="flex items-center gap-2 mb-1">
                                <span className="text-xs font-bold text-text-espresso">{r.name}</span>
                                <span className="bg-stock-in/10 text-stock-in text-[10px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-0.5">
                                  <Icon name="check" className="text-[12px]" />
                                  <span>خریدار تاییدشده</span>
                                </span>
                              </div>
                              <span className="text-[11px] text-text-muted">{r.meta}</span>
                            </div>
                            <div className="flex text-accent-caramel text-[14px]">
                              <Stars rating={5} size="text-[16px]" />
                            </div>
                          </div>
                          <p className="text-xs text-text-roasted leading-relaxed mb-4">{r.text}</p>
                        </div>
                        {r.photo ? (
                          <div className="flex items-center gap-2">
                            <img alt="عکس نظر خریدار" className="w-14 h-14 rounded-xl object-cover border border-border-subtle" src={r.photo} />
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 text-xs text-text-muted">
                            <Icon name="verified" className="text-[16px] text-stock-in" />
                            <span>ثبت‌شده به همراه فاکتور رسمی خرید</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* RELATED PRODUCTS: without them the page is still whole */}
        <section className={cx('w-full', !others.data?.length && 'hidden')}>
          <div className="flex items-end justify-between mb-6 pb-2 border-b border-border-warm/60">
            <div>
              <h2 className="text-lg md:text-xl font-bold text-text-espresso">محصولات مشابه</h2>
              <span className="text-xs text-text-muted block mt-0.5">ست‌های پیشنهادی هماهنگ با این محصول</span>
            </div>
            <Link className="text-xs text-accent-terracotta hover:text-accent-terracotta-deep font-semibold flex items-center gap-1 transition-colors" to={mainCat ? `/category/${mainCat.slug}` : '/shop'}>
              <span>مشاهده همه</span>
              <Icon name="arrow_left_alt" className="text-[16px]" />
            </Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-5">
            {others.data?.slice(0, 4).map(cardOf).map((p) => (
              <RelatedProductCard key={p.slug} product={p} />
            ))}
          </div>
        </section>
      </div>

      {/* SIZE GUIDE MODAL */}
      <Modal open={sizeGuideOpen} onClose={() => setSizeGuide(false)} overlayClassName="bg-black/50 backdrop-blur-sm p-4 theme-product" label="راهنمای سایزبندی">
        <div className="bg-surface-card rounded-2xl max-w-lg w-full p-6 border border-border-warm shadow-xl relative">
          <div className="flex items-center justify-between pb-3 border-b border-border-warm/60 mb-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-accent-terracotta/15 text-accent-terracotta flex items-center justify-center">
                <Icon name="straighten" className="text-[18px]" />
              </div>
              <h3 className="text-base font-bold text-text-espresso">{guide.name}</h3>
            </div>
            <button className="w-8 h-8 rounded-full bg-surface-secondary/80 text-text-muted hover:text-text-espresso flex items-center justify-center transition-colors" type="button" aria-label="بستن" onClick={() => setSizeGuide(false)}>
              <Icon name="close" className="text-[18px]" />
            </button>
          </div>
          <p className={cx('text-xs text-text-muted mb-4', product.sizeGuide && 'hidden')}>اندازه‌ها بر اساس سانتی‌متر و در حالت استاندارد بدون کشش بافت محاسبه شده‌اند:</p>
          <div className="overflow-x-auto rounded-xl border border-border-subtle bg-surface-secondary/30 mb-4">
            <table className="w-full text-center text-xs">
              <thead>
                <tr className="bg-surface-secondary/80 text-text-espresso font-semibold border-b border-border-subtle">
                  {guide.columns.map((c) => (
                    <th key={c} className="py-2.5 px-3">{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-text-roasted">
                {guide.rows.map((row) => {
                  const current = row[0] === size
                  return (
                    <tr key={row[0]} className={current ? 'bg-surface-card/60 font-semibold text-text-espresso' : undefined}>
                      <td className={cx('py-2 px-3 text-accent-terracotta', current ? 'font-bold' : 'font-semibold')}>{row[0]}</td>
                      {row.slice(1).map((cell, i) => (
                        <td key={i} className="py-2 px-3">{cell}</td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="text-[11px] text-text-muted flex items-center justify-between gap-3">
            <span>{guide.note}</span>
            <button className="px-4 py-1.5 rounded-full bg-accent-terracotta text-white font-medium hover:bg-accent-terracotta-deep transition-colors shrink-0" type="button" onClick={() => setSizeGuide(false)}>
              متوجه شدم
            </button>
          </div>
        </div>
      </Modal>

      {/* CLEAN IMAGE PREVIEW MODAL */}
      <Modal open={zoomOpen} onClose={() => setZoomOpen(false)} overlayClassName="bg-black/85 backdrop-blur-md p-4 sm:p-6" label="بزرگ‌نمایی تصویر">
        <div className="relative max-w-4xl w-full flex flex-col items-center justify-center">
          {/* Close button */}
          <button
            className="absolute -top-12 left-0 sm:left-auto sm:-right-12 w-10 h-10 rounded-full bg-white/20 hover:bg-white/30 text-white backdrop-blur-md flex items-center justify-center transition-all z-20"
            type="button"
            aria-label="بستن"
            onClick={() => setZoomOpen(false)}
          >
            <Icon name="close" className="text-[22px]" />
          </button>

          {/* Centered Image */}
          <div className="relative max-h-[82vh] flex items-center justify-center rounded-2xl overflow-hidden shadow-2xl bg-black/40">
            <img
              alt={product.name}
              className="max-h-[82vh] max-w-full w-auto object-contain select-none"
              src={pictureUrl(gallery[imageIdx], 1600)}
            />

            {/* Prev / Next controls if multiple images exist */}
            {gallery.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={prevImage}
                  aria-label="تصویر قبلی"
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/40 hover:bg-black/70 text-white backdrop-blur-md flex items-center justify-center transition-all z-10"
                >
                  <Icon name="chevron_right" className="text-[22px]" />
                </button>
                <button
                  type="button"
                  onClick={nextImage}
                  aria-label="تصویر بعدی"
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/40 hover:bg-black/70 text-white backdrop-blur-md flex items-center justify-center transition-all z-10"
                >
                  <Icon name="chevron_left" className="text-[22px]" />
                </button>
              </>
            )}
          </div>
        </div>
      </Modal>
    </main>
  )
}
