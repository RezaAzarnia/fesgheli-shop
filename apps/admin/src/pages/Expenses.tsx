import { useState } from 'react'
import { api } from '../lib/api'
import { dg, irrToToman, tomanToIrr } from '../lib/format'
import { jalali, monthOf, MONTHS, shortDay, todayIso } from '../lib/jalali'
import { EXPENSES } from '../lib/messages'
import { UNCLEAR, useBooking } from '../lib/once'
import type { Expense, ExpensePage } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { Day } from '../ui/day'
import { useTitle } from '../ui/guard'
import { Modal } from '../ui/layers'
import { Area, Btn, Empty, Failed, Head, Ib, Inp, Loading, Money, Pager, Sel, Tag } from '../ui/parts'

const PER = 25, now = jalali(todayIso()), KINDS = Object.entries(EXPENSES), YEARS = Array.from({ length: Math.max(1, now.y - 1403) }, (_, i) => dg(now.y - i))
export default function Expenses() {
  useTitle('هزینه‌ها')
  const [y, setY] = useState(dg(now.y)), [m, setM] = useState(String(now.m)), [kind, setKind] = useState(''), [page, setPage] = useState(1), [form, setForm] = useState<Expense | 'new' | null>(null), [gone, setGone] = useState<Expense | null>(null), year = now.y - YEARS.indexOf(y)
  const span = m ? monthOf(year, Number(m)) : { from: monthOf(year, 1).from, to: monthOf(year, 12).to }, list = useApi<ExpensePage>(`/admin/expenses?${new URLSearchParams({ ...span, pageSize: String(PER), page: String(page), ...(kind ? { kind } : {}) })}`), l = list.data
  const first = (f: (v: string) => void) => (v: string) => { f(v); setPage(1) }, add = <Btn k="p" i="plus" onClick={() => setForm('new')}>هزینه‌ی تازه</Btn>
  return <><Head title="هزینه‌ها" text="اجاره، حقوق، بسته‌بندی و مانند آن. قیمت خرید کالا را این‌جا ننویسید؛ با ثبت خرید حساب می‌شود.">{add}</Head>
    <div className="tool glass"><Sel label="سال" value={y} set={first(setY)} options={YEARS.map((x) => [x, x] as const)} /><Sel label="ماه" value={m} set={first(setM)} empty="همه‌ی سال" options={MONTHS.map((n, i) => [String(i + 1), n] as const)} /><Sel label="نوع" value={kind} set={first(setKind)} empty="همه‌ی هزینه‌ها" options={KINDS} />{l && <span className="end sum">جمع <b><Money irr={l.sumIrr} /></b></span>}</div>
    {!l ? list.error ? <Failed error={list.error} retry={() => void list.reload()} /> : <Loading /> : l.items.length ? <><div className={`card flat ${list.loading ? 'stale' : ''}`}><table className="tb li orders"><thead><tr><th>روز</th><th>هزینه</th><th>نوع</th><th>مبلغ</th><th><span className="sr">کارها</span></th></tr></thead><tbody>{l.items.map((e) => <tr key={e.id} className={e.voidReason ? 'gone' : ''}>
      <td className="mu nw">{shortDay(e.spentOn)}</td><td className="f"><b>{e.title}</b> <small className="mu">{e.staffName}</small>{e.voidReason && <small className="mu blk">لغو شد: {e.voidReason}</small>}</td><td className="nw">{EXPENSES[e.kind]}</td><td><Money irr={e.amountIrr} /></td><td className="nw">{e.voidReason ? <Tag k="mute">لغوشده</Tag> : <><Ib name={`ویرایش ${e.title}`} i="edit" onClick={() => setForm(e)} /><Ib name={`لغو ${e.title}`} i="x" onClick={() => setGone(e)} /></>}</td></tr>)}</tbody></table></div><Pager page={page} size={PER} total={l.total} set={setPage} /></>
      : <div className="card"><Empty i="receipt" title="در این بازه هزینه‌ای ثبت نشده است" /></div>}
    {form && <Form e={form === 'new' ? null : form} close={() => { setForm(null); void list.reload() }} />}{gone && <Undo e={gone} close={() => { setGone(null); void list.reload() }} />}</>
}
function Form({ e, close }: { e: Expense | null; close: () => void }) {
  const [day, setDay] = useState<string | null>(e?.spentOn ?? todayIso()), [kind, setKind] = useState<string>(e?.kind ?? ''), [title, setTitle] = useState(e?.title ?? ''), [money, setMoney] = useState(e ? irrToToman(e.amountIrr) : ''), work = useWork(), book = useBooking('/admin/expenses'), amount = tomanToIrr(money)
  const save = () => work.run(() => { const body = { spentOn: day, kind, title: title.trim(), amountIrr: amount }; return e ? api(`/admin/expenses/${e.id}`, { method: 'PUT', body: { ...body, version: e.version } }) : book.send(body) }, 'هزینه ثبت شد').then((ok) => { if (ok) close() })
  return <Modal title={e ? 'ویرایش هزینه' : 'هزینه‌ی تازه'} yes={book.open ? 'بررسی دوباره' : 'ذخیره'} busy={work.busy} off={!day || !kind || title.trim().length < 2 || !amount || amount === '0'} error={work.text && (book.open ? UNCLEAR : work.text)} close={close} save={save}><fieldset className="plainset" disabled={book.open}>
    <div className="g2"><Sel label="نوع" value={kind} set={setKind} empty="انتخاب کنید" options={KINDS} /><Day label="روز" value={day} set={setDay} error={work.faults['spentOn'] && 'این روز نمی‌تواند در آینده باشد.'} /></div><Inp label="عنوان" maxLength={120} placeholder="مثلاً اجاره‌ی دی" value={title} set={setTitle} error={work.faults['title']} /><Inp label="مبلغ (تومان)" inputMode="numeric" maxLength={16} value={money} set={setMoney} error={work.faults['amountIrr'] ?? (money.trim() && !amount ? 'یک عدد کامل به تومان بنویسید.' : undefined)} /></fieldset></Modal>
}
function Undo({ e, close }: { e: Expense; close: () => void }) {
  const [reason, setReason] = useState(''), work = useWork()
  return <Modal danger title={`لغو «${e.title}»`} yes="لغو شود" busy={work.busy} off={reason.trim().length < 3} error={work.text} close={close} save={() => work.run(() => api(`/admin/expenses/${e.id}/void`, { method: 'POST', body: { reason: reason.trim(), version: e.version } }), 'هزینه لغو شد').then((ok) => { if (ok) close() })}><p>در فهرست می‌ماند، ولی دیگر در جمع و گزارش‌ها حساب نمی‌شود.</p><Area label="دلیل" maxLength={300} rows={2} value={reason} set={setReason} /></Modal>
}
