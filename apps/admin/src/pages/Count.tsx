import { useState } from 'react'
import { api } from '../lib/api'
import { fa, whole } from '../lib/format'
import type { Category, Color, Stock } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { Modal } from '../ui/layers'
import { useTitle } from '../ui/guard'
import { Btn, Empty, Failed, Head, Icon, Loading, Note, Swatch } from '../ui/parts'
import { useToast } from '../ui/toast'
import { Trouble, treeOf } from './shared'
import { useIntent } from './stock-parts'

type Result = 'COUNTED' | 'MOVED' | 'RESERVED' | 'UNKNOWN'
/** A count takes an hour; a closed tab must not cost it. Only ids and numbers are kept, in this browser. */
const box = (id: string) => `fesgheli.count.${id}`
function kept(id: string): Record<string, number> { try { const v: unknown = JSON.parse(localStorage.getItem(box(id)) ?? '{}'); return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, n]) => Number.isInteger(n) && (n as number) >= 0)) as Record<string, number> : {} } catch { return {} } }
function keep(id: string, v: Record<string, number>) { try { if (Object.keys(v).length) localStorage.setItem(box(id), JSON.stringify(v)); else localStorage.removeItem(box(id)) } catch { /* a full or closed store: the count itself goes on */ } }

const Steps = ({ at }: { at: number }) => <ol className="steps">{['انتخاب بخش', 'شمارش', 'اختلاف‌ها'].map((t, i) => <li key={t} className={i === at ? 'on' : i < at ? 'past' : ''} aria-current={i === at ? 'step' : undefined}><i>{i < at ? <Icon n="check" s={14} /> : fa(i + 1)}</i>{t}</li>)}</ol>
export default function Count() {
  useTitle('انبارگردانی')
  const cats = useApi<Category[]>('/admin/categories'), [cat, setCat] = useState<Category | null>(null)
  if (cat) return <Work cat={cat} back={() => setCat(null)} />
  return <><Head title="انبارگردانی" text="یک دسته را انتخاب کنید و بشمارید. لازم نیست همه‌ی انبار را یک‌جا بشمارید." /><Steps at={0} />
    {cats.error ? <Failed error={cats.error} retry={() => void cats.reload()} /> : !cats.data ? <Loading /> : <div className="scopes">{treeOf(cats.data).filter((c) => !c.parentId).map((c) => { const n = Object.keys(kept(c.id)).length; return <button type="button" className="card" key={c.id} onClick={() => setCat(c)}><span className="ph none" style={{ '--s': '46px' } as React.CSSProperties}><Icon n="count" /></span><span className="grow"><b>{c.name}</b><small className="mu">{n ? `شمارش نیمه‌کاره: ${fa(n)} تنوع` : 'شروع شمارش'}</small></span><Icon n="next" /></button> })}</div>}</>
}
function Work({ cat, back }: { cat: Category; back: () => void }) {
  const list = useApi<Stock[]>(`/admin/inventory?categoryId=${cat.id}`, true), colors = useApi<Color[]>('/admin/colors'), [counts, setCounts] = useState(() => kept(cat.id)), [diff, setDiff] = useState(false), [ask, setAsk] = useState(false), [odd, setOdd] = useState<Record<string, Result>>({}), work = useWork(), look = useWork(), key = useIntent(), tell = useToast()
  const put = (id: string, n: number | null) => { const v = { ...counts }; if (n === null) delete v[id]; else v[id] = n; keep(cat.id, v); setCounts(v) }
  const all = (list.data ?? []).filter((x) => x.isActive || x.onHand > 0), done = all.filter((x) => counts[x.variantId] !== undefined), off = done.filter((x) => counts[x.variantId] !== x.onHand), goods = new Map<string, Stock[]>()
  for (const x of all) goods.set(x.productId, [...(goods.get(x.productId) ?? []), x])
  const save = () => work.run(async () => {
    let left = { ...counts }; const bad: Record<string, Result> = {}; let good = 0
    try {
      for (let i = 0; i < done.length; i += 500) {
        const body = { note: `شمارش ${cat.name}`, items: done.slice(i, i + 500).map((x) => ({ variantId: x.variantId, counted: counts[x.variantId]!, expectedOnHand: x.onHand })) }
        const r = await api<{ items: { variantId: string; result: Result }[] }>('/admin/inventory/counts', { method: 'POST', body, key: key(body) })
        left = { ...left }; for (const x of r.items) if (x.result === 'COUNTED') { delete left[x.variantId]; good++ } else bad[x.variantId] = x.result
      }
    } finally { keep(cat.id, left); setCounts(left); setOdd(bad); setAsk(false); await list.reload() }
    tell(`${fa(good)} تنوع شمرده و ثبت شد`); if (!Object.keys(bad).length) back(); else setDiff(false)
  })
  const head = <><Head title={`انبارگردانی: ${cat.name}`} up={{ to: '/stock', name: 'موجودی' }} /><Steps at={diff ? 2 : 1} /></>
  if (!list.data) return <>{head}{list.error ? <Failed error={list.error} retry={() => void list.reload()} /> : <Loading />}</>
  if (!all.length) return <>{head}<div className="card"><Empty i="box" title="این دسته کالایی برای شمردن ندارد" act={<Btn onClick={back}>دسته‌ی دیگر</Btn>} /></div></>
  if (diff) return <>{head}<div className="xsum card" style={{ gridTemplateColumns: 'repeat(3,1fr)' }}><div><b>{fa(done.length)}</b>شمرده شد</div><div className="ok"><b>{fa(done.length - off.length)}</b>درست بود</div><div className={off.length ? 'wait' : 'mute'}><b>{fa(off.length)}</b>اختلاف دارد</div></div><Trouble work={work} />
    {off.length ? <div className="card flat"><table className="tb li"><thead><tr><th>کالا</th><th>در سیستم</th><th>شمارش شما</th><th>اختلاف</th></tr></thead><tbody>{off.map((x) => { const d = counts[x.variantId]! - x.onHand; return <tr key={x.variantId}><td className="f w"><b className="cut" style={{ display: 'block' }}>{x.productName}</b><small className="mu">{x.colorName}، {x.sizeLabel}</small></td><td data-l="در سیستم">{fa(x.onHand)}</td><td data-l="شمارش"><b>{fa(counts[x.variantId]!)}</b></td><td><span className={`df ${d < 0 ? 'm' : 'a'}`}>{d < 0 ? '−' : '+'}{fa(Math.abs(d))}</span></td></tr> })}</tbody></table></div> : <section className="card"><Empty i="check" title="همه‌ی شمارش‌ها با سیستم یکی است" /></section>}
    <div className="tool glass xfoot"><span className="grow"><b>موجودی هنوز عوض نشده است.</b> <span className="mu">هر اختلاف یک حرکت در گردش کالا می‌شود.</span></span><Btn k="t" disabled={work.busy} onClick={() => setDiff(false)}>برگشت به شمارش</Btn><Btn k="p" busy={work.busy} onClick={() => off.length ? setAsk(true) : void save()}>{off.length ? `اعمال ${fa(off.length)} اختلاف` : 'ثبت شمارش'}</Btn></div>
    {ask && <Modal title="اعمال اختلاف‌ها" yes="اعمال کن" busy={work.busy} error={work.text} close={() => setAsk(false)} save={() => void save()}><p>موجودی {fa(off.length)} تنوع با شمارش شما یکی می‌شود. این کار برگشت ندارد، ولی می‌توانید اصلاح دیگری ثبت کنید.</p></Modal>}</>
  return <>{head}<div className="tool glass"><div className="grow"><div className="row sp"><b>{fa(done.length)} از {fa(all.length)} شمرده شد</b><Btn k="s t" onClick={back}>دسته‌ی دیگر</Btn></div><div className="bar1" style={{ '--c': '#0a9a8c', marginTop: 5 } as React.CSSProperties}><i style={{ width: `${done.length / all.length * 100}%` }} /></div></div><Btn k="p" busy={look.busy} disabled={!done.length} onClick={() => void look.run(async () => { await list.reload(); setDiff(true) })}>دیدن اختلاف‌ها</Btn></div>
    {Object.keys(odd).length > 0 && <Note k="w" i="warn">{fa(Object.keys(odd).length)} تنوع ثبت نشد، چون موجودی‌اش در همین فاصله عوض شده یا کمتر از تعداد رزروشده است. آن‌ها را دوباره بشمارید؛ با رنگ قرمز مشخص شده‌اند.</Note>}
    <p className="note" style={{ marginBlock: 14 }}><Icon n="eye" /><span>عدد سیستم این‌جا دیده نمی‌شود تا شمارش بی‌طرف بماند. خانه‌ی خالی یعنی شمرده نشده، نه صفر. اگر صفحه بسته شود، شمارش در همین مرورگر می‌ماند.</span></p>
    <div className="sgrid">{[...goods.values()].map((l) => <section className="card" key={l[0]!.productId}><h2 className="cut" style={{ marginBottom: 8 }}>{l[0]!.productName}</h2><ul className="cl">{l.map((x) => { const n = counts[x.variantId], name = `${x.productName}، ${x.colorName}، ${x.sizeLabel}`; return <li key={x.variantId}><Swatch hex={colors.data?.find((c) => c.name === x.colorName)?.hex ?? '#ddd'} /><span className="grow">{x.colorName}، {x.sizeLabel}</span><div className="mstep"><button type="button" aria-label={`یکی کمتر، ${name}`} onClick={() => put(x.variantId, Math.max(0, (n ?? 0) - 1))}><Icon n="minus" s={16} /></button><input className={`inp s ${odd[x.variantId] ? 'bad' : ''}`} inputMode="numeric" maxLength={6} value={n === undefined ? '' : fa(n)} placeholder="؟" aria-label={`شمارش ${name}`} onChange={(e) => { if (!e.target.value.trim()) put(x.variantId, null); else { const v = whole(e.target.value); if (v !== null) put(x.variantId, v) } }} /><button type="button" aria-label={`یکی بیشتر، ${name}`} onClick={() => put(x.variantId, (n ?? 0) + 1)}><Icon n="plus" s={16} /></button></div></li> })}</ul></section>)}</div></>
}
