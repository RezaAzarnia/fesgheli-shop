import { useState } from 'react'
import { Link } from 'react-router'
import { Icon } from '../components/common/Icon'
import { useShopTexts } from '../hooks/useShopTexts'
import { useSeo } from '../lib/seo'

/** «/faq» — Shipping terms, return policy, and frequently asked questions entered by the owner in the panel. */
export function FaqPage() {
  const texts = useShopTexts()
  const [open, setOpen] = useState<number | null>(0)
  const faqs = texts?.faqs ?? []
  const shippingTerms = texts?.shippingTerms
  const returnTerms = texts?.returnTerms
  const hasAny = faqs.length > 0 || !!shippingTerms || !!returnTerms

  useSeo({
    title: 'پرسش‌های متداول و قوانین خرید | فسقلی',
    description: 'شرایط ارسال، مرجوعی، تعویض و پاسخ به پرسش‌های متداول فروشگاه پوشاک کودک فسقلی.',
    path: '/faq',
    jsonLd: faqs.length
      ? {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: faqs.map((q) => ({
            '@type': 'Question',
            name: q.question,
            acceptedAnswer: { '@type': 'Answer', text: q.answer },
          })),
        }
      : null,
  })

  return (
    <main className="main-trim w-full bg-bg-canvas min-h-screen">
      <div className="max-w-4xl mx-auto px-margin md:px-margin-tablet py-space-xl flex flex-col gap-space-lg">
        <nav className="flex items-center gap-space-2xs text-caption font-caption text-text-cocoa">
          <Link className="hover:text-primary transition-colors" to="/">خانه</Link>
          <Icon name="chevron_left" className="text-[14px]" />
          <span className="text-accent-terracotta font-medium">پرسش‌های متداول و قوانین</span>
        </nav>

        <header className="flex flex-col gap-space-xs">
          <h1 className="font-headline-lg text-headline-lg text-text-espresso font-bold">پرسش‌های متداول و قوانین خرید</h1>
          <p className="font-body-md text-body-md text-text-cocoa">اطلاعات رسمی ارسال، مرجوعی و پاسخ پرسش‌های پرتکرار فروشگاه فسقلی.</p>
        </header>

        {!hasAny && texts && (
          <div className="bg-surface-ivory border border-border-warm rounded-2xl p-space-lg text-center flex flex-col items-center gap-space-sm">
            <Icon name="help_center" className="text-[32px] text-accent-terracotta" />
            <p className="font-body-md text-body-md text-text-roasted">اطلاعات شرایط ارسال، مرجوعی و پرسش‌های متداول هنوز در پنل مدیریت ثبت نشده است.</p>
            <Link className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-primary text-on-primary text-[14px] font-semibold" to="/contact">
              <span>تماس با پشتیبانی</span>
            </Link>
          </div>
        )}

        {shippingTerms && (
          <section id="shipping" className="bg-surface-ivory border border-border-warm rounded-2xl p-space-lg flex flex-col gap-space-xs">
            <h2 className="font-headline-md text-headline-md text-text-espresso font-bold flex items-center gap-2">
              <Icon name="local_shipping" className="text-[22px] text-accent-terracotta" />
              <span>شرایط ارسال</span>
            </h2>
            <p className="font-body-md text-body-md text-text-roasted leading-relaxed whitespace-pre-line">{shippingTerms}</p>
          </section>
        )}

        {returnTerms && (
          <section id="returns" className="bg-surface-ivory border border-border-warm rounded-2xl p-space-lg flex flex-col gap-space-xs">
            <h2 className="font-headline-md text-headline-md text-text-espresso font-bold flex items-center gap-2">
              <Icon name="verified_user" className="text-[22px] text-accent-terracotta" />
              <span>شرایط مرجوعی و تعویض</span>
            </h2>
            <p className="font-body-md text-body-md text-text-roasted leading-relaxed whitespace-pre-line">{returnTerms}</p>
          </section>
        )}

        {faqs.length > 0 && (
          <section className="flex flex-col gap-space-xs">
            <h2 className="font-headline-md text-headline-md text-text-espresso font-bold mb-1">پرسش‌های پرتکرار</h2>
            {faqs.map((q, idx) => {
              const isOpen = open === idx
              return (
                <div key={idx} className="bg-surface-ivory border border-border-warm rounded-2xl overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpen(isOpen ? null : idx)}
                    className="w-full px-space-md py-space-sm text-right flex items-center justify-between gap-3 font-title-card text-title-card text-text-espresso font-semibold hover:bg-surface-cream/60 transition-colors"
                  >
                    <span>{q.question}</span>
                    <Icon name="expand_more" className={`text-[20px] text-accent-terracotta shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {isOpen && (
                    <div className="px-space-md pb-space-md pt-1 font-body-md text-body-md text-text-roasted leading-relaxed whitespace-pre-line border-t border-border-warm/50">
                      {q.answer}
                    </div>
                  )}
                </div>
              )
            })}
          </section>
        )}
      </div>
    </main>
  )
}
