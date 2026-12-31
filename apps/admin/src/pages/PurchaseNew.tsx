import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { fa, tomanToIrr, whole } from '../lib/format'
import { todayIso } from '../lib/jalali'
import { UNCLEAR, useBooking } from '../lib/once'
import { useSession } from '../lib/session'
import type { Goods, Purchase, Supplier } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { Day } from '../ui/day'
import { useTitle, useUnsaved } from '../ui/guard'
import { Btn, Empty, Err, Go, Head, Ib, Inp, Money, Note, Sel } from '../ui/parts'
import { GoodsPicker } from './goods-picker'

type Row = { g: Goods; qty: string; unit: string }
/** Prices for all lines or for none: a purchase that is half without prices would make the average wrong without anybody seeing it. */
export default function PurchaseNew() {
  useTitle('خرید تازه')
  const { can } = useSession(), go = useNavigate(), prices = can('costs.write'), suppliers = useApi<Supplier[]>('/admin/suppliers'), work = useWork(), book = useBooking<Purchase>('/admin/purchases'), [made, setMade] = useState(false)
  const [rows, setRows] = useState<Row[]>([]), [day, setDay] = useState<string | null>(todayIso()), [supplier, setSupplier] = useState(''), [invoice, setInvoice] = useState(''), [extra, setExtra] = useState(''), [note, setNote] = useState('')
  useUnsaved(!made && rows.length > 0); useEffect(() => { if (made) void go('/purchases', { replace: true }) }, [made, go])
  const change = (id: string, x: Partial<Row>) => setRows((l) => l.map((r) => (r.g.variantId === id ? { ...r, ...x } : r))), qty = (r: Row) => { const n = whole(r.qty); return n && n <= 100_000 ? n : null }, unit = (r: Row) => (r.unit.trim() ? tomanToIrr(r.unit) : null)
  const some = rows.some((r) => r.unit.trim()), badPrice = some && rows.some((r) => unit(r) === null), more = extra.trim() ? tomanToIrr(extra) : null, badExtra = !!extra.trim() && (more === null || !some), sum = some && !badPrice ? rows.reduce((n, r) => n + BigInt(unit(r)!) * BigInt(qty(r) ?? 0), 0n) + BigInt(more ?? 0) : null
  const wrong = !rows.length ? 'کالا را انتخاب کنید.' : rows.some((r) => !qty(r)) ? 'تعداد هر کالا را بنویسید.' : badPrice ? 'قیمت خرید را برای همه بنویسید، یا برای هیچ‌کدام.' : badExtra ? (some ? 'هزینه‌ی حمل یک عدد کامل به تومان است.' : 'هزینه‌ی حمل فقط همراه قیمت خرید ثبت می‌شود.') : !day ? 'روز خرید را درست بنویسید.' : null
  const save = () => work.run(async () => { await book.send({ boughtOn: day, supplierId: supplier || null, invoiceNo: invoice.trim() || null, note: note.trim() || null, ...(some ? { extraIrr: more ?? '0' } : {}), items: rows.map((r) => ({ variantId: r.g.variantId, qty: qty(r), ...(some ? { unitIrr: unit(r) } : {}) })) }); setMade(true) }, 'خرید ثبت شد و موجودی بالا رفت')
  return <><Head title="خرید تازه" up={{ to: '/purchases', name: 'خرید کالا' }} text="وقتی کالا رسید ثبتش کنید؛ همان لحظه به موجودی اضافه می‌شود." />
    <form className="stack16" noValidate onSubmit={(e) => { e.preventDefault(); if (!wrong && !work.busy) void save() }}><fieldset className="plainset" disabled={book.open}>
      <section className="card col"><h2>کالاها</h2><GoodsPicker chosen={new Set(rows.map((r) => r.g.variantId))} add={(g) => setRows((l) => [...l, { g, qty: '۱', unit: '' }])} />
        {rows.length ? <ul className="lines">{rows.map((r, i) => <li key={r.g.variantId}><div className="cut"><b>{r.g.productName}</b><small className="mu blk">{r.g.colorName}، {r.g.sizeLabel}، <span className="ltr">{r.g.sku}</span></small></div>
          <Inp label="تعداد" inputMode="numeric" maxLength={8} value={r.qty} set={(v) => change(r.g.variantId, { qty: v })} error={qty(r) ? undefined : 'عددی از ۱ به بالا'} />
          {prices && <Inp label="خرید هر عدد (تومان)" inputMode="numeric" maxLength={16} value={r.unit} set={(v) => change(r.g.variantId, { unit: v })} error={work.faults[`items.${i}.unitIrr`] ?? (some && unit(r) === null ? 'لازم است' : undefined)} />}<Ib name={`حذف ${r.g.productName}، ${r.g.colorName}، ${r.g.sizeLabel}`} i="x" onClick={() => setRows((l) => l.filter((x) => x !== r))} /></li>)}</ul>
          : <Empty i="box" title="کالاهای این خرید را جست‌وجو و اضافه کنید" />}
        {sum !== null && <div className="kv tot2"><b>جمع خرید</b><b><Money irr={String(sum)} /></b></div>}{!prices && <Note i="lock">قیمت خرید در دسترسی شما نیست. تعدادها ثبت می‌شود و قیمت خرید کالاها عوض نمی‌شود.</Note>}</section>
      <section className="card fs"><h2>درباره‌ی این خرید</h2><div className="g2"><Day label="روز خرید" value={day} set={setDay} error={work.faults['boughtOn'] && 'روز خرید نمی‌تواند در آینده باشد.'} /><Sel label="تأمین‌کننده (اختیاری)" value={supplier} set={setSupplier} empty="نوشته نشود" options={(suppliers.data ?? []).filter((s) => s.isActive).map((s) => [s.id, s.name] as const)} /></div>
        <div className="g2"><Inp label="شماره‌ی فاکتور فروشنده (اختیاری)" maxLength={60} value={invoice} set={setInvoice} />{prices && <Inp label="حمل و هزینه‌های دیگر (تومان)" inputMode="numeric" maxLength={16} value={extra} set={setExtra} hint="به نسبت قیمت روی کالاها پخش می‌شود." error={badExtra ? (some ? 'یک عدد کامل بنویسید.' : 'اول قیمت خرید کالاها را بنویسید.') : undefined} />}</div><Inp label="یادداشت (اختیاری)" maxLength={300} value={note} set={setNote} /></section></fieldset>
      <Err>{work.text && (book.open ? UNCLEAR : work.text)}</Err><footer className="row wrap"><Btn type="submit" k="p" busy={work.busy} disabled={!!wrong}>{book.open ? 'بررسی دوباره' : `ثبت خرید${rows.length ? ` ${fa(rows.reduce((n, r) => n + (qty(r) ?? 0), 0))} عدد` : ''}`}</Btn><Go to="/purchases" k="t">انصراف</Go>{wrong && <span className="mu sm">{wrong}</span>}</footer></form></>
}
