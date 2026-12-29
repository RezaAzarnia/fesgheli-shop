import { products } from './products'

/**
 * INVENTED star ratings and numbers of reviews of the sample goods, kept only until the owner decides whether they go
 * (docs/modules/storefront-connection.md). The server knows no ratings; goods outside the sample have none.
 */
export function demoRating(slug: string): { rating: number; reviewCount: number } | undefined {
  return products.find((p) => p.slug === slug)
}
