const img = (f: string) => `/assets/images/${f}`

/** Pictures for the addresses we have one for. Names, order and numbers of the categories come from the server. */
const IMAGES: Record<string, string> = {
  rompers: img('categories/rompers.jpg'),
  girls: img('categories/girls.jpg'),
  boys: img('categories/boys.jpg'),
  sets: img('categories/hospital-set.jpg'),
  bodysuits: img('categories/bodysuits.jpg'),
  knitwear: img('categories/knitwear.jpg'),
  pants: img('categories/pants.jpg'),
  accessories: img('categories/accessories.jpg'),
  dresses: img('products/velvet-bow-party-dress.jpg'),
  blankets: img('products/merino-milk-blanket.jpg'),
  newborn: img('products/wooden-button-waffle-romper.jpg'),
  sleepwear: img('products/beige-footed-sleepsuit.jpg'),
}
export const categoryImage = (slug: string) => IMAGES[slug] ?? img('pages/search-folded-clothes.jpg')

/**
 * Addresses under /category/ that are no categories (D-38): the approved menu leads to a gender and to an age. "ages" are the ages
 * that can be chosen there.
 */
export const VIEWS: Record<string, { name: string; query: Record<string, string>; ages?: string[] }> = {
  girls: { name: 'لباس دخترانه', query: { gender: 'GIRLS' } },
  boys: { name: 'لباس پسرانه', query: { gender: 'BOYS' } },
  newborn: { name: 'کالکشن نوزادی', query: { age: '0-12' }, ages: ['0-3', '3-6', '6-12'] },
}
