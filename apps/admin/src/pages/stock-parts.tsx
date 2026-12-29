import { useRef, useState } from 'react'
import { api, ApiError, unclear } from '../lib/api'
import { fa, whole } from '../lib/format'
import { say } from '../lib/messages'
import type { Color, Reason, Stock } from '../lib/types'
import { useWork } from '../lib/use'
import { Drawer, Modal } from '../ui/layers'
import { Btn, Chip, Icon, Inp, Note, Seg, Swatch } from '../ui/parts'
import { useToast } from '../ui/toast'

const uniq = <T,>(l: T[]) => [...new Set(l)]
const tone = (x: Stock) => x.state === 'OUT' ? 'z' : x.state === 'LOW' ? 'l' : ''
/** Colour by size. The order is that of the server. */
export function StockMatrix({ items, colors, pick }: { items: Stock[]; colors: Color[] | null; pick?: ((s: Stock) => void) | undefined }) {
  const cs = uniq(items.map((x) => x.colorName)), zs = uniq(items.map((x) => x.sizeLabel))
  return <div className="mxw"><table className="mx"><thead><tr><th>رنگ</th>{zs.map((z) => <th key={z}>{z}</th>)}</tr></thead><tbody>{cs.map((c) => <tr key={c}><th scope="row"><Swatch hex={colors?.find((x) => x.name === c)?.hex ?? '#ddd'} /> {c}</th>{zs.map((z) => { const x = items.find((i) => i.colorName === c && i.sizeLabel === z); return <td key={z}>{x ? <button type="button" disabled={!pick} className={`${tone(x)} ${x.isActive ? '' : 'off0'}`} onClick={() => pick?.(x)} aria-label={`${c}، ${z}: ${fa(x.onHand)} عدد${x.isActive ? '' : '، فروخته نمی‌شود'}${pick ? '. اصلاح موجودی' : ''}`}><em>{z}</em><b>{fa(x.onHand)}</b></button> : <span className="mu">ندارد</span>}</td> })}</tr>)}</tbody></table></div>
}

/**
 * A booking whose answer got lost may be done all the same. Until that is known, exactly the same request is sent again under the same key,
 * whatever the fields say meanwhile: anything else could book the goods twice.
 */
function useBooking() {
  const [open, setOpen] = useState(false), held = useRef<{ body: unknown; key: string } | null>(null)
  const send = async (body: unknown) => {
    const was = held.current, now = was ?? { body, key: crypto.randomUUID() }, hold = (x: typeof was) => { held.current = x; setOpen(!!x) }
    try { await api('/admin/inventory/adjustments', { method: 'POST', ...now }); hold(null) } catch (e) {
      // Once in doubt, only the store room itself can end the doubt (409, 422). "Too many requests" or "no right" come from the door and say nothing about the first time.
      hold(unclear(e) || (was && e instanceof ApiError && e.status !== 409 && e.status !== 422) ? now : null); throw e
    }
  }
  return { send, open, unsure: () => !!held.current }
}
const UNCLEAR = 'پاسخ سرور نرسید و معلوم نیست ثبت شده باشد. «بررسی دوباره» همان درخواست را می‌فرستد؛ چیزی دو بار ثبت نمی‌شود.'
const WHY: Record<'in' | 'out', readonly (readonly [Reason, string])[]> = { in: [['RECEIPT', 'رسیدن کالا'], ['ADJUSTMENT', 'پیدا شدن یا اصلاح اشتباه']], out: [['DAMAGE', 'آسیب یا گم‌شدن'], ['ADJUSTMENT', 'اصلاح اشتباه']] }
export function Adjust({ item, close, done }: { item: Stock; close: () => void; done: () => Promise<void> }) {
  const first = !item.counted, [dir, setDir] = useState<'in' | 'out'>(item.onHand ? 'out' : 'in'), [text, setText] = useState('۱'), [why, setWhy] = useState<Reason | ''>(first ? 'INITIAL' : ''), [note, setNote] = useState(''), [limit, setLimit] = useState(String(item.lowStockThreshold)), work = useWork(), book = useBooking()
  const n = whole(text) ?? 0, delta = dir === 'in' ? n : -n, after = item.onHand + delta, must = why === 'ADJUSTMENT' || why === 'DAMAGE', low = whole(limit), list = dir === 'in' && first ? [['INITIAL', 'موجودی اولیه'] as const, ...WHY.in] : WHY[dir]
  const wrong = !n ? 'تعداد را بنویسید.' : !why ? 'دلیل را انتخاب کنید؛ بدون دلیل موجودی عوض نمی‌شود.' : after < item.reserved ? 'موجودی نمی‌تواند کمتر از صفر یا کمتر از تعداد رزروشده شود.' : must && note.trim().length < 3 ? 'برای این دلیل یک یادداشت کوتاه بنویسید.' : null
  const save = async () => {
    // Only after a clear refusal are the numbers read again: with a new "now" the same press would be another booking.
    const ok = await work.run(() => book.send({ reason: why, note: note.trim() || null, items: [{ variantId: item.variantId, delta, expectedOnHand: item.onHand }] }), `موجودی ثبت شد: ${fa(after)} عدد`)
    if (ok) close()
    if (!book.unsure()) await done()
  }
  // Not while it is being sent: who leaves then would not hear that the answer got lost.
  const leave = () => { if (work.busy) return; close(); if (book.open) void done() }
  const step = (d: number) => setText(fa(Math.max(1, n + d)))
  return <Drawer title="اصلاح موجودی" close={leave} foot={<><Btn k="p" busy={work.busy} disabled={!!wrong} onClick={() => void save()}>{book.open ? 'بررسی دوباره' : 'ثبت'}</Btn><Btn k="t" disabled={work.busy} onClick={leave}>{book.open ? 'بستن' : 'انصراف'}</Btn>{wrong && <span className="mu sm">{wrong}</span>}</>}>
    <section className="card"><b>{item.productName}</b><div className="mu row sm wrap">{item.colorName}، {item.sizeLabel}<span className="ltr">{item.sku}</span></div></section>
    <fieldset className="plainset" disabled={book.open}>
    <section className="card col"><Seg big label="نوع" value={dir} set={(d) => { setDir(d); setWhy(d === 'in' && first ? 'INITIAL' : '') }} list={[['in', 'اضافه شد'], ['out', 'کم شد']] as const} />
      <div className="step"><button type="button" aria-label="یکی کمتر" onClick={() => step(-1)}><Icon n="minus" s={22} /></button><input data-first inputMode="numeric" aria-label="تعداد" maxLength={7} value={text} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} /><button type="button" aria-label="یکی بیشتر" onClick={() => step(1)}><Icon n="plus" s={22} /></button></div>
      <div className="flow" aria-live="polite"><div><small>حالا</small><b>{fa(item.onHand)}</b></div><span className={delta < 0 ? 'dn' : 'up'}>{delta < 0 ? '−' : '+'}{fa(Math.abs(delta))}</span><div><small>بعد از ثبت</small><b className={after < 0 ? 'c-bad' : ''}>{after < 0 ? '−' : ''}{fa(Math.abs(after))}</b></div></div></section>
    <section className="card col"><h3>دلیل</h3><div className="chips">{list.map(([k, t]) => <Chip key={k} on={why === k} set={() => setWhy(k)}>{t}</Chip>)}</div><Inp label={must ? 'یادداشت' : 'یادداشت (اختیاری)'} maxLength={300} value={note} set={setNote} placeholder="مثلاً شماره‌ی رسید یا توضیح" />{work.text && <p className="err" role="alert">{book.open ? UNCLEAR : work.text}</p>}</section>
    <section className="card row wrap"><Inp label="هشدار موجودی کم، از چند عدد؟" inputMode="numeric" maxLength={5} value={limit} set={setLimit} /><Btn k="s soft" busy={work.busy} disabled={low === null || low > 10_000 || low === item.lowStockThreshold} onClick={() => void work.run(() => api('/admin/inventory/thresholds', { method: 'PUT', body: { items: [{ variantId: item.variantId, lowStockThreshold: low }] } }), 'حد هشدار ثبت شد').then(() => done())}>ثبت حد هشدار</Btn></section></fieldset>
    <Note i="lock">هر ثبت در گردش کالا می‌ماند و پاک نمی‌شود. اگر اشتباه بود، اصلاح دیگری ثبت کنید.</Note></Drawer>
}

/** Many at once: the first stock, or a delivery. Adds, never replaces. */
export function Receive({ items, close, done }: { items: Stock[]; close: () => void; done: () => Promise<void> }) {
  const [n, setN] = useState<Record<string, string>>({}), [note, setNote] = useState(''), work = useWork(), book = useBooking(), tell = useToast()
  const lines = items.flatMap((x) => { const v = whole(n[x.variantId] ?? ''); return v ? [{ variantId: x.variantId, delta: v, expectedOnHand: x.onHand }] : [] }), bad = Object.values(n).some((t) => t.trim() !== '' && whole(t) === null) || lines.some((l) => l.delta > 100_000), sum = lines.reduce((a, l) => a + l.delta, 0)
  const reason = lines.every((l) => !items.find((x) => x.variantId === l.variantId)!.counted) ? 'INITIAL' : 'RECEIPT'
  const save = async () => {
    if (await work.run(() => book.send({ reason, note: note.trim() || null, items: lines }))) { tell(`${fa(sum)} عدد به انبار اضافه شد`); close() }
    if (!book.unsure()) await done()
  }
  const leave = () => { if (work.busy) return; close(); if (book.open) void done() }
  return <Modal wide title="ثبت کالای رسیده" yes={book.open ? 'بررسی دوباره' : sum ? `اضافه کردن ${fa(sum)} عدد` : 'اضافه کردن'} sub="تعدادی را بنویسید که به انبار اضافه می‌شود." busy={work.busy} off={!lines.length || bad || (note.trim() !== '' && note.trim().length < 3)} error={bad ? 'تعداد را فقط با عدد بنویسید.' : book.open ? UNCLEAR : work.error && say(work.error)} save={save} close={leave}>
    <fieldset className="plainset" disabled={book.open}><ul className="cl">{items.map((x) => <li key={x.variantId}><span className="grow">{x.colorName}، {x.sizeLabel}<small className="mu"> حالا {fa(x.onHand)}</small></span><input className="inp s" style={{ width: 96, textAlign: 'center' }} inputMode="numeric" maxLength={7} aria-label={`تعداد رسیده، ${x.colorName} ${x.sizeLabel}`} value={n[x.variantId] ?? ''} placeholder="۰" onChange={(e) => setN({ ...n, [x.variantId]: e.target.value })} /></li>)}</ul><Inp label="یادداشت (اختیاری)" maxLength={300} value={note} set={setNote} placeholder="مثلاً شماره‌ی فاکتور خرید" /></fieldset></Modal>
}
