import { Link } from 'react-router'
import { categories } from '../data/categories'
import { products } from '../data/products'
import { Icon } from '../components/common/Icon'
import { cx, toFa } from '../lib/format'

// High-resolution authentic boutique photographs for each approved category
const CATEGORY_IMAGE_MAP: Record<string, string> = {
  rompers: '/assets/images/categories/rompers.jpg',
  girls: '/assets/images/categories/girls.jpg',
  boys: '/assets/images/categories/boys.jpg',
  'hospital-set': '/assets/images/categories/hospital-set.jpg',
  bodysuits: '/assets/images/categories/bodysuits.jpg',
  knitwear: '/assets/images/categories/knitwear.jpg',
  pants: '/assets/images/categories/pants.jpg',
  accessories: '/assets/images/categories/accessories.jpg',
  dresses: '/assets/images/products/velvet-bow-party-dress.jpg',
  blankets: '/assets/images/products/merino-milk-blanket.jpg',
  newborn: '/assets/images/products/wooden-button-waffle-romper.jpg',
  sleepwear: '/assets/images/products/beige-footed-sleepsuit.jpg',
}

export function CategoriesPage() {
  return (
    <main className="theme-shop main-trim max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-20 w-full select-none">
      {/* Breadcrumb Navigation */}
      <nav aria-label="مسیر راهنما" className="flex items-center gap-1.5 text-xs text-text-muted mb-6">
        <Link to="/" className="hover:text-accent-terracotta transition-colors">
          صفحه اصلی
        </Link>
        <span className="text-border-warm font-light">/</span>
        <span className="text-text-espresso font-medium">دسته‌بندی‌های محصولات</span>
      </nav>

      {/* Editorial Boutique Header */}
      <div className="relative overflow-hidden rounded-3xl bg-surface-card border border-border-warm p-6 sm:p-10 mb-8 sm:mb-12 shadow-sm">
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent-terracotta/10 text-accent-terracotta text-xs font-bold mb-3 border border-accent-terracotta/20">
            <Icon name="child_care" className="text-base" />
            <span>پوشاک لطیف نوزاد و کودک</span>
          </div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-text-espresso mb-3 tracking-tight">
            دسته‌بندی‌های فسقلی
          </h1>
          <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
            مجموعه‌ای منتخب از لطیف‌ترین لباس‌های نوزادی و خردسال با طراحی مینیمال، دوخته‌شده از مرغوب‌ترین الیاف طبیعی پنبه ارگانیک برای نهایت آسایش و لطافت پوست فرزند دلبندتان.
          </p>
        </div>

        {/* Ambient background glows */}
        <div className="absolute left-6 -bottom-8 w-44 h-44 rounded-full bg-accent-terracotta/5 blur-3xl pointer-events-none" />
        <div className="absolute left-32 top-2 w-32 h-32 rounded-full bg-stock-sage/10 blur-2xl pointer-events-none" />
      </div>

      {/* Categories Grid (2-cols on mobile, 3-cols on tablet, 4-cols on desktop) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
        {categories.map((cat, idx) => {
          const count = products.filter((p) => p.categories.includes(cat.slug)).length
          const imageUrl = cat.image || CATEGORY_IMAGE_MAP[cat.slug] || '/assets/images/categories/rompers.jpg'
          const isHighlight = idx === 0 || idx === 1

          return (
            <Link
              key={cat.slug}
              to={`/category/${cat.slug}`}
              className={cx(
                'group flex flex-col bg-surface-card rounded-2xl border border-border-warm/80 overflow-hidden shadow-xs hover:shadow-lg hover:border-accent-terracotta/60 transition-all duration-300 hover:-translate-y-1',
                isHighlight && 'sm:ring-1 sm:ring-accent-terracotta/20',
              )}
            >
              {/* Category Image Card */}
              <div className="relative w-full aspect-[4/4.5] overflow-hidden bg-surface-container-low">
                <img
                  src={imageUrl}
                  alt={cat.name}
                  loading="lazy"
                  className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-108"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/10 to-transparent opacity-60 group-hover:opacity-40 transition-opacity" />

                {/* Model Count Badge */}
                <div className="absolute bottom-2.5 right-2.5 bg-surface-card/95 backdrop-blur-md px-2.5 py-1 rounded-full text-[11px] font-bold text-text-espresso shadow-xs flex items-center gap-1 border border-border-warm/60">
                  <span className="text-accent-terracotta font-black">{toFa(count)}</span>
                  <span className="text-[10px] text-text-muted font-normal">{cat.unit || 'مدل'}</span>
                </div>
              </div>

              {/* Title & Exploration Link */}
              <div className="p-3 sm:p-4 flex items-center justify-between gap-2 bg-surface-card">
                <div className="min-w-0">
                  <h2 className="text-xs sm:text-sm lg:text-base font-bold text-text-espresso group-hover:text-accent-terracotta transition-colors truncate">
                    {cat.name}
                  </h2>
                  <span className="text-[10px] sm:text-[11px] text-text-muted block mt-0.5 truncate">
                    {cat.shopLabel || 'مشاهده کالکشن'}
                  </span>
                </div>
                <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-surface-container text-text-muted group-hover:bg-accent-terracotta group-hover:text-white flex items-center justify-center shrink-0 transition-all duration-200 shadow-xs">
                  <Icon name="arrow_back" className="text-xs sm:text-sm" />
                </div>
              </div>
            </Link>
          )
        })}
      </div>
    </main>
  )
}
