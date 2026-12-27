/**
 * What an empty shop starts with (approved in D-28 and D-38). Read once by starter-cli, never by the running application:
 * after that the panel decides, and nothing in the code knows a category, colour or size by name.
 * Left out on purpose: brands and size guides (nobody has given real ones), and the ages of the sizes 30 to 50 (to be read from the garments).
 */
type Category = [slug: string, name: string, children?: Category[]]
export const CATEGORIES: Category[] = [
  ['rompers', 'سرهمی و رامپر', [['sleepsuits', 'سرهمی'], ['short-rompers', 'رامپر'], ['overalls', 'بیلر']]],
  ['bodysuits', 'بادی و زیردکمه', [['long-sleeve-bodysuits', 'آستین‌بلند'], ['short-sleeve-bodysuits', 'آستین‌کوتاه'], ['sleeveless-bodysuits', 'رکابی']]],
  ['tops', 'بلوز و تی‌شرت', [['blouses', 'بلوز'], ['t-shirts', 'تی‌شرت']]],
  ['dresses', 'پیراهن و سارافون', [['classic-dresses', 'پیراهن'], ['pinafores', 'سارافون']]],
  ['pants', 'شلوار و لگ', [['trousers', 'شلوار'], ['leggings', 'لگ'], ['shorts', 'شلوارک']]],
  ['knitwear', 'بافت و ژاکت', [['cardigans', 'ژاکت'], ['pullovers', 'پلیور'], ['vests', 'جلیقه']]],
  ['outerwear', 'لباس بیرون', [['jackets', 'کاپشن'], ['coats', 'پالتو'], ['raincoats', 'بارانی']]],
  ['sleepwear', 'لباس خواب'],
  ['sets', 'ست لباس', [['hospital-set', 'ست بیمارستانی'], ['multi-piece-sets', 'ست چندتکه']]],
  ['blankets', 'پتو و قنداق', [['baby-blankets', 'پتو'], ['swaddles', 'قنداق']]],
  ['accessories', 'اکسسوری', [['hats-headbands', 'کلاه و هدبند'], ['booties-socks', 'پاپوش و جوراب'], ['bibs', 'پیش‌بند']]],
]
/** The colours of today's products. */
export const COLORS: [code: string, name: string, hex: string, family: string][] = [
  ['CRM', 'کرم شیری', '#FAF5EC', 'کرم و شیری'], ['BON', 'کرم استخوانی', '#EFE4D3', 'کرم و شیری'], ['MLK', 'شیری عاجی', '#F7F1E6', 'کرم و شیری'],
  ['OAT', 'نخودی ملایم', '#E5D7C3', 'بژ و نخودی'], ['SND', 'ماسه گرم', '#E8D9C4', 'بژ و نخودی'], ['LAT', 'بژ لاته', '#F1E7DC', 'بژ و نخودی'],
  ['ROS', 'صورتی کالباسی خاکی', '#DEC4BC', 'صورتی'], ['BLS', 'صورتی ملایم', '#F0D3CF', 'صورتی'],
  ['CAR', 'کاراملی', '#C8946A', 'قهوه‌ای'], ['HON', 'عسلی', '#C9945F', 'قهوه‌ای'], ['HZL', 'فندقی', '#B48A68', 'قهوه‌ای'], ['NAT', 'چوب طبیعی', '#D9B98F', 'قهوه‌ای'],
  ['TER', 'تراکوتا', '#AE6047', 'آجری'], ['SAG', 'سبز مریم‌گلی', '#A9B79A', 'سبز'], ['OLV', 'زیتونی', '#6E7B4B', 'سبز'],
]
type Size = [code: string, label: string, minAgeMonths?: number, maxAgeMonths?: number]
export const SIZE_SYSTEMS: { name: string; kind: string; sizes: Size[] }[] = [
  { name: 'سنی', kind: 'AGE', sizes: [
    ['0003', '۰ تا ۳ ماه', 0, 3], ['0306', '۳ تا ۶ ماه', 3, 6], ['0609', '۶ تا ۹ ماه', 6, 9], ['0612', '۶ تا ۱۲ ماه', 6, 12], ['0912', '۹ تا ۱۲ ماه', 9, 12],
    ['1218', '۱۲ تا ۱۸ ماه', 12, 18], ['1224', '۱ تا ۲ سال', 12, 24], ['1824', '۱۸ تا ۲۴ ماه', 18, 24], ['2436', '۲ تا ۳ سال', 24, 36],
  ] },
  { name: 'عددی', kind: 'NUMBER', sizes: [['30', '۳۰'], ['35', '۳۵'], ['40', '۴۰'], ['45', '۴۵'], ['50', '۵۰']] },
  { name: 'آزاد', kind: 'FREE', sizes: [['FREE', 'تک‌سایز'], ['80X100', '۸۰×۱۰۰ سانتی‌متر']] },
]
export const ATTRIBUTES: [group: string, code: string, label: string][] = [
  ['FABRIC', 'cotton', 'پنبه'], ['FABRIC', 'waffle', 'وافل'], ['FABRIC', 'linen', 'کتان و لنین'], ['FABRIC', 'merino', 'پشم مرینوس'], ['FABRIC', 'muslin', 'موسلین'],
  ['SEASON', 'spring-summer', 'بهار و تابستان'], ['SEASON', 'autumn-winter', 'پاییز و زمستان'], ['SEASON', 'all-year', 'چهارفصل'],
]
export const STARTER = { categories: CATEGORIES, colors: COLORS, sizeSystems: SIZE_SYSTEMS, attributes: ATTRIBUTES }
