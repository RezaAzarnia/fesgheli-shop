import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { Icon } from '../components/common/Icon'
import { products } from '../data/products'
import { matchesText } from '../lib/catalog'
import { ShopPage } from './ShopPage'

const POPULAR = ['سرهمی پنبه‌ای', 'بادی آستین بلند', 'پتوی کتان']

const SHORTCUTS = [
  { to: '/category/newborn', title: 'لباس نوزادی', text: 'کالکشن بدو تولد تا ۱۲ ماه', img: '/assets/images/pages/search-cat-newborn.jpg', alt: 'سرهمی بافت کرم نوزادی از پنبه ارگانیک' },
  { to: '/category/girls', title: 'لباس دخترانه', text: 'پیراهن، سارافون و ست‌های نخی', img: '/assets/images/pages/search-cat-girls.jpg', alt: 'پیراهن موسلین تراکوتا با دکمه‌های چوبی' },
  { to: '/category/bodysuits', title: 'بادی و سرهمی', text: 'الیاف ۱۰۰٪ پنبه ارگانیک ضدحساسیت', img: '/assets/images/pages/search-cat-bodysuits.jpg', alt: 'بادی کبریتی پنبه ارگانیک' },
]

/** «/search?q=» — shop layout when there are matches, otherwise ui/_8 (no results). */
export function SearchPage() {
  const [params] = useSearchParams()
  const query = (params.get('q') ?? '').trim()
  if (!query) return <Navigate to="/shop" replace />
  const hasResults = products.some((p) => matchesText(p, query))
  return hasResults ? <ShopPage scope={{ kind: 'search', query }} /> : <NoResults key={query} query={query} />
}

function NoResults({ query }: { query: string }) {
  const navigate = useNavigate()
  const [term, setTerm] = useState(query)

  const search = (value: string) => {
    const q = value.trim()
    if (q) navigate(`/search?q=${encodeURIComponent(q)}`)
  }
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    search(term)
  }

  return (
    <main className="main-trim tw-forms w-full bg-bg-canvas">
      <div className="flex flex-col w-full">
        <div className="w-full max-w-[80rem] mx-auto px-margin md:px-margin-tablet lg:px-margin-desktop py-space-xl lg:py-space-2xl">
          <nav aria-label="راهنمای مسیر" className="mb-space-lg flex items-center gap-space-xs text-caption font-caption text-text-cocoa">
            <Link className="hover:text-accent-terracotta transition-colors" to="/">فسقلی</Link>
            <Icon name="chevron_left" className="text-[14px]" />
            <Link className="hover:text-accent-terracotta transition-colors" to="/shop">فروشگاه</Link>
            <Icon name="chevron_left" className="text-[14px]" />
            <span className="text-text-espresso font-label-sm">نتیجه جست‌وجو</span>
          </nav>
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter lg:gap-gutter-desktop items-center">
            <div className="lg:col-span-7 flex flex-col items-start gap-space-md lg:pl-space-xl">
              <div className="inline-flex items-center gap-1.5 px-space-sm py-1 rounded-full bg-surface-cream text-secondary text-caption font-label-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-accent-terracotta"></span>
                <span>نتیجه جست‌وجو</span>
              </div>
              <h1 className="font-display-hero text-headline-lg lg:text-display-hero text-text-espresso font-extrabold tracking-tight leading-[1.25]">
                محصولی با این جست‌وجو <br className="hidden sm:inline" /> <span className="text-accent-terracotta">پیدا نکردیم</span>
              </h1>
              <p className="font-body-lg text-body-lg text-text-roasted leading-relaxed max-w-xl">
                عبارت مورد نظر شما با کالکشن‌های فعلی ما تطبیق نداشت. شاید با یک عبارت ساده‌تر، املای دیگر یا انتخاب مستقیم دسته‌بندی‌ها، راحت‌تر به محصول دلخواهتان برسید.
              </p>
              <div className="w-full max-w-xl mt-space-xs flex flex-col gap-space-md">
                <form className="relative w-full" role="search" onSubmit={onSubmit}>
                  <div className="relative flex items-center w-full h-[54px] rounded-full bg-surface-ivory shadow-[0_2px_14px_rgba(56,37,30,0.06)] px-space-md transition-all focus-within:shadow-[0_4px_20px_rgba(142,76,55,0.14)]">
                    <Icon name="search" className="text-text-cocoa text-[22px] shrink-0 ml-2" />
                    <input
                      className="w-full h-full bg-transparent border-0 outline-none p-0 text-text-espresso font-body-md placeholder:text-text-cocoa text-right focus:ring-0 focus:outline-none"
                      name="q"
                      aria-label="عبارت جستجو"
                      placeholder="جستجوی نام لباس، جنس، رده سنی..."
                      type="text"
                      value={term}
                      onChange={(e) => setTerm(e.target.value)}
                    />
                    <button
                      aria-label="پاک کردن متن"
                      className="w-8 h-8 rounded-full flex items-center justify-center text-text-cocoa hover:text-text-espresso hover:bg-surface-cream transition-colors shrink-0 mr-1"
                      type="button"
                      onClick={() => setTerm('')}
                    >
                      <Icon name="close" className="text-[18px]" />
                    </button>
                  </div>
                </form>
                <div className="flex flex-wrap items-center gap-space-md pt-space-2xs">
                  <button
                    className="inline-flex items-center justify-center gap-space-xs px-8 py-3.5 rounded-full bg-accent-terracotta-deep text-on-primary text-label-md font-label-md hover:bg-primary shadow-[0_4px_14px_rgba(142,76,55,0.25)] hover:shadow-[0_6px_20px_rgba(142,76,55,0.35)] hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer"
                    type="button"
                    onClick={() => search(term)}
                  >
                    <span>جست‌وجوی دوباره</span>
                    <Icon name="arrow_back" className="text-[18px]" />
                  </button>
                  <Link className="inline-flex items-center gap-1.5 text-text-roasted hover:text-accent-terracotta font-label-md text-label-md transition-colors px-3 py-2 group" to="/shop">
                    <span>مشاهده همه محصولات</span>
                    <Icon name="west" className="text-[18px] group-hover:-translate-x-1 transition-transform" />
                  </Link>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-space-xs text-caption font-caption text-text-cocoa">
                  <span>جست‌وجوهای پرطرفدار:</span>
                  {POPULAR.map((w) => (
                    <button key={w} className="px-3 py-1 rounded-full bg-surface-cream/80 hover:bg-surface-cream text-text-espresso transition-colors" type="button" onClick={() => search(w)}>
                      {w}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="lg:col-span-5 w-full flex justify-center lg:justify-end mt-space-lg lg:mt-0">
              <div className="relative w-full max-w-[440px] aspect-[4/4.8] rounded-3xl overflow-hidden shadow-[0_12px_36px_rgba(56,37,30,0.09)] bg-surface-sand/40">
                <img
                  className="w-full h-full object-cover object-center transition-transform duration-700 hover:scale-105"
                  alt="لباس‌های تاشده نوزادی از الیاف طبیعی در نور صبح"
                  src="/assets/images/pages/search-folded-clothes.jpg"
                />
              </div>
            </div>
          </section>

          <section className="mt-space-2xl pt-space-lg">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-space-xs mb-space-lg">
              <div>
                <span className="text-caption font-caption text-stock-sage uppercase tracking-wider block mb-1">پیشنهاد دسترسی سریع</span>
                <h2 className="font-headline-md text-headline-md text-text-espresso font-bold">شاید این دسته‌بندی‌ها به کارتان بیایند</h2>
              </div>
              <Link className="text-caption font-label-md text-accent-terracotta hover:text-accent-terracotta-deep transition-colors inline-flex items-center gap-1 self-start sm:self-auto" to="/shop">
                <span>مشاهده کاتالوگ کامل</span>
                <Icon name="chevron_left" className="text-[16px]" />
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter">
              {SHORTCUTS.map((s) => (
                <Link
                  key={s.to}
                  className="group flex items-center gap-space-md p-space-sm rounded-2xl bg-surface-ivory shadow-[0_2px_12px_rgba(56,37,30,0.04)] hover:shadow-[0_8px_24px_rgba(56,37,30,0.08)] hover:-translate-y-1 transition-all"
                  to={s.to}
                >
                  <div className="w-20 h-20 rounded-xl overflow-hidden bg-surface-sand/50 shrink-0">
                    <img className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" alt={s.alt} src={s.img} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-title-card text-title-card text-text-espresso font-semibold group-hover:text-accent-terracotta transition-colors truncate">{s.title}</h3>
                    <p className="font-caption text-caption text-text-cocoa mt-0.5 truncate">{s.text}</p>
                    <span className="inline-flex items-center gap-1 font-label-sm text-caption text-secondary mt-1 group-hover:text-accent-terracotta transition-colors">
                      <span>مشاهده قطعات</span>
                      <Icon name="west" className="text-[14px] group-hover:-translate-x-1 transition-transform" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>

          <section className="mt-space-2xl pt-space-md pb-space-xs">
            <div className="p-space-lg rounded-2xl bg-surface-cream/50 flex flex-col md:flex-row items-center justify-between gap-space-md">
              <div className="flex items-center gap-space-md">
                <div className="w-12 h-12 rounded-full bg-surface-ivory flex items-center justify-center text-accent-terracotta shadow-sm shrink-0">
                  <Icon name="contact_support" className="text-[24px]" />
                </div>
                <div>
                  <h4 className="font-title-card text-title-card text-text-espresso font-bold">مدل یا سایز خاصی مدنظرتان است؟</h4>
                  <p className="font-caption text-caption text-text-cocoa mt-0.5">کارشناسان آتلیه فسقلی برای ثبت سفارش سفارشی یا راهنمایی سایزبندی در کنار شما هستند.</p>
                </div>
              </div>
              <Link
                className="shrink-0 px-6 py-2.5 rounded-full bg-surface-ivory text-text-espresso hover:text-accent-terracotta hover:bg-surface-ivory text-label-md font-label-md shadow-[0_2px_8px_rgba(56,37,30,0.04)] transition-all inline-flex items-center gap-2"
                to="/contact"
              >
                <span>گفت‌وگو با پشتیبانی</span>
                <Icon name="chat" className="text-[18px]" />
              </Link>
            </div>
          </section>
        </div>
      </div>
    </main>
  )
}
