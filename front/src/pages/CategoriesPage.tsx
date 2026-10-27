import { Link } from 'react-router'
import { categories } from '../data/categories'
import { products } from '../data/products'
import { Icon } from '../components/common/Icon'
import { toFa } from '../lib/format'

// Fallback images for categories that do not have their own category asset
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
    <main className="theme-shop main-trim max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-20 w-full">
      {/* Breadcrumb */}
      <nav aria-label="مسیر راهنما" className="flex items-center gap-1.5 text-xs text-text-muted mb-6 select-none">
        <Link to="/" className="hover:text-accent-terracotta transition-colors">
          صفحه اصلی
        </Link>
        <span className="text-border-warm font-light">/</span>
        <span className="text-text-espresso font-medium">دسته‌بندی‌های محصولات</span>
      </nav>

      {/* Page Heading Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-surface-card border border-border-warm/80 p-6 sm:p-10 mb-10 shadow-sm">
        <div className="relative z-10 max-w-2xl">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent-terracotta/10 text-accent-terracotta text-xs font-bold mb-3">
            <Icon name="category" className="text-sm" />
            <span>کالکشن کامل پوشاک کودک و نوزاد</span>
          </span>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-text-espresso mb-3 tracking-tight">
            دسته‌بندی‌های فسقلی
          </h1>
          <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
            مجموعه‌ای منتخب از لطیف‌ترین و باکیفیت‌ترین لباس‌های نوزادی و خردسال، تولید شده از الیاف ۱۰۰٪ پنبه ارگانیک و طراحی‌های مینیمال آرامش‌بخش.
          </p>
        </div>

        {/* Decorative elements */}
        <div className="absolute left-6 -bottom-6 w-36 h-36 rounded-full bg-accent-terracotta/5 blur-2xl pointer-events-none" />
        <div className="absolute left-24 top-6 w-24 h-24 rounded-full bg-brand-sage/10 blur-xl pointer-events-none" />
      </div>

      {/* Categories Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
        {categories.map((cat) => {
          const count = products.filter((p) => p.categories.includes(cat.slug)).length
          const imageUrl = cat.image || CATEGORY_IMAGE_MAP[cat.slug] || '/assets/images/categories/rompers.jpg'

          return (
            <Link
              key={cat.slug}
              to={`/category/${cat.slug}`}
              className="group flex flex-col bg-surface-card rounded-2xl border border-border-warm overflow-hidden shadow-xs hover:shadow-md hover:border-accent-terracotta/60 transition-all duration-300 hover:-translate-y-1"
            >
              {/* Category Image */}
              <div className="relative w-full aspect-square overflow-hidden bg-surface-container-low">
                <img
                  src={imageUrl}
                  alt={cat.name}
                  loading="lazy"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-108"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent opacity-60 group-hover:opacity-40 transition-opacity" />

                {/* Count Badge */}
                <div className="absolute bottom-3 right-3 bg-surface-card/90 backdrop-blur-sm px-2.5 py-1 rounded-full text-[11px] font-bold text-text-espresso shadow-xs flex items-center gap-1">
                  <span>{toFa(count)}</span>
                  <span className="text-[10px] text-text-muted font-normal">{cat.unit || 'مدل'}</span>
                </div>
              </div>

              {/* Title & Arrow */}
              <div className="p-3.5 sm:p-4 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-text-espresso group-hover:text-accent-terracotta transition-colors">
                    {cat.name}
                  </h2>
                  <span className="text-[11px] text-text-muted block mt-0.5">
                    {cat.shopLabel || 'مشاهده تمام مدل‌ها'}
                  </span>
                </div>
                <div className="w-7 h-7 rounded-full bg-surface-secondary text-text-muted group-hover:bg-accent-terracotta group-hover:text-white flex items-center justify-center shrink-0 transition-all duration-200">
                  <Icon name="arrow_back" className="text-sm" />
                </div>
              </div>
            </Link>
          )
        })}
      </div>
    </main>
  )
}
