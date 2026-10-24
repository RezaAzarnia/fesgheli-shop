import type { Category, CategorySlug } from '../types'

const img = (f: string) => `/assets/images/categories/${f}`

/** Order of the first eight = homepage category strip (ui/index). */
export const categories: Category[] = [
  { slug: 'rompers', name: 'سرهمی و رامپر', shopLabel: 'سرهمی و رامپر نخی', image: img('rompers.jpg'), unit: 'مدل' },
  { slug: 'girls', name: 'لباس دخترانه', image: img('girls.jpg'), unit: 'مدل' },
  { slug: 'boys', name: 'لباس پسرانه', image: img('boys.jpg'), unit: 'مدل' },
  { slug: 'hospital-set', name: 'ست بیمارستانی', image: img('hospital-set.jpg'), unit: 'پک' },
  { slug: 'bodysuits', name: 'بادی و زیردکمه', shopLabel: 'بادی و زیردکمه‌دار', image: img('bodysuits.jpg'), unit: 'مدل' },
  { slug: 'knitwear', name: 'بافت و ژاکت', shopLabel: 'ژاکت و پلیور بافت', image: img('knitwear.jpg'), unit: 'مدل' },
  { slug: 'pants', name: 'شلوار و لگ', image: img('pants.jpg'), unit: 'مدل' },
  { slug: 'accessories', name: 'اکسسوری و کلاه', image: img('accessories.jpg'), unit: 'مدل' },
  { slug: 'dresses', name: 'پیراهن و سارافون', shopLabel: 'پیراهن و سارافون' },
  { slug: 'blankets', name: 'پتو و پاپوش نوزاد', shopLabel: 'پتوی وافل و پاپوش نوزاد' },
  { slug: 'newborn', name: 'کالکشن نوزادی' },
  { slug: 'sleepwear', name: 'کالکشن خواب و نوزادی' },
]

export const homeCategories = categories.slice(0, 8)

/** The five category checkboxes in the shop sidebar, in their approved order. */
export const shopCategorySlugs: CategorySlug[] = ['rompers', 'bodysuits', 'dresses', 'knitwear', 'blankets']

export function getCategory(slug: string | undefined): Category | undefined {
  return categories.find((c) => c.slug === slug)
}
