import { useState } from 'react'
import { Link } from 'react-router'
import { Icon } from '../components/common/Icon'
import type { IconName } from '../components/common/iconPaths'
import { CuratedCard, NewArrivalCard } from '../components/products/HomeCards'
import { CardsWaiting, ServerAway } from '../components/common/ServerAway'
import { useCategories } from '../hooks/useCategories'
import { retryFailed, useApi, type ListDto } from '../lib/api'
import { cardOf } from '../lib/catalog'
import { cx, toFa } from '../lib/format'

type TabId = 'bestsellers' | 'discounts' | 'sleepwear'
const TABS: { id: TabId; label: string; more: string }[] = [
  { id: 'bestsellers', label: 'پرفروش‌ترین‌ها', more: '/shop?sort=bestselling' },
  { id: 'discounts', label: 'تخفیف‌های ویژه', more: '/shop?discount=1' },
  { id: 'sleepwear', label: 'کالکشن خواب و نوزادی', more: '/category/sleepwear' },
]

const NEW_ARRIVALS = 4
const IN_A_TAB = 6
/** The first tab has no question of its own: the server knows no sales yet, so it shows the goods that follow the new arrivals. */
const TAB_QUESTION: Record<TabId, string | null> = {
  bestsellers: null,
  discounts: `/products?discount=true&sort=discount&pageSize=${IN_A_TAB}`,
  sleepwear: `/products?category=sleepwear&pageSize=${IN_A_TAB}`,
}
const NO_GOODS = <p className="col-span-full text-center py-space-xl font-body-sm text-body-sm text-text-cocoa">به‌زودی با محصولات تازه برمی‌گردیم.</p>

const PILLARS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'spa', title: '۱۰۰٪ پنبه ارگانیک', text: 'استفاده انحصاری از پنبه خالص بدون مواد شیمیایی و رنگ‌های حساسیت‌زا.' },
  { icon: 'content_cut', title: 'دوخت بدون درز آزاردهنده', text: 'درزهای تخت و اتیکت‌های چاپی خارجی بدون کوچک‌ترین زبری برای پوست نوزاد.' },
  { icon: 'recycling', title: 'رنگ‌های پایدار و گیاهی', text: 'طیف رنگی ملایم خاک و طبیعت که در شستشوهای مکرر تغییر رنگ نمی‌دهد.' },
  { icon: 'lock_reset', title: '۷ روز مهلت تعویض', text: 'امکان تعویض بی‌دغدغه سایز با هماهنگی سریع واحد پشتیبانی فسقلی.' },
]

const COMMUNITY = [
  { src: '/assets/images/home/community-1.jpg', alt: 'مادری که نوزاد چهارماهه‌اش را با رامپر وافل کرم در آغوش گرفته' },
  { src: '/assets/images/home/community-2.jpg', alt: 'کودک خندان با ژاکت بافت مریم‌گلی و اسباب‌بازی‌های چوبی' },
  { src: '/assets/images/home/community-3.jpg', alt: 'نوزاد خوابیده در پتوی موسلین گیاهی' },
  { src: '/assets/images/home/community-4.jpg', alt: 'دختر کوچک با پیراهن نخی گلدار در باغ' },
  { src: '/assets/images/home/community-5.jpg', alt: 'پاهای کوچک نوزاد با پاپوش بافتنی دست‌دوز' },
]

/** «/» — ui/index (main content). */
export function HomePage() {
  const [tab, setTab] = useState<TabId>('bestsellers')
  const activeTab = TABS.find((t) => t.id === tab) ?? TABS[0]
  const newest = useApi<ListDto>(`/products?pageSize=${NEW_ARRIVALS + IN_A_TAB}&facets=true`)
  const categories = useCategories(newest.data?.facets?.genders)
  const goods = newest.data?.items.map(cardOf) ?? []
  const question = TAB_QUESTION[tab]
  const asked = useApi<ListDto>(question)
  const shown = question ? asked : newest
  const retry = () => retryFailed(newest, categories, asked)
  const inTab = question ? (asked.data?.items.map(cardOf) ?? []) : goods.length > NEW_ARRIVALS ? goods.slice(NEW_ARRIVALS) : goods

  return (
    <main className="main-trim w-full pt-28 bg-bg-canvas min-h-[calc(100vh-28rem)]">
      <div className="flex flex-col w-full">
        {/* 1. Editorial Calm Hero */}
        <section className="w-full max-w-[80rem] mx-auto px-margin md:px-margin-tablet lg:px-margin-desktop py-space-xl lg:py-space-2xl">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-xl lg:gap-gutter-desktop items-center">
            <div className="lg:col-span-6 flex flex-col items-start gap-space-md order-2 lg:order-1">
              <div className="inline-flex items-center gap-space-xs px-space-sm py-space-2xs rounded-full bg-stock-sage-bg text-stock-sage font-label-sm text-label-sm">
                <Icon name="eco" className="text-[16px]" />
                <span>کالکشن ارگانیک بهار و تابستان ۱۴۰۴</span>
              </div>
              <h1 className="font-display-hero text-display-hero text-text-espresso">
                دنیای لطیف لباس‌های
                <span className="text-accent-terracotta block mt-1">نوزادی و کودک</span>
              </h1>
              <p className="font-body-lg text-body-lg text-text-roasted max-w-xl leading-relaxed">
                الیاف ۱۰۰٪ پنبه ارگانیک ضدحساسیت، دوخته‌شده با مهر و ظرافت برای لطیف‌ترین پوست‌ها.
              </p>
              <div className="flex flex-wrap items-center gap-space-sm pt-space-xs w-full sm:w-auto">
                <Link
                  className="w-full sm:w-auto px-space-xl py-space-sm rounded-full bg-accent-terracotta-deep text-on-primary font-label-md text-label-md hover:bg-primary transition-all duration-300 text-center shadow-sm hover:shadow-md"
                  to="/shop"
                >
                  مشاهده کالکشن جدید
                </Link>
                <Link
                  className="w-full sm:w-auto px-space-lg py-space-sm rounded-full bg-surface-ivory text-text-espresso font-label-md text-label-md hover:bg-surface-container transition-colors text-center shadow-sm"
                  to={goods[0] ? `/product/${goods[0].slug}?size-guide=1` : '/shop'}
                >
                  راهنمای سایزبندی
                </Link>
              </div>
              <div className="flex items-center gap-space-lg pt-space-md mt-space-xs">
                <div className="flex items-center gap-space-xs text-text-roasted font-body-sm text-body-sm">
                  <Icon name="check_circle" className="text-stock-sage text-[20px]" />
                  <span>۱۰۰٪ الیاف طبیعی پنبه</span>
                </div>
                <div className="w-1.5 h-1.5 rounded-full bg-border-warm"></div>
                <div className="flex items-center gap-space-xs text-text-roasted font-body-sm text-body-sm">
                  <Icon name="verified_user" className="text-stock-sage text-[20px]" />
                  <span>تاییدیه الیاف ضد حساسیت</span>
                </div>
              </div>
            </div>
            <div className="lg:col-span-6 order-1 lg:order-2 flex justify-center">
              <div className="relative w-full max-w-[34rem] aspect-[4/5] rounded-[2rem] overflow-hidden bg-surface-sand shadow-sm">
                <img
                  alt="نوزاد ملایم در سرهمی پنبه‌ای فسقلی"
                  className="w-full h-full object-cover object-center transition-transform duration-700 hover:scale-[1.02]"
                  src="/assets/images/home/hero-newborn-romper.jpg"
                />
                <div className="absolute bottom-4 right-4 bg-surface-ivory/90 backdrop-blur-md px-space-md py-space-xs rounded-full shadow-sm flex items-center gap-space-xs text-text-espresso font-label-sm text-label-sm">
                  <span className="w-2 h-2 rounded-full bg-stock-sage"></span>
                  <span>کالکشن دست‌دوز نوزادی</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Minimal Circular Categories Strip */}
        <section id="categories" className="w-full max-w-[80rem] mx-auto px-margin md:px-margin-tablet lg:px-margin-desktop py-space-xl">
          <div className="flex items-center justify-between mb-space-lg">
            <div>
              <h2 className="font-headline-md text-headline-md text-text-espresso">دسته‌بندی‌های لطیف فسقلی</h2>
              <p className="font-body-sm text-body-sm text-text-cocoa mt-0.5">پوشاک تفکیک‌شده بر اساس راحتی فرزند شما</p>
            </div>
            <Link className="font-label-md text-label-md text-accent-terracotta hover:text-accent-terracotta-deep transition-colors flex items-center gap-1" to="/categories">
              <span>تمام دسته‌ها</span>
              <Icon name="arrow_back" className="text-[18px]" />
            </Link>
          </div>
          <div className="grid grid-cols-4 md:grid-cols-8 gap-space-sm md:gap-space-md">
            {!categories.data && !categories.error && <CardsWaiting n={8} className="aspect-square !rounded-full" />}
            {categories.tiles.slice(0, 8).map((cat) => (
              <Link key={cat.slug} className="group flex flex-col items-center text-center gap-space-xs" to={`/category/${cat.slug}`}>
                <div className="w-20 h-20 sm:w-24 sm:h-24 aspect-square rounded-full bg-surface-ivory p-1.5 border border-border-warm shadow-sm group-hover:shadow-md group-hover:scale-105 transition-all duration-300 flex items-center justify-center">
                  <div className="w-full h-full rounded-full overflow-hidden bg-surface-sand aspect-square">
                    <img className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" alt={cat.name} src={cat.image} />
                  </div>
                </div>
                <span className="font-label-sm text-label-sm text-text-espresso group-hover:text-accent-terracotta transition-colors font-medium mt-1">{cat.name}</span>
                <span className="font-caption text-caption text-text-cocoa -mt-1">
                  {toFa(cat.count)} مدل
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* 3. New Arrivals Grid */}
        <section className="w-full max-w-[80rem] mx-auto px-margin md:px-margin-tablet lg:px-margin-desktop py-space-xl">
          <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-space-xs mb-space-lg">
            <div>
              <span className="font-label-sm text-label-sm text-accent-terracotta font-semibold">انتخاب روز</span>
              <h2 className="font-headline-md text-headline-md text-text-espresso">ورودی‌های تازه کالکشن</h2>
            </div>
            <Link className="font-label-md text-label-md text-text-espresso hover:text-accent-terracotta-deep transition-colors flex items-center gap-1" to="/shop">
              <span>مشاهده همه تازه رسیده‎‌ها</span>
              <Icon name="arrow_back" className="text-[18px]" />
            </Link>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-space-md lg:gap-gutter-desktop">
            {newest.error && (
              <div className="col-span-full">
                <ServerAway retry={retry} />
              </div>
            )}
            {newest.loading && !newest.data && <CardsWaiting n={NEW_ARRIVALS} className="aspect-[4/6]" />}
            {newest.data && goods.length === 0 && NO_GOODS}
            {goods.slice(0, NEW_ARRIVALS).map((p) => (
              <NewArrivalCard key={p.slug} product={p} />
            ))}
          </div>
        </section>

        {/* 4. Editorial Split Banners */}
        <section className="w-full max-w-[80rem] mx-auto px-margin md:px-margin-tablet lg:px-margin-desktop py-space-xl">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-space-lg">
            <div className="relative rounded-3xl overflow-hidden bg-surface-sand p-space-lg md:p-space-xl flex flex-col justify-end min-h-[320px] shadow-sm">
              <div className="absolute inset-0 z-0">
                <img className="w-full h-full object-cover" alt="کودک با پلیور بافت خرسی در نور گرم" src="/assets/images/home/banner-bear-knits.jpg" />
                <div className="absolute inset-0 bg-gradient-to-t from-text-espresso/80 via-text-espresso/30 to-transparent"></div>
              </div>
              <div className="relative z-10 flex flex-col items-start gap-space-xs text-on-primary">
                <span className="px-space-xs py-0.5 rounded-full bg-surface-ivory/20 backdrop-blur-sm text-surface-bright font-caption text-caption">کالکشن فصلی</span>
                <h3 className="font-headline-md text-headline-md font-bold">بافت‌های گرم خرسی</h3>
                <p className="font-body-sm text-body-sm text-surface-bright/90 max-w-sm">نرم‌ترین کامواهای گیاهی بدون پرزدهی، محافظ کودکان در نسیم‌های خنک.</p>
                <Link
                  className="mt-space-xs px-space-md py-space-xs rounded-full bg-surface-ivory text-text-espresso hover:bg-surface-cream transition-colors font-label-md text-label-md flex items-center gap-1"
                  to="/category/knitwear"
                >
                  <span>کالکشن بافتنی</span>
                  <Icon name="arrow_back" className="text-[18px]" />
                </Link>
              </div>
            </div>
            <div className="relative rounded-3xl overflow-hidden bg-surface-container p-space-lg md:p-space-xl flex flex-col justify-end min-h-[320px] shadow-sm">
              <div className="absolute inset-0 z-0">
                <img className="w-full h-full object-cover" alt="جعبه هدیه سیسمونی با قنداق، دندان‌گیر چوبی و پاپوش" src="/assets/images/home/banner-gift-sets.jpg" />
                <div className="absolute inset-0 bg-gradient-to-t from-text-espresso/80 via-text-espresso/30 to-transparent"></div>
              </div>
              <div className="relative z-10 flex flex-col items-start gap-space-xs text-on-primary">
                <span className="px-space-xs py-0.5 rounded-full bg-surface-ivory/20 backdrop-blur-sm text-surface-bright font-caption text-caption">هدیه ماندگار</span>
                <h3 className="font-headline-md text-headline-md font-bold">پک‌های کادویی و سیسمونی</h3>
                <p className="font-body-sm text-body-sm text-surface-bright/90 max-w-sm">بسته‌بندی نفیس و بهداشتی، هدیه‌ای سرشار از آرامش برای جشن تولد نوزاد.</p>
                <Link
                  className="mt-space-xs px-space-md py-space-xs rounded-full bg-surface-ivory text-text-espresso hover:bg-surface-cream transition-colors font-label-md text-label-md flex items-center gap-1"
                  to="/category/hospital-set"
                >
                  <span>مشاهده پک‌های هدیه</span>
                  <Icon name="arrow_back" className="text-[18px]" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Curated Tabbed Showcase */}
        <section className="w-full max-w-[80rem] mx-auto px-margin md:px-margin-tablet lg:px-margin-desktop py-space-xl">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-space-md mb-space-lg">
            <div>
              <h2 className="font-headline-md text-headline-md text-text-espresso">برگزیده‌های خانواده فسقلی</h2>
              <p className="font-body-sm text-body-sm text-text-cocoa">محبوب‌ترین تن‌پوش‌ها به انتخاب مادران و پدران خوش‌سلیقه</p>
            </div>
            <div className="flex flex-wrap items-center gap-space-xs">
              <div className="inline-flex p-1 bg-surface-container rounded-full" role="tablist">
                {TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={tab === t.id}
                    onClick={() => setTab(t.id)}
                    className={cx(
                      'px-space-md py-space-2xs rounded-full font-label-sm text-label-sm transition-all',
                      tab === t.id ? 'bg-accent-terracotta-deep text-on-primary' : 'text-text-roasted hover:text-text-espresso',
                      tab === t.id && t.id !== 'bestsellers' && 'shadow-sm',
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <Link className="px-space-md py-space-2xs rounded-full bg-surface-ivory text-text-espresso font-label-sm text-label-sm hover:bg-surface-sand transition-colors shadow-sm" to="/shop">
                مشاهده همه محصولات
              </Link>
            </div>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-space-md lg:gap-gutter-desktop">
            {question && shown.error && (
              <div className="col-span-full">
                <ServerAway retry={retry} />
              </div>
            )}
            {shown.loading && inTab.length === 0 && <CardsWaiting n={IN_A_TAB} className="aspect-[4/5]" />}
            {!shown.loading && shown.data && inTab.length === 0 && NO_GOODS}
            {inTab.map((p) => (
              <CuratedCard key={p.slug} product={p} />
            ))}
          </div>
          <div className="mt-12 text-center flex justify-center">
            <Link
              to={activeTab.more}
              className="inline-flex items-center gap-2 px-8 py-3 rounded-full bg-[#8e4c37] text-white hover:bg-[#733c2a] transition-all font-medium text-sm shadow-sm hover:shadow"
            >
              <span>مشاهده همه محصولات این بخش</span>
              <Icon name="arrow_left_alt" className="text-[18px]" />
            </Link>
          </div>
        </section>

        {/* 6. Why Fesgholi: 4 Minimal Pillars */}
        <section className="w-full max-w-[80rem] mx-auto px-margin md:px-margin-tablet lg:px-margin-desktop py-space-xl">
          <div className="bg-surface-secondary border border-border-warm rounded-3xl p-space-lg md:p-space-xl shadow-sm">
            <div className="text-center max-w-xl mx-auto mb-space-xl">
              <span className="font-label-sm text-label-sm text-accent-terracotta font-semibold">تعهد بوتیک فسقلی</span>
              <h2 className="font-headline-md text-headline-md text-text-espresso mt-1">چرا مادران به فسقلی اعتماد می‌کنند؟</h2>
              <p className="font-body-sm text-body-sm text-text-cocoa mt-2">توجه به جزئی‌ترین الگوهای دوخت برای آسایش و امنیت پوست فرشته‌های کوچک</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-md">
              {PILLARS.map((pl) => (
                <div key={pl.title} className="bg-surface-container-low rounded-2xl p-space-md flex flex-col items-start gap-space-xs">
                  <div className="w-12 h-12 rounded-full bg-stock-sage-bg text-stock-sage flex items-center justify-center">
                    <Icon name={pl.icon} className="text-[24px]" />
                  </div>
                  <h4 className="font-title-card text-title-card text-text-espresso font-bold mt-1">{pl.title}</h4>
                  <p className="font-body-sm text-body-sm text-text-roasted leading-relaxed">{pl.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 7. Community Moments */}
        <section className="w-full max-w-[80rem] mx-auto px-margin md:px-margin-tablet lg:px-margin-desktop py-space-xl">
          <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-space-xs mb-space-lg">
            <div>
              <span className="font-label-sm text-label-sm text-accent-terracotta font-semibold">همراه با شما</span>
              <h2 className="font-headline-md text-headline-md text-text-espresso">لبخندهای کوچک در لباس فسقلی</h2>
            </div>
            <span className="font-label-md text-label-md text-text-cocoa dir-ltr">@fesgholi_kids</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-space-sm">
            {COMMUNITY.map((img, i) => (
              <div key={img.src} className={cx('aspect-square rounded-2xl overflow-hidden bg-surface-sand shadow-sm group', i === 4 && 'col-span-2 sm:col-span-1')}>
                <img className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" alt={img.alt} src={img.src} />
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  )
}
