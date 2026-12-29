import { VIEWS, categoryImage } from '../data/categories'
import { useApi, type ListDto, type TopCategoryDto } from '../lib/api'

export type Tile = { slug: string; name: string; image: string; count: number }

/** The main categories that have goods, with the girls' and boys' pages after the first one, as in the approved strip. */
export function useCategories(genders: { gender: string; count: number }[] | undefined) {
  const answer = useApi<TopCategoryDto[]>('/categories')
  const tiles: Tile[] = (answer.data ?? []).filter((c) => c.productCount > 0).map((c) => ({ slug: c.slug, name: c.name, image: categoryImage(c.slug), count: c.productCount }))
  const views = ['girls', 'boys'].flatMap((slug): Tile[] => {
    const count = genders?.find((g) => g.gender === VIEWS[slug].query.gender)?.count ?? 0
    return count ? [{ slug, name: VIEWS[slug].name, image: categoryImage(slug), count }] : []
  })
  tiles.splice(1, 0, ...views)
  return { ...answer, tiles }
}

/** The age page is counted by its own question: the counts by age overlap. */
export function useNewborn() {
  const answer = useApi<ListDto>('/products?age=0-12&pageSize=1')
  const count = answer.data?.total
  const tile: Tile | null = count ? { slug: 'newborn', name: VIEWS.newborn.name, image: categoryImage('newborn'), count } : null
  return { ...answer, tile }
}
