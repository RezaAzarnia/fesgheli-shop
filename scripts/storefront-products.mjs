// The products of the storefront's sample catalogue, in the form that apps/api/src/products/import-cli.ts takes:
//   node scripts/storefront-products.mjs > products.json
// Left out on purpose: ratings, reviews, sales and "new" are invented; the numbers 30 to 50 only repeat the age filter (docs/PRODUCT_SIZE_REVIEW_FA.md).
import { products } from '../front/src/data/products.ts'

/** The narrowest category that the address of the product proves. Otherwise its first category that the shop has. */
const BY_WORD = [[/booties/, 'booties-socks'], [/bib$/, 'bibs'], [/hat$/, 'hats-headbands'], [/swaddle/, 'swaddles'], [/blanket/, 'baby-blankets'], [/teether|sunhat/, 'accessories'], [/pinafore/, 'pinafores'], [/dungaree/, 'overalls'], [/cardigan/, 'cardigans'], [/vest$/, 'vests'], [/sleepsuit/, 'sleepsuits'], [/longsleeve-bodysuit/, 'long-sleeve-bodysuits'], [/set$/, 'multi-piece-sets']]
const NOT_CATEGORIES = ['girls', 'boys', 'newborn'] // a gender, and an age
const ATTRIBUTE = { organic: 'cotton', waffle: 'waffle', linen: 'linen', merino: 'merino' }
const SIZE = { 'ابعاد ۸۰×۱۰۰ سانتیمتر': '۸۰×۱۰۰ سانتی‌متر' }

process.stdout.write(`${JSON.stringify(products.map((p) => {
  const own = BY_WORD.find(([word]) => word.test(p.slug))?.[1], rest = p.categories.filter((c) => !NOT_CATEGORIES.includes(c) && !(own && ['blankets', 'accessories', 'pants', 'sleepwear', 'knitwear', 'dresses', 'rompers', 'bodysuits'].includes(c)))
  return {
    slug: p.slug, name: p.name, subtitle: p.caption, description: [p.note, ...(p.details ?? [])].join('\n\n'), gender: p.categories.includes('girls') ? 'GIRLS' : p.categories.includes('boys') ? 'BOYS' : null,
    categories: [...new Set([...(own ? [own] : []), ...rest])], attributes: p.fabric ? [ATTRIBUTE[p.fabric]] : [],
    priceToman: p.price, compareAtToman: p.compareAt ?? null, colors: p.colors.map((c) => c.swatch), sizes: p.sizeOptions.map((s) => SIZE[s] ?? s), pictures: [...new Set([p.image, ...(p.gallery ?? [])])].map((f) => f.split('/').at(-1)),
  }
}), null, 1)}\n`)
