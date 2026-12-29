import { Link } from 'react-router'
import { Icon } from '../common/Icon'
import { From } from './From'
import { formatPercent, formatPrice } from '../../lib/format'
import type { Card } from '../../types'

/** «محصولات مشابه» card from ui/v3_1 (details link only, no direct add-to-cart). */
export function RelatedProductCard({ product }: { product: Card }) {
  const href = `/product/${product.slug}`
  return (
    <div className="bg-surface-card rounded-2xl p-2.5 sm:p-3.5 border border-border-warm/60 shadow-xs hover:shadow-sm transition-all flex flex-col justify-between group">
      <div>
        <div className="relative aspect-square rounded-xl overflow-hidden bg-surface-secondary/60 mb-2 sm:mb-3">
          <Link to={href} className="block w-full h-full">
            <img alt={product.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" src={product.image} srcSet={product.srcSet} sizes="(min-width: 768px) 25vw, 50vw" />
          </Link>
          {product.discount ? (
            <span className="absolute top-1.5 right-1.5 sm:top-2 sm:right-2 bg-badge-discount-bg text-badge-discount text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full">{formatPercent(product.discount)} تخفیف</span>
          ) : null}
        </div>
        <h3 className="text-xs md:text-sm font-semibold text-text-espresso group-hover:text-accent-terracotta transition-colors line-clamp-1 mb-0.5 sm:mb-1">
          <Link to={href}>{product.name}</Link>
        </h3>
        <span className="text-[10px] sm:text-[11px] text-text-muted block mb-2 sm:mb-3 line-clamp-1">{product.shortNote ?? product.caption}</span>
      </div>
      <div className="pt-2 border-t border-border-subtle/80 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
        <div className="flex flex-col">
          <div className="flex items-baseline gap-1">
            {product.from && <From />}
            <span className="text-xs md:text-sm font-bold text-accent-terracotta price-num">{formatPrice(product.price)}</span>
            <span className="text-[10px] text-text-espresso">تومان</span>
          </div>
          {product.compareAt ? <span className="text-[9px] sm:text-[10px] text-text-muted line-through price-num">{formatPrice(product.compareAt)} تومان</span> : null}
        </div>
        <Link
          className="inline-flex items-center justify-center gap-1 text-[10px] sm:text-[11px] font-semibold text-accent-terracotta hover:text-accent-terracotta-deep bg-surface-secondary/70 hover:bg-surface-secondary px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-full transition-colors w-full sm:w-auto"
          to={href}
        >
          <span>مشاهده جزئیات</span>
          <Icon name="arrow_back" className="text-[12px] sm:text-[13px]" />
        </Link>
      </div>
    </div>
  )
}
