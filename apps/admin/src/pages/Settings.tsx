import { useState } from 'react'
import { api } from '../lib/api'
import { fa, latin } from '../lib/format'
import type { ShopPoint, ShopTexts } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { useTitle, useUnsaved } from '../ui/guard'
import { Area, Btn, Failed, Head, Ib, Inp, Loading, Note, Sel } from '../ui/parts'
import { Trouble } from './shared'

const ICONS = [['leaf', 'برگ'], ['sewing', 'دوخت'], ['colour', 'رنگ'], ['exchange', 'تعویض'], ['delivery', 'ارسال'], ['shield', 'ضمانت'], ['support', 'پشتیبانی'], ['gift', 'هدیه']] as const
const LINES = ['announcement', 'heroBadge', 'heroText', 'productNote', 'footerAbout', 'phone', 'phoneHours', 'email', 'instagram'] as const
type Form = Record<(typeof LINES)[number], string> & { benefits: ShopPoint[]; services: ShopPoint[] }
const formOf = (t: ShopTexts): Form => ({ ...(Object.fromEntries(LINES.map((k) => [k, t[k] ?? ''])) as Record<(typeof LINES)[number], string>), benefits: t.benefits, services: t.services })

export default function Settings() {
  useTitle('تنظیمات فروشگاه')
  const page = useApi<ShopTexts>('/admin/shop-texts'), work = useWork(), [draft, setDraft] = useState<{ v: Form; version: number } | null>(null), t = page.data, dirty = !!t && !!draft && JSON.stringify(draft.v) !== JSON.stringify(formOf(t))
  useUnsaved(dirty)
  if (!t) return page.error ? <Failed error={page.error} retry={() => void page.reload()} /> : <Loading />
  // The draft belongs to the version it was begun on, also when the page is read again meanwhile: somebody else's change is then a conflict, not lost.
  const v = draft?.v ?? formOf(t), edit = (x: Partial<Form>) => setDraft({ v: { ...v, ...x }, version: draft?.version ?? t.version }), f = (k: (typeof LINES)[number]) => ({ value: v[k], set: (x: string) => edit({ [k]: x }), error: work.faults[k] })
  const save = () => work.run(async () => { page.set(await api<ShopTexts>('/admin/shop-texts', { method: 'PUT', body: { ...Object.fromEntries(LINES.map((k) => [k, v[k].trim() || null])), benefits: v.benefits, services: v.services, version: draft!.version } })); setDraft(null) }, 'ذخیره شد و در فروشگاه دیده می‌شود')
  const half = [...v.benefits, ...v.services].some((p) => !p.title.trim() || !p.text.trim()), clash = work.error?.code === 'VERSION_CONFLICT'
  return <><Head title="تنظیمات فروشگاه" text="هر خانه‌ای که خالی بماند، در فروشگاه نشان داده نمی‌شود. فقط چیزی را بنویسید که واقعاً انجام می‌دهید." />
    <form className="setform" noValidate onSubmit={(e) => { e.preventDefault(); if (dirty && !half) void save() }}>
      <section className="card"><h2>تماس</h2><div className="g2"><Inp label="تلفن" dir="ltr" inputMode="tel" maxLength={20} {...f('phone')} set={(x) => edit({ phone: latin(x) })} /><Inp label="ساعت پاسخ‌گویی" maxLength={80} {...f('phoneHours')} placeholder="مثلاً هر روز ۱۰ تا ۲۰" /></div><div className="g2"><Inp label="ایمیل فروشگاه" dir="ltr" type="email" maxLength={100} {...f('email')} /><Inp label="نام اینستاگرام" dir="ltr" maxLength={30} {...f('instagram')} set={(x) => edit({ instagram: x.trim().replace(/^@/, '') })} hint="بدون @" /></div></section>
      <section className="card"><h2>متن‌های فروشگاه</h2><Inp label="نوار بالای همه‌ی صفحه‌ها" maxLength={120} {...f('announcement')} /><Inp label="برچسب کوچک بالای صفحه‌ی اصلی" maxLength={60} {...f('heroBadge')} /><Area label="جمله‌ی زیر عنوان صفحه‌ی اصلی" rows={2} maxLength={240} {...f('heroText')} /><Inp label="جمله‌ی زیر دکمه‌ی خرید" maxLength={120} {...f('productNote')} /><Area label="درباره‌ی فروشگاه، پایین صفحه‌ها" rows={2} maxLength={300} {...f('footerAbout')} /></section>
      <Points title="چرا این فروشگاه؟ (صفحه‌ی اصلی)" l={v.benefits} set={(benefits) => edit({ benefits })} /><Points title="خدمات (پایین همه‌ی صفحه‌ها)" l={v.services} set={(services) => edit({ services })} />
      <Note>روش ارسال، درگاه پرداخت و پیامک در فاز بعد به این صفحه اضافه می‌شود و هنوز فعال نیست.</Note><Trouble work={work} />
      <div className="tool glass xfoot"><span className="grow mu">{half ? 'هر مورد باید عنوان و توضیح داشته باشد.' : dirty ? 'تغییرها هنوز ذخیره نشده است.' : 'همه‌چیز ذخیره است.'}</span>{dirty && <Btn k="t" disabled={work.busy} onClick={() => { setDraft(null); work.clear(); if (clash) void page.reload() }}>{clash ? 'دیدن نسخه‌ی تازه' : 'برگرداندن'}</Btn>}<Btn type="submit" k="p" busy={work.busy} disabled={!dirty || half}>ذخیره</Btn></div></form></>
}
function Points({ title, l, set }: { title: string; l: ShopPoint[]; set: (l: ShopPoint[]) => void }) {
  const at = (i: number, x: Partial<ShopPoint>) => set(l.map((p, k) => k === i ? { ...p, ...x } : p))
  return <section className="card"><div className="fpart"><h2>{title}</h2><Btn k="s soft" i="plus" disabled={l.length >= 4} onClick={() => set([...l, { icon: 'leaf', title: '', text: '' }])}>مورد تازه</Btn></div>{l.length ? <div className="points">{l.map((p, i) => <div key={i}><Sel label="نشانه" value={p.icon} set={(icon) => at(i, { icon })} options={ICONS} /><Inp label="عنوان" maxLength={60} value={p.title} set={(x) => at(i, { title: x })} /><Inp label="توضیح" maxLength={160} value={p.text} set={(x) => at(i, { text: x })} /><Ib name={`برداشتن مورد ${fa(i + 1)}`} i="x" onClick={() => set(l.filter((_, k) => k !== i))} /></div>)}</div> : <p className="mu">موردی نوشته نشده است و این بخش در فروشگاه دیده نمی‌شود.</p>}</section>
}
