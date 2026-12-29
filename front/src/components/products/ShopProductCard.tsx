import { Link } from 'react-router'
import { Icon } from '../common/Icon'
import { From } from './From'
import { useShop } from '../../context/shop'
import { cx, formatPrice, formatPercent } from '../../lib/format'
import type { Card } from '../../types'

/** Product card of the approved shop grid (ui/_7) adapted for 2-column mobile and 3/4-column desktop. */
export function ShopProductCard({ product }: { product: Card }) {
  const { isWished, toggleWish } = useShop()
  const wished = isWished(product.slug)
  const href = `/product/${product.slug}`

  return (
    <div className="group relative flex flex-col justify-between bg-surface-ivory rounded-xl sm:rounded-2xl p-2 sm:p-3 shadow-sm hover:shadow-[0_8px_24px_rgba(56,37,30,0.06)] transition-all duration-300 border border-border-warm/70">
      <div>
        <div className="relative w-full aspect-[4/5] rounded-lg sm:rounded-xl overflow-hidden bg-surface-sand mb-2 sm:mb-3">
          <Link to={href} className="block w-full h-full">
            <img alt={product.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" src={product.image} srcSet={product.srcSet} sizes="(min-width: 1024px) 25vw, 50vw" loading="lazy" />
          </Link>
          <button
            className={cx(
              'absolute top-1.5 left-1.5 sm:top-2.5 sm:left-2.5 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-surface-card/85 hover:bg-surface-card hover:text-accent-terracotta flex items-center justify-center transition-colors shadow-sm backdrop-blur-sm',
              wished ? 'text-accent-terracotta' : 'text-text-muted',
            )}
            title="علاقه‌مندی"
            type="button"
            aria-pressed={wished}
            onClick={() => toggleWish(product.slug)}
          >
            <Icon name="favorite" fill={wished} className="text-[15px] sm:text-[18px]" />
          </button>
          {product.discount ? (
            <span className="absolute top-1.5 right-1.5 sm:top-2.5 sm:right-2.5 bg-badge-discount-bg text-badge-discount font-bold text-[10px] sm:text-xs px-1.5 sm:px-2.5 py-0.5 rounded-full border border-badge-discount/10">
              {formatPercent(product.discount)} تخفیف
            </span>
          ) : null}
        </div>
        <h3 className="font-medium text-xs sm:text-[15px] leading-tight sm:leading-snug text-text-espresso group-hover:text-accent-terracotta line-clamp-2 min-h-[32px] sm:min-h-[44px] transition-colors">
          <Link to={href}>{product.name}</Link>
        </h3>
      </div>
      <div className="pt-2 sm:pt-3 mt-1 border-t border-border-warm/60 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col">
          <div className="flex items-baseline gap-1">
            {product.from && <From />}
            <span className="text-[17px] max-sm:text-xs font-bold text-accent-terracotta price-num">{formatPrice(product.price)}</span>
            <span className="text-[10px] sm:text-[11px] text-text-roasted font-medium">تومان</span>
          </div>
          {product.compareAt ? (
            <span className="text-[10px] sm:text-xs text-text-muted line-through price-num">{formatPrice(product.compareAt)} تومان</span>
          ) : (
            <span className="text-[10px] sm:text-xs text-text-muted opacity-0 hidden sm:inline">بدون تخفیف</span>
          )}
        </div>
        <Link
          className="w-full sm:w-auto py-1.5 sm:py-2 px-2 sm:px-3 rounded-lg sm:rounded-xl bg-surface-container hover:bg-accent-terracotta text-text-espresso hover:text-white border border-border-warm hover:border-accent-terracotta transition-all duration-200 inline-flex items-center justify-center gap-1 text-[11px] sm:text-xs font-semibold shrink-0 group/btn"
          to={href}
        >
          <Icon name="visibility" className="text-[14px] sm:text-[16px] text-text-muted group-hover/btn:text-white transition-colors" />
          <span>مشاهده جزئیات</span>
        </Link>
      </div>
    </div>
  )
}
