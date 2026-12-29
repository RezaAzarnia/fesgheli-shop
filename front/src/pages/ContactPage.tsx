import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Icon } from '../components/common/Icon'
import { useShopTexts } from '../hooks/useShopTexts'
import { cx } from '../lib/format'

const FIELD =
  'w-full bg-surface-cream rounded-2xl py-3 px-4 pr-11 font-body-sm text-body-sm text-text-espresso placeholder-text-cocoa focus:outline-none focus:ring-2 focus:ring-accent-terracotta transition-all shadow-[inset_0_1px_3px_rgba(56,37,30,0.05)]'

const latin = (phone: string) => phone.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[ -]/g, '')

/** «/contact» — ui/_18. The form is a local demo: nothing is sent anywhere. */
export function ContactPage() {
  const texts = useShopTexts()
  const [sending, setSending] = useState(false)
  const [toast, setToast] = useState(false)
  const [form, setForm] = useState({ name: '', contact: '', subject: '', message: '' })
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    setSending(true)
    timers.current.push(
      window.setTimeout(() => {
        setSending(false)
        setToast(true)
        setForm({ name: '', contact: '', subject: '', message: '' })
        timers.current.push(window.setTimeout(() => setToast(false), 5000))
      }, 900),
    )
  }

  return (
    <main className="main-trim w-full bg-bg-canvas min-h-screen">
      <div className="flex flex-col w-full">
        <div
          className={cx(
            'fixed bottom-6 left-1/2 -translate-x-1/2 z-50 transition-all duration-300 max-w-md w-full px-margin',
            toast ? 'opacity-100 translate-y-0' : 'opacity-0 pointer-events-none translate-y-4',
          )}
          role="status"
          aria-live="polite"
        >
          <div className="bg-surface-ivory shadow-xl rounded-full p-2 pr-5 flex items-center justify-between gap-space-sm">
            <div className="flex items-center gap-space-xs text-text-espresso">
              <Icon name="check_circle" className="text-stock-sage text-[22px]" />
              <span className="font-body-sm text-body-sm">پیام شما ثبت شد (نسخه نمایشی — هنوز به سرور ارسال نمی‌شود).</span>
            </div>
            <button className="w-8 h-8 rounded-full bg-surface-cream text-text-cocoa flex items-center justify-center hover:text-text-espresso transition-colors shrink-0" type="button" aria-label="بستن" onClick={() => setToast(false)}>
              <Icon name="close" className="text-[18px]" />
            </button>
          </div>
        </div>
        <div className="w-full max-w-7xl mx-auto px-margin md:px-margin-tablet lg:px-margin-desktop pb-space-3xl">
          <div className="py-space-md flex items-center justify-between gap-2">
            <nav className="flex items-center gap-space-2xs text-caption font-caption text-text-cocoa">
              <Link className="hover:text-primary transition-colors" to="/">خانه</Link>
              <Icon name="chevron_left" className="text-[14px]" />
              <span className="text-accent-terracotta font-medium">تماس با ما</span>
            </nav>
            <div className="flex items-center gap-space-xs text-caption font-caption text-stock-sage bg-stock-sage-bg px-3.5 py-1 rounded-full">
              <span className="w-2 h-2 rounded-full bg-stock-sage animate-pulse"></span>
              <span>پیام شما را می‌خوانیم</span>
            </div>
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
                      <p className="font-body-lg text-body-lg text-text-roasted leading-relaxed">سؤالی داری یا برای انتخاب محصولات به راهنمایی نیاز داری؟ خوشحال می‌شیم پیام تو رو بخونیم.</p>
                    </div>
                    <form className="flex flex-col gap-space-md mt-space-sm" onSubmit={onSubmit}>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
                        <div className="flex flex-col gap-space-2xs">
                          <label className="font-label-md text-label-md text-text-espresso font-semibold flex items-center gap-1" htmlFor="fullName">
                            <span>نام و نام خانوادگی</span>
                            <span className="text-accent-terracotta">*</span>
                          </label>
                          <div className="relative">
                            <input className={FIELD} id="fullName" placeholder="مثال: سارا محمدی" required type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                            <Icon name="person" className="absolute right-3.5 top-1/2 -translate-y-1/2 text-text-cocoa text-[20px]" />
                          </div>
                        </div>
                        <div className="flex flex-col gap-space-2xs">
                          <label className="font-label-md text-label-md text-text-espresso font-semibold flex items-center gap-1" htmlFor="contactInfo">
                            <span>شماره موبایل یا ایمیل</span>
                            <span className="text-accent-terracotta">*</span>
                          </label>
                          <div className="relative">
                            <input
                              className={FIELD}
                              dir="auto"
                              id="contactInfo"
                              placeholder="۰۹۱۲۰۰۰۰۰۰۰ یا ایمیل شما"
                              required
                              type="text"
                              value={form.contact}
                              onChange={(e) => setForm({ ...form, contact: e.target.value })}
                            />
                            <Icon name="alternate_email" className="absolute right-3.5 top-1/2 -translate-y-1/2 text-text-cocoa text-[20px]" />
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-col gap-space-2xs">
                        <label className="font-label-md text-label-md text-text-espresso font-semibold flex items-center gap-1" htmlFor="subjectSelect">
                          <span>موضوع پیام</span>
                          <span className="text-accent-terracotta">*</span>
                        </label>
                        <div className="relative">
                          <select
                            className="w-full appearance-none bg-surface-cream rounded-2xl py-3 px-4 pr-11 pl-10 font-body-sm text-body-sm text-text-espresso focus:outline-none focus:ring-2 focus:ring-accent-terracotta transition-all shadow-[inset_0_1px_3px_rgba(56,37,30,0.05)] cursor-pointer"
                            id="subjectSelect"
                            required
                            value={form.subject}
                            onChange={(e) => setForm({ ...form, subject: e.target.value })}
                          >
                            <option disabled value="">لطفاً موضوع پیام خود را مشخص کنید...</option>
                            <option value="size-guide">مشاوره سایزبندی و جنس لباس</option>
                            <option value="order-status">پیگیری وضعیت سفارش</option>
                            <option value="shipping">سؤال درباره نحوه ارسال و تحویل</option>
                            <option value="partnership">پیشنهاد و همکاری</option>
                            <option value="other">سایر موارد</option>
                          </select>
                          <Icon name="tune" className="absolute right-3.5 top-1/2 -translate-y-1/2 text-text-cocoa text-[20px] pointer-events-none" />
                          <Icon name="expand_more" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-cocoa text-[20px] pointer-events-none" />
                        </div>
                      </div>
                      <div className="flex flex-col gap-space-2xs">
                        <label className="font-label-md text-label-md text-text-espresso font-semibold flex items-center gap-1" htmlFor="messageBody">
                          <span>متن پیام</span>
                          <span className="text-accent-terracotta">*</span>
                        </label>
                        <div className="relative">
                          <textarea
                            className="w-full bg-surface-cream rounded-2xl py-3 px-4 font-body-sm text-body-sm text-text-espresso placeholder-text-cocoa focus:outline-none focus:ring-2 focus:ring-accent-terracotta transition-all shadow-[inset_0_1px_3px_rgba(56,37,30,0.05)] resize-y min-h-[120px]"
                            id="messageBody"
                            placeholder="پیام، سؤال یا راهنمایی مورد نیازتان را برای ما بنویسید..."
                            required
                            rows={4}
                            value={form.message}
                            onChange={(e) => setForm({ ...form, message: e.target.value })}
                          />
                        </div>
                      </div>
                      <div className="flex flex-col sm:flex-row items-center justify-between gap-space-md pt-space-xs">
                        <div className="flex items-center gap-2 text-caption font-caption text-text-cocoa">
                          <Icon name="lock" className="text-stock-sage text-[18px]" />
                          <span>اطلاعات شما با نهایت احترام محفوظ باقی می‌ماند.</span>
                        </div>
                        <button
                          className={cx(
                            'w-full sm:w-auto min-w-[180px] bg-accent-terracotta-deep hover:bg-primary text-on-primary py-3.5 px-8 rounded-full font-label-md text-label-md font-semibold transition-all shadow-md hover:-translate-y-0.5 flex items-center justify-center gap-space-xs group',
                            sending && 'opacity-80 cursor-not-allowed',
                          )}
                          type="submit"
                          disabled={sending}
                        >
                          <span>{sending ? 'در حال ارسال...' : 'ارسال پیام'}</span>
                          {sending ? (
                            <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin"></span>
                          ) : (
                            <Icon name="send" className="text-[18px] group-hover:-translate-x-1 transition-transform" />
                          )}
                        </button>
                      </div>
                    </form>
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

          <section hidden={!texts?.phone && !texts?.email && !texts?.instagram} className="mb-space-xl">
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
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  )
}
