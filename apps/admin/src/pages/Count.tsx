import { useRef, useState } from 'react'
import { api, ApiError, unclear } from '../lib/api'
import { mark, type Result, type Run, sendRun, startRun } from '../lib/count-run'
import { fa, whole } from '../lib/format'
import type { Category, Color, Stock } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { Modal } from '../ui/layers'
import { useTitle } from '../ui/guard'
import { Btn, Empty, Failed, Head, Icon, Loading, Note, Swatch } from '../ui/parts'
import { useToast } from '../ui/toast'
import { Trouble, treeOf } from './shared'

/** What was counted, and what the system said at that moment: goods that are sold afterwards are no fault of the count. */
type Counts = Record<string, readonly [counted: number, system: number]>
/** A count takes an hour; a closed tab must not cost it. Only ids and numbers are kept, in this browser. */
const box = (id: string) => `fesgheli.count.${id}`, pair = (x: unknown) => Array.isArray(x) && x.length === 2 && x.every((n) => Number.isInteger(n) && n >= 0)
function kept(id: string): Counts { try { const v: unknown = JSON.parse(localStorage.getItem(box(id)) ?? '{}'); return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => pair(x))) as Counts : {} } catch { return {} } }
function keep(id: string, v: Counts) { try { if (Object.keys(v).length) localStorage.setItem(box(id), JSON.stringify(v)); else localStorage.removeItem(box(id)) } catch { /* a full or closed store: the count itself goes on */ } }

/** Refused by the store room: to be counted anew. Beside the count, because it must not get lost with the page either. */
const again0 = (id: string) => `fesgheli.recount.${id}`
function marked(id: string): string[] { try { const v: unknown = JSON.parse(localStorage.getItem(again0(id)) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [] } catch { return [] } }
function keepMarks(id: string, v: string[]) { try { if (v.length) localStorage.setItem(again0(id), JSON.stringify(v)); else localStorage.removeItem(again0(id)) } catch { /* as above */ } }

const Steps = ({ at }: { at: number }) => <ol className="steps">{['انتخاب بخش', 'شمارش', 'اختلاف‌ها'].map((t, i) => <li key={t} className={i === at ? 'on' : i < at ? 'past' : ''} aria-current={i === at ? 'step' : undefined}><i>{i < at ? <Icon n="check" s={14} /> : fa(i + 1)}</i>{t}</li>)}</ol>
export default function Count() {
  useTitle('انبارگردانی')
  const cats = useApi<Category[]>('/admin/categories'), [cat, setCat] = useState<Category | null>(null)
  if (cat) return <Work cat={cat} back={() => setCat(null)} />
  return <><Head title="انبارگردانی" text="یک دسته را انتخاب کنید و بشمارید. لازم نیست همه‌ی انبار را یک‌جا بشمارید." /><Steps at={0} />
    {cats.error ? <Failed error={cats.error} retry={() => void cats.reload()} /> : !cats.data ? <Loading /> : <div className="scopes">{treeOf(cats.data).filter((c) => !c.parentId).map((c) => { const n = Object.keys(kept(c.id)).length, m = marked(c.id).length; return <button type="button" className="card" key={c.id} onClick={() => setCat(c)}><span className="ph none" style={{ '--s': '46px' } as React.CSSProperties}><Icon n="count" /></span><span className="grow"><b>{c.name}</b><small className="mu">{n ? `شمارش نیمه‌کاره: ${fa(n)} تنوع` : m ? `دوباره شمرده شود: ${fa(m)} تنوع` : 'شروع شمارش'}</small></span><Icon n="next" /></button> })}</div>}</>
}
function Work({ cat, back }: { cat: Category; back: () => void }) {
  const list = useApi<Stock[]>(`/admin/inventory?categoryId=${cat.id}`, true), colors = useApi<Color[]>('/admin/colors'), [counts, setCounts] = useState(() => kept(cat.id)), [diff, setDiff] = useState(false), [ask, setAsk] = useState(false), [marks, setMarks] = useState(() => marked(cat.id)), work = useWork(), look = useWork(), run = useRef<Run | null>(null), doubt = useRef(false), tell = useToast()
  const store = (v: Counts) => { keep(cat.id, v); setCounts(v) }
  const setOdd = (v: string[]) => { keepMarks(cat.id, v); setMarks(v) }
  const put = (x: Stock, n: number | null) => { const v = { ...counts }; if (n === null) delete v[x.variantId]; else v[x.variantId] = [n, counts[x.variantId]?.[1] ?? x.onHand]; store(v); if (n !== null) setOdd(mark(marks, [], [x.variantId])) }
  const all = (list.data ?? []).filter((x) => x.isActive || x.onHand > 0), done = all.filter((x) => counts[x.variantId] !== undefined), moved = done.filter((x) => counts[x.variantId]![1] !== x.onHand), sure = done.filter((x) => !moved.includes(x)), off = sure.filter((x) => counts[x.variantId]![0] !== x.onHand), goods = new Map<string, Stock[]>(), odd = new Set(all.filter((x) => marks.includes(x.variantId)).map((x) => x.variantId))
  for (const x of all) goods.set(x.productId, [...(goods.get(x.productId) ?? []), x])
  const save = () => work.run(async () => {
    const r = run.current ??= startRun(`شمارش ${cat.name}`, done.map((x) => ({ variantId: x.variantId, counted: counts[x.variantId]![0], expectedOnHand: counts[x.variantId]![1] })))
    let left = counts, bad = marks
    try {
      await sendRun(r, async (p) => { const a = await api<{ items: { variantId: string; result: Result }[] }>('/admin/inventory/counts', { method: 'POST', body: p.body, key: p.key }); doubt.current = false; return a.items }, (good, no) => {
        left = { ...left }; for (const id of [...good, ...no]) delete left[id]
        bad = mark(bad, no, good); store(left); setOdd(bad)
      })
      run.current = null
    } catch (e) {
      // As with a booking: only the store room itself ends a doubt, not a refusal at the door.
      const no = e instanceof ApiError && (e.status === 409 || e.status === 422); doubt.current = unclear(e) || (doubt.current && !no); if (no) run.current = null; throw e
    } finally {
      setAsk(false)
      // An answer that got lost: with the numbers of before, the same press asks about the same count. Fresh ones would call it outdated.
      if (!doubt.current) await list.reload()
    }
    tell(`${fa(r.good)} تنوع شمرده و ثبت شد`); if (!bad.some((id) => all.some((x) => x.variantId === id))) { setOdd([]); back() } else setDiff(false)
  })
  // What has moved since it was counted is counted anew: its number is no longer worth anything.
  const again = () => { const v = { ...counts }; run.current = null; for (const x of moved) delete v[x.variantId]; store(v); setOdd(mark(marks, moved.map((x) => x.variantId))); setDiff(false) }
  const head = <><Head title={`انبارگردانی: ${cat.name}`} up={{ to: '/stock', name: 'موجودی' }} /><Steps at={diff ? 2 : 1} /></>
  const refused = odd.size > 0 && <Note k="w" i="warn">{fa(odd.size)} تنوع ثبت نشد، چون موجودی‌اش در همین فاصله عوض شده یا کمتر از تعداد رزروشده است. آن‌ها را دوباره بشمارید؛ با رنگ قرمز مشخص شده‌اند.</Note>
  if (!list.data) return <>{head}{list.error ? <Failed error={list.error} retry={() => void list.reload()} /> : <Loading />}</>
  if (!all.length) return <>{head}<div className="card"><Empty i="box" title="این دسته کالایی برای شمردن ندارد" act={<Btn onClick={back}>دسته‌ی دیگر</Btn>} /></div></>
  if (diff) return <>{head}<div className="xsum card" style={{ gridTemplateColumns: 'repeat(3,1fr)' }}><div><b>{fa(done.length)}</b>شمرده شد</div><div className="ok"><b>{fa(sure.length - off.length)}</b>درست بود</div><div className={off.length ? 'wait' : 'mute'}><b>{fa(off.length)}</b>اختلاف دارد</div></div><Trouble work={work} />{refused}{moved.length > 0 && <Note k="w" i="warn">موجودی {fa(moved.length)} تنوع پس از شمردن شما عوض شده است، مثلاً فروخته شده. این‌ها ثبت نمی‌شود و باید دوباره شمرده شود: {moved.slice(0, 5).map((x) => `${x.productName}، ${x.colorName}، ${x.sizeLabel}`).join('؛ ')}{moved.length > 5 ? ' و …' : ''}</Note>}
    {off.length ? <div className="card flat"><table className="tb li"><thead><tr><th>کالا</th><th>در سیستم</th><th>شمارش شما</th><th>اختلاف</th></tr></thead><tbody>{off.map((x) => { const d = counts[x.variantId]![0] - x.onHand; return <tr key={x.variantId}><td className="f w"><b className="cut" style={{ display: 'block' }}>{x.productName}</b><small className="mu">{x.colorName}، {x.sizeLabel}</small></td><td data-l="در سیستم">{fa(x.onHand)}</td><td data-l="شمارش"><b>{fa(counts[x.variantId]![0])}</b></td><td><span className={`df ${d < 0 ? 'm' : 'a'}`}>{d < 0 ? '−' : '+'}{fa(Math.abs(d))}</span></td></tr> })}</tbody></table></div> : <section className="card"><Empty i="check" title={sure.length ? 'همه‌ی شمارش‌ها با سیستم یکی است' : 'چیزی برای ثبت نمانده است'} /></section>}
    <div className="tool glass xfoot"><span className="grow"><b>موجودی هنوز عوض نشده است.</b> <span className="mu">هر اختلاف یک حرکت در گردش کالا می‌شود.</span></span><Btn k="t" disabled={work.busy} onClick={again}>برگشت به شمارش</Btn><Btn k="p" busy={work.busy} disabled={!sure.length} onClick={() => off.length ? setAsk(true) : void save()}>{off.length ? `اعمال ${fa(off.length)} اختلاف` : 'ثبت شمارش'}</Btn></div>
    {ask && <Modal title="اعمال اختلاف‌ها" yes="اعمال کن" busy={work.busy} error={work.text} close={() => setAsk(false)} save={() => void save()}><p>موجودی {fa(off.length)} تنوع با شمارش شما یکی می‌شود. این کار برگشت ندارد، ولی می‌توانید اصلاح دیگری ثبت کنید.</p></Modal>}</>
  return <>{head}<div className="tool glass"><div className="grow"><div className="row sp"><b>{fa(done.length)} از {fa(all.length)} شمرده شد</b><Btn k="s t" onClick={back}>دسته‌ی دیگر</Btn></div><div className="bar1" style={{ '--c': '#0a9a8c', marginTop: 5 } as React.CSSProperties}><i style={{ width: `${done.length / all.length * 100}%` }} /></div></div><Btn k="p" busy={look.busy} disabled={!done.length} onClick={() => void look.run(async () => { await list.reload(); setDiff(true) })}>دیدن اختلاف‌ها</Btn></div>
    {refused}
    <p className="note" style={{ marginBlock: 14 }}><Icon n="eye" /><span>عدد سیستم این‌جا دیده نمی‌شود تا شمارش بی‌طرف بماند. خانه‌ی خالی یعنی شمرده نشده، نه صفر. اگر صفحه بسته شود، شمارش در همین مرورگر می‌ماند.</span></p>
    <div className="sgrid">{[...goods.values()].map((l) => <section className="card" key={l[0]!.productId}><h2 className="cut" style={{ marginBottom: 8 }}>{l[0]!.productName}</h2><ul className="cl">{l.map((x) => { const n = counts[x.variantId]?.[0], name = `${x.productName}، ${x.colorName}، ${x.sizeLabel}`; return <li key={x.variantId}><Swatch hex={colors.data?.find((c) => c.name === x.colorName)?.hex ?? '#ddd'} /><span className="grow">{x.colorName}، {x.sizeLabel}</span><div className="mstep"><button type="button" aria-label={`یکی کمتر، ${name}`} onClick={() => put(x, Math.max(0, (n ?? 0) - 1))}><Icon n="minus" s={16} /></button><input className={`inp s ${odd.has(x.variantId) ? 'bad' : ''}`} inputMode="numeric" maxLength={6} value={n === undefined ? '' : fa(n)} placeholder="؟" aria-label={`شمارش ${name}`} onChange={(e) => { if (!e.target.value.trim()) put(x, null); else { const v = whole(e.target.value); if (v !== null) put(x, v) } }} /><button type="button" aria-label={`یکی بیشتر، ${name}`} onClick={() => put(x, (n ?? 0) + 1)}><Icon n="plus" s={16} /></button></div></li> })}</ul></section>)}</div></>
}
