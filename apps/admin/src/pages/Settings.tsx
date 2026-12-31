import { useState } from 'react'
import { api } from '../lib/api'
import { fa, latin } from '../lib/format'
import type { ShopBanner, ShopFaq, ShopPoint, ShopTexts } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { useTitle, useUnsaved } from '../ui/guard'
import { Area, Btn, Failed, Head, Ib, Inp, Loading, Note, Sel } from '../ui/parts'
import { Trouble } from './shared'

const ICONS = [['leaf', 'برگ'], ['sewing', 'دوخت'], ['colour', 'رنگ'], ['exchange', 'تعویض'], ['delivery', 'ارسال'], ['shield', 'ضمانت'], ['support', 'پشتیبانی'], ['gift', 'هدیه']] as const
const LINES = ['announcement', 'heroBadge', 'heroText', 'productNote', 'footerAbout', 'phone', 'phoneHours', 'email', 'instagram', 'telegram', 'shippingTerms', 'returnTerms', 'seoTitle', 'seoDescription'] as const
type Form = Record<(typeof LINES)[number], string> & { benefits: ShopPoint[]; services: ShopPoint[]; faqs: ShopFaq[]; banners: ShopBanner[] }
const formOf = (t: ShopTexts): Form => ({ ...(Object.fromEntries(LINES.map((k) => [k, t[k] ?? ''])) as Record<(typeof LINES)[number], string>), benefits: t.benefits, services: t.services, faqs: t.faqs ?? [], banners: t.banners ?? [] })

export default function Settings() {
  useTitle('تنظیمات فروشگاه')
  const page = useApi<ShopTexts>('/admin/shop-texts'), work = useWork(), [draft, setDraft] = useState<{ v: Form; version: number } | null>(null), t = page.data, dirty = !!t && !!draft && JSON.stringify(draft.v) !== JSON.stringify(formOf(t))
  useUnsaved(dirty)
  if (!t) return page.error ? <Failed error={page.error} retry={() => void page.reload()} /> : <Loading />
  // The draft belongs to the version it was begun on, also when the page is read again meanwhile: somebody else's change is then a conflict, not lost.
  const v = draft?.v ?? formOf(t), edit = (x: Partial<Form>) => setDraft({ v: { ...v, ...x }, version: draft?.version ?? t.version }), f = (k: (typeof LINES)[number]) => ({ value: v[k], set: (x: string) => edit({ [k]: x }), error: work.faults[k] })
  const save = () => work.run(async () => { page.set(await api<ShopTexts>('/admin/shop-texts', { method: 'PUT', body: { ...Object.fromEntries(LINES.map((k) => [k, v[k].trim() || null])), benefits: v.benefits, services: v.services, faqs: v.faqs.map((q) => ({ question: q.question.trim(), answer: q.answer.trim() })), banners: v.banners.map((b) => ({ title: b.title.trim(), subtitle: b.subtitle?.trim() || null, imageUrl: b.imageUrl.trim(), linkTo: b.linkTo.trim() })), version: draft!.version } })); setDraft(null) }, 'ذخیره شد و در فروشگاه دیده می‌شود')
  const half = [...v.benefits, ...v.services].some((p) => !p.title.trim() || !p.text.trim()) || v.faqs.some((q) => q.question.trim().length < 3 || q.answer.trim().length < 3) || v.banners.some((b) => b.title.trim().length < 2 || !b.imageUrl.trim() || !b.linkTo.trim().startsWith('/')), clash = work.error?.code === 'VERSION_CONFLICT'
  return <><Head title="تنظیمات فروشگاه" text="هر خانه‌ای که خالی بماند، در فروشگاه نشان داده نمی‌شود. فقط چیزی را بنویسید که واقعاً انجام می‌دهید." />
    <form className="setform" noValidate onSubmit={(e) => { e.preventDefault(); if (dirty && !half) void save() }}>
      <section className="card"><h2>تماس و شبکه‌های اجتماعی</h2><div className="g2"><Inp label="تلفن" dir="ltr" inputMode="tel" maxLength={20} {...f('phone')} set={(x) => edit({ phone: latin(x) })} /><Inp label="ساعت پاسخ‌گویی" maxLength={80} {...f('phoneHours')} placeholder="مثلاً هر روز ۱۰ تا ۲۰" /></div><div className="g3"><Inp label="ایمیل فروشگاه" dir="ltr" type="email" maxLength={100} {...f('email')} /><Inp label="نام اینستاگرام" dir="ltr" maxLength={30} {...f('instagram')} set={(x) => edit({ instagram: x.trim().replace(/^@/, '') })} hint="بدون @" /><Inp label="نام کاربری تلگرام" dir="ltr" maxLength={32} {...f('telegram')} set={(x) => edit({ telegram: x.trim().replace(/^@/, '') })} hint="بدون @" /></div></section>
      <section className="card"><h2>متن‌های فروشگاه</h2><Inp label="نوار بالای همه‌ی صفحه‌ها" maxLength={120} {...f('announcement')} /><Inp label="برچسب کوچک بالای صفحه‌ی اصلی" maxLength={60} {...f('heroBadge')} /><Area label="جمله‌ی زیر عنوان صفحه‌ی اصلی" rows={2} maxLength={240} {...f('heroText')} /><Inp label="جمله‌ی زیر دکمه‌ی خرید" maxLength={120} {...f('productNote')} /><Area label="درباره‌ی فروشگاه، پایین صفحه‌ها" rows={2} maxLength={300} {...f('footerAbout')} /></section>
      <section className="card"><h2>سئو (عنوان و توضیح صفحه‌ی اصلی)</h2><Inp label="Meta Title" maxLength={80} {...f('seoTitle')} placeholder="فسقلی | بوتیک پوشاک نوزاد و کودک" /><Area label="Meta Description" rows={2} maxLength={200} {...f('seoDescription')} placeholder="توضیح کوتاه و واقعی فروشگاه برای موتورهای جست‌وجو" /></section>
      <section className="card"><h2>شرایط ارسال و مرجوعی</h2><Area label="شرایط و زمان‌بندی ارسال" rows={4} maxLength={2000} {...f('shippingTerms')} /><Area label="شرایط مرجوعی و تعویض کالا" rows={4} maxLength={2000} {...f('returnTerms')} /></section>
      <Banners l={v.banners} set={(banners) => edit({ banners })} />
      <Points title="چرا این فروشگاه؟ (صفحه‌ی اصلی)" l={v.benefits} set={(benefits) => edit({ benefits })} /><Points title="خدمات (پایین همه‌ی صفحه‌ها)" l={v.services} set={(services) => edit({ services })} />
      <Faqs l={v.faqs} set={(faqs) => edit({ faqs })} />
      <Note>روش‌های ارسال صفحه‌ی خودش را دارد. درگاه بانکی و پیامک واقعی هنوز وصل نیست.</Note><Trouble work={work} />
      <div className="tool glass xfoot"><span className="grow mu">{half ? 'موارد ناقص را کامل کنید (عنوان، لینک با /، یا پرسش و پاسخ دست‌کم ۳ نویسه).' : dirty ? 'تغییرها هنوز ذخیره نشده است.' : 'همه‌چیز ذخیره است.'}</span>{dirty && <Btn k="t" disabled={work.busy} onClick={() => { setDraft(null); work.clear(); if (clash) void page.reload() }}>{clash ? 'دیدن نسخه‌ی تازه' : 'برگرداندن'}</Btn>}<Btn type="submit" k="p" busy={work.busy} disabled={!dirty || half}>ذخیره</Btn></div></form></>
}
function Banners({ l, set }: { l: ShopBanner[]; set: (l: ShopBanner[]) => void }) {
  const at = (i: number, x: Partial<ShopBanner>) => set(l.map((b, k) => k === i ? { ...b, ...x } : b))
  return <section className="card"><div className="fpart"><h2>بنرهای صفحه‌ی اصلی</h2><Btn k="s soft" i="plus" disabled={l.length >= 4} onClick={() => set([...l, { title: '', subtitle: null, imageUrl: '', linkTo: '/shop' }])}>بنر تازه</Btn></div>{l.length ? <div className="stack16">{l.map((b, i) => <div key={i} className="stack16" style={{ borderTop: i ? '1px solid rgba(0,0,0,.06)' : undefined, paddingTop: i ? 12 : 0 }}><div className="row"><span className="grow"><Inp label={`عنوان بنر ${fa(i + 1)}`} maxLength={80} value={b.title} set={(x) => at(i, { title: x })} /></span><Ib name={`برداشتن بنر ${fa(i + 1)}`} i="x" onClick={() => set(l.filter((_, k) => k !== i))} /></div><div className="g2"><Inp label="توضیح کوتاه (اختیاری)" maxLength={160} value={b.subtitle ?? ''} set={(x) => at(i, { subtitle: x || null })} /><Inp label="لینک داخلی" dir="ltr" maxLength={160} placeholder="/shop" value={b.linkTo} set={(x) => at(i, { linkTo: x })} /></div><Inp label="آدرس تصویر (/assets/... یا https://...)" dir="ltr" maxLength={300} value={b.imageUrl} set={(x) => at(i, { imageUrl: x })} /></div>)}</div> : <p className="mu">بنری ثبت نشده است و بخش بنرهای سفارشی پنهان می‌ماند.</p>}</section>
}
function Faqs({ l, set }: { l: ShopFaq[]; set: (l: ShopFaq[]) => void }) {
  const at = (i: number, x: Partial<ShopFaq>) => set(l.map((q, k) => k === i ? { ...q, ...x } : q))
  return <section className="card"><div className="fpart"><h2>پرسش‌های متداول (/faq)</h2><Btn k="s soft" i="plus" disabled={l.length >= 15} onClick={() => set([...l, { question: '', answer: '' }])}>پرسش تازه</Btn></div>{l.length ? <div className="stack16">{l.map((q, i) => <div key={i} className="stack16" style={{ borderTop: i ? '1px solid rgba(0,0,0,.06)' : undefined, paddingTop: i ? 12 : 0 }}><div className="row"><span className="grow"><Inp label={`پرسش ${fa(i + 1)}`} maxLength={180} value={q.question} set={(x) => at(i, { question: x })} /></span><Ib name={`برداشتن پرسش ${fa(i + 1)}`} i="x" onClick={() => set(l.filter((_, k) => k !== i))} /></div><Area label="پاسخ" rows={2} maxLength={1000} value={q.answer} set={(x) => at(i, { answer: x })} /></div>)}</div> : <p className="mu">پرسشی ثبت نشده است.</p>}</section>
}
function Points({ title, l, set }: { title: string; l: ShopPoint[]; set: (l: ShopPoint[]) => void }) {
  const at = (i: number, x: Partial<ShopPoint>) => set(l.map((p, k) => k === i ? { ...p, ...x } : p))
  return <section className="card"><div className="fpart"><h2>{title}</h2><Btn k="s soft" i="plus" disabled={l.length >= 4} onClick={() => set([...l, { icon: 'leaf', title: '', text: '' }])}>مورد تازه</Btn></div>{l.length ? <div className="points">{l.map((p, i) => <div key={i}><Sel label="نشانه" value={p.icon} set={(icon) => at(i, { icon })} options={ICONS} /><Inp label="عنوان" maxLength={60} value={p.title} set={(x) => at(i, { title: x })} /><Inp label="توضیح" maxLength={160} value={p.text} set={(x) => at(i, { text: x })} /><Ib name={`برداشتن مورد ${fa(i + 1)}`} i="x" onClick={() => set(l.filter((_, k) => k !== i))} /></div>)}</div> : <p className="mu">موردی نوشته نشده است و این بخش در فروشگاه دیده نمی‌شود.</p>}</section>
}
