import { Link } from 'react-router'
import { Icon } from '../common/Icon'
import { formatPercent, formatPrice } from '../../lib/format'
import type { Product } from '../../types'

/** «محصولات مشابه» card from ui/v3_1 (details link only, no direct add-to-cart). */
export function RelatedProductCard({ product }: { product: Product }) {
  const href = `/product/${product.slug}`
  return (
    <div className="bg-surface-card rounded-2xl p-3.5 border border-border-warm/60 shadow-xs hover:shadow-sm transition-all flex flex-col justify-between group">
      <div>
        <div className="relative aspect-square rounded-xl overflow-hidden bg-surface-secondary/60 mb-3">
          <Link to={href} className="block w-full h-full">
            <img alt={product.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" src={product.image} />
          </Link>
          {product.discount ? (
            <span className="absolute top-2 right-2 bg-badge-discount-bg text-badge-discount text-[10px] font-bold px-2 py-0.5 rounded-full">{formatPercent(product.discount)} تخفیف</span>
          ) : null}
        </div>
        <h3 className="text-xs md:text-sm font-semibold text-text-espresso group-hover:text-accent-terracotta transition-colors line-clamp-1 mb-1">
          <Link to={href}>{product.name}</Link>
        </h3>
        <span className="text-[11px] text-text-muted block mb-3">{product.shortNote ?? product.caption}</span>
      </div>
      <div className="pt-2 border-t border-border-subtle/80 flex items-center justify-between">
        <div className="flex flex-col">
          <div className="flex items-baseline gap-1">
            <span className="text-xs md:text-sm font-bold text-accent-terracotta price-num">{formatPrice(product.price)}</span>
            <span className="text-[10px] text-text-espresso">تومان</span>
          </div>
          {product.compareAt ? <span className="text-[10px] text-text-muted line-through price-num">{formatPrice(product.compareAt)} تومان</span> : null}
        </div>
        <Link
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent-terracotta hover:text-accent-terracotta-deep bg-surface-secondary/70 hover:bg-surface-secondary px-2.5 py-1.5 rounded-full transition-colors"
          to={href}
        >
          <span>مشاهده جزئیات</span>
          <Icon name="arrow_back" className="text-[13px]" />
        </Link>
      </div>
    </div>
  )
}
