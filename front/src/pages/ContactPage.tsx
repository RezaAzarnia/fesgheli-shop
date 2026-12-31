import { Link } from 'react-router'
import { Icon } from '../components/common/Icon'
import { useShopTexts } from '../hooks/useShopTexts'
import { useSeo } from '../lib/seo'

const latin = (phone: string) => phone.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[ -]/g, '')

/** «/contact» — ui/_18. Its form comes back when a message really arrives somewhere: until then only the ways that work are shown. */
export function ContactPage() {
  const texts = useShopTexts()
  useSeo({ title: 'تماس با ما | فسقلی', description: 'راه‌های ارتباط با پشتیبانی فروشگاه پوشاک کودک فسقلی.', path: '/contact' })
  const reach = texts?.phone || texts?.email || texts?.instagram || texts?.telegram

  return (
    <main className="main-trim w-full bg-bg-canvas min-h-screen">
      <div className="flex flex-col w-full">
        <div className="w-full max-w-7xl mx-auto px-margin md:px-margin-tablet lg:px-margin-desktop pb-space-3xl">
          <div className="py-space-md flex items-center justify-between gap-2">
            <nav className="flex items-center gap-space-2xs text-caption font-caption text-text-cocoa">
              <Link className="hover:text-primary transition-colors" to="/">خانه</Link>
              <Icon name="chevron_left" className="text-[14px]" />
              <span className="text-accent-terracotta font-medium">تماس با ما</span>
            </nav>
          </div>

          <section className="mt-space-xs mb-space-2xl">
            <div className="bg-surface-ivory rounded-3xl p-space-lg md:p-space-xl lg:p-space-2xl shadow-sm border border-border-warm/50 relative overflow-hidden">
              <div className="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-secondary-container/20 blur-3xl pointer-events-none"></div>
              <div className="absolute bottom-0 right-1/4 w-64 h-64 rounded-full bg-surface-sand/40 blur-2xl pointer-events-none"></div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-xl lg:gap-space-2xl items-stretch relative z-10">
                <div className="lg:col-span-7 flex flex-col justify-between">
                  <div className="flex flex-col gap-space-md">
                    <div className="inline-flex items-center gap-space-xs bg-badge-discount-bg text-badge-discount px-3.5 py-1.5 rounded-full w-max">
                      <Icon name="favorite" className="text-[16px]" />
                      <span className="font-label-sm text-label-sm font-semibold">همراهی با خانواده فسقلی</span>
                    </div>
                    <div className="flex flex-col gap-space-2xs">
                      <h1 className="font-display-hero text-headline-lg lg:text-display-hero text-text-espresso">با فسقلی در ارتباط باش</h1>
                      <p className="font-body-lg text-body-lg text-text-roasted leading-relaxed">سؤالی داری یا برای انتخاب محصولات به راهنمایی نیاز داری؟{texts && (reach ? ' راه‌های ارتباط با ما پایین همین صفحه است.' : ' راه‌های ارتباط با ما به‌زودی در همین صفحه قرار می‌گیرد.')}</p>
                    </div>
                  </div>
                </div>
                <div className="lg:col-span-5 flex">
                  <div className="relative rounded-2xl overflow-hidden bg-surface-sand shadow-md w-full h-full min-h-[420px] group">
                    <img alt="پوشاک کودک فسقلی" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out" src="/assets/images/pages/contact-basket.jpg" />
                    <div className="absolute bottom-4 right-4 left-4 bg-surface-ivory/95 backdrop-blur-md rounded-xl p-3 shadow-sm flex items-center justify-between">
                      <div className="flex items-center gap-space-xs">
                        <Icon name="spa" className="text-accent-terracotta text-[20px]" />
                        <div className="flex flex-col">
                          <span className="font-label-sm text-label-sm text-text-espresso font-semibold">پوشاک نوزاد و کودک</span>
                          <span className="font-caption text-caption text-text-cocoa">فروشگاه فسقلی</span>
                        </div>
                      </div>
                      <Icon name="verified_user" className="text-text-roasted text-[18px]" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section hidden={!reach} className="mb-space-xl">
            <div className="bg-surface-ivory rounded-2xl p-space-md md:p-space-lg shadow-sm">
              <div className="grid grid-cols-1 md:auto-cols-fr md:grid-flow-col gap-space-md lg:gap-space-lg">
                {texts?.phone && (
                  <a className="flex items-center gap-space-md p-space-md rounded-xl hover:bg-surface-cream transition-colors group" href={`tel:${latin(texts.phone)}`}>
                    <div className="w-12 h-12 rounded-full bg-surface-cream group-hover:bg-primary group-hover:text-on-primary text-primary flex items-center justify-center transition-all flex-shrink-0 shadow-sm">
                      <Icon name="phone_enabled" className="text-[22px]" />
                    </div>
                    <div className="flex flex-col">
                      <span className="font-caption text-caption text-text-cocoa">تماس تلفنی با پشتیبانی</span>
                      <span className="font-title-card text-title-card text-text-espresso font-bold tracking-tight" dir="ltr">{texts.phone}</span>
                      {texts.phoneHours && <span className="font-caption text-caption text-text-roasted mt-0.5">{texts.phoneHours}</span>}
                    </div>
                  </a>
                )}
                {texts?.email && (
                  <a className="flex items-center gap-space-md p-space-md rounded-xl hover:bg-surface-cream transition-colors group" href={`mailto:${texts.email}`}>
                    <div className="w-12 h-12 rounded-full bg-surface-cream group-hover:bg-primary group-hover:text-on-primary text-primary flex items-center justify-center transition-all flex-shrink-0 shadow-sm">
                      <Icon name="mail" className="text-[22px]" />
                    </div>
                    <div className="flex flex-col">
                      <span className="font-caption text-caption text-text-cocoa">ایمیل پشتیبانی و راهنمایی</span>
                      <span className="font-title-card text-title-card text-text-espresso font-bold" dir="ltr">{texts.email}</span>
                    </div>
                  </a>
                )}
                {texts?.instagram && (
                  <a className="flex items-center gap-space-md p-space-md rounded-xl hover:bg-surface-cream transition-colors group" href={`https://instagram.com/${texts.instagram}`} rel="noopener noreferrer" target="_blank">
                    <div className="w-12 h-12 rounded-full bg-surface-cream group-hover:bg-primary group-hover:text-on-primary text-primary flex items-center justify-center transition-all flex-shrink-0 shadow-sm">
                      <Icon name="photo_camera" className="text-[22px]" />
                    </div>
                    <div className="flex flex-col">
                      <span className="font-caption text-caption text-text-cocoa">اینستاگرام فسقلی</span>
                      <span className="font-title-card text-title-card text-text-espresso font-bold" dir="ltr">@{texts.instagram}</span>
                      <span className="font-caption text-caption text-text-roasted mt-0.5">مشاهده عکس‌های روز و استوری‌ها</span>
                    </div>
                  </a>
                )}
                {texts?.telegram && (
                  <a className="flex items-center gap-space-md p-space-md rounded-xl hover:bg-surface-cream transition-colors group" href={`https://t.me/${texts.telegram}`} rel="noopener noreferrer" target="_blank">
                    <div className="w-12 h-12 rounded-full bg-surface-cream group-hover:bg-primary group-hover:text-on-primary text-primary flex items-center justify-center transition-all flex-shrink-0 shadow-sm">
                      <Icon name="chat" className="text-[22px]" />
                    </div>
                    <div className="flex flex-col">
                      <span className="font-caption text-caption text-text-cocoa">تلگرام فسقلی</span>
                      <span className="font-title-card text-title-card text-text-espresso font-bold" dir="ltr">@{texts.telegram}</span>
                    </div>
                  </a>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  )
}
