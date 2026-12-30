import { useState } from 'react'
import { api } from '../lib/api'
import { fa, irrToToman, tomanToIrr, whole } from '../lib/format'
import { PROVINCES } from '../lib/orders'
import { useSession } from '../lib/session'
import type { Shipping as Way } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { Modal } from '../ui/layers'
import { useTitle } from '../ui/guard'
import { Btn, Empty, Failed, Head, Ib, Inp, Loading, Money, Note, Sel, Tag, Tog } from '../ui/parts'

const MOST = 99_999_999_990n
/** null: not a price. An empty price is a mistake and never "free"; free is a 0 that somebody has typed. */
const priceOf = (t: string) => { const v = t.trim() ? tomanToIrr(t) : null; return v !== null && BigInt(v) <= MOST ? v : null }
export default function Shipping() {
  useTitle('روش‌های ارسال')
  const list = useApi<Way[]>('/admin/shipping-methods'), w = useSession().can('settings.write'), [form, setForm] = useState<Way | 'new' | null>(null), l = list.data
  if (!l) return list.error ? <Failed error={list.error} retry={() => void list.reload()} /> : <Loading />
  const add = w && <Btn k="p" i="plus" onClick={() => setForm('new')}>روش تازه</Btn>
  return <><Head title="روش‌های ارسال" text="هزینه را شما تعیین می‌کنید و مشتری هنگام خرید همان را می‌بیند. تغییر آن روی سفارش‌های ثبت‌شده اثری ندارد.">{l.length > 0 && add}</Head>
    {!l.some((x) => x.isActive) && <div className="gap"><Note i="warn" k="w">هیچ روش ارسالی روشن نیست؛ تا وقتی یکی نسازید یا روشن نکنید، مشتری نمی‌تواند سفارش ثبت کند.</Note></div>}
    {l.length ? <ul className="card mini br">{[...l].sort((a, b) => a.sortOrder - b.sortOrder).map((x) => <li key={x.id} className="row"><div className="grow"><b>{x.name}</b>{x.note && <small className="mu"> {x.note}</small>}<small className="mu blk">{x.city ? `فقط ${x.city} در استان ${x.province}` : x.province ? `فقط استان ${x.province}` : 'همه‌ی ایران'}{x.freeOverIrr && `، رایگان از ${irrToToman(x.freeOverIrr)} تومان`}</small></div>{!x.isActive && <Tag k="mute">خاموش</Tag>}{x.priceIrr === '0' ? <span className="up">رایگان</span> : <Money irr={x.priceIrr} />}{w && <Ib name={`ویرایش ${x.name}`} i="edit" onClick={() => setForm(x)} />}</li>)}</ul>
      : <div className="card"><Empty i="truck" title="هنوز روش ارسالی نساخته‌اید" act={add}>مثلاً پست، با هزینه‌ای که خودتان تعیین می‌کنید.</Empty></div>}
    {form && <Form m={form === 'new' ? null : form} last={Math.max(0, ...l.map((x) => x.sortOrder))} close={() => { setForm(null); void list.reload() }} />}</>
}
function Form({ m, last, close }: { m: Way | null; last: number; close: () => void }) {
  const [v, setV] = useState({ name: m?.name ?? '', note: m?.note ?? '', price: m ? irrToToman(m.priceIrr) : '', free: m?.freeOverIrr ? irrToToman(m.freeOverIrr) : '', province: m?.province ?? '', city: m?.city ?? '', order: m ? fa(m.sortOrder) : fa(Math.min(1000, last + 1)), on: m?.isActive ?? true }), work = useWork(), f = work.faults
  const set = (k: 'name' | 'note' | 'price' | 'free' | 'city' | 'order') => (x: string) => setV({ ...v, [k]: x }), price = priceOf(v.price), free = v.free.trim() ? priceOf(v.free) : null, badFree = !!v.free.trim() && (!free || free === '0'), order = whole(v.order), badOrder = order === null || order > 1000
  const save = () => work.run(() => api(`/admin/shipping-methods${m ? `/${m.id}` : ''}`, { method: m ? 'PUT' : 'POST', body: { name: v.name.trim(), note: v.note.trim() || null, priceIrr: price, freeOverIrr: free, province: v.province || null, city: (v.province && v.city.trim()) || null, sortOrder: order, isActive: v.on, ...(m ? { version: m.version } : {}) } }), 'روش ارسال ذخیره شد').then((ok) => { if (ok) close() })
  return <Modal title={m ? 'ویرایش روش ارسال' : 'روش ارسال تازه'} busy={work.busy} off={v.name.trim().length < 2 || price === null || badFree || badOrder} error={work.text} close={close} save={save}>
    <Inp label="نام" maxLength={60} placeholder="مثلاً پست پیشتاز" value={v.name} set={set('name')} error={f['name']} /><Inp label="توضیح برای مشتری (اختیاری)" maxLength={150} placeholder="مثلاً زمان معمول رسیدن" value={v.note} set={set('note')} error={f['note']} />
    <div className="g2"><Inp label="هزینه (تومان)" inputMode="numeric" value={v.price} set={set('price')} hint="برای ارسال رایگان صفر بنویسید." error={f['priceIrr'] ?? (v.price.trim() && price === null ? 'یک عدد کامل به تومان بنویسید.' : undefined)} /><Inp label="رایگان از خرید (تومان)" inputMode="numeric" value={v.free} set={set('free')} hint="خالی یعنی هیچ‌وقت رایگان نیست." error={f['freeOverIrr'] ?? (badFree ? 'یک عدد کامل بزرگ‌تر از صفر بنویسید یا خالی بگذارید.' : undefined)} /></div>
    <div className="g2"><Sel label="استان" value={v.province} set={(province) => setV({ ...v, province, city: '' })} empty="همه‌ی ایران" options={PROVINCES.map((p) => [p, p] as const)} error={f['province']} /><Inp label="شهر" disabled={!v.province} maxLength={60} value={v.city} set={set('city')} hint={v.province ? 'خالی یعنی همه‌ی استان.' : 'اول استان را انتخاب کنید.'} error={f['city']} /></div>
    <Inp label="ترتیب در فهرست" inputMode="numeric" value={v.order} set={set('order')} error={badOrder ? 'عددی از صفر تا هزار بنویسید.' : f['sortOrder']} /><Tog on={v.on} set={(on) => setV({ ...v, on })}>مشتری این روش را می‌بیند</Tog></Modal>
}
