import { useState } from 'react'
import { api } from '../lib/api'
import { fa, irrToToman, momentOf, tomanToIrr, whole } from '../lib/format'
import { UNCLEAR, useBooking } from '../lib/once'
import { useSession } from '../lib/session'
import type { Goods, InStoreSale as SaleRow, InStoreSalePage } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { useTitle } from '../ui/guard'
import { Modal } from '../ui/layers'
import { Area, Btn, Empty, Err, Failed, Head, Ib, Inp, Loading, Money, Pager, Sel, Tag } from '../ui/parts'
import { GoodsPicker } from './goods-picker'

type Row = { g: Goods; qty: string; unit: string }
const PER = 25
const METHODS = [['CASH', 'نقد'], ['CARD_TERMINAL', 'کارت‌خوان']] as const

export default function InStoreSale() {
  useTitle('فروش حضوری')
  const { can } = useSession()
  const [page, setPage] = useState(1)
  const list = useApi<InStoreSalePage>(`/admin/in-store-sales?pageSize=${PER}&page=${page}`)
  const [rows, setRows] = useState<Row[]>([])
  const [method, setMethod] = useState<'CASH' | 'CARD_TERMINAL'>('CARD_TERMINAL')
  const [discount, setDiscount] = useState('')
  const [note, setNote] = useState('')
  const [voiding, setVoiding] = useState<SaleRow | null>(null)
  const work = useWork()
  const book = useBooking<SaleRow>('/admin/in-store-sales')

  const change = (id: string, x: Partial<Row>) => setRows((l) => l.map((r) => (r.g.variantId === id ? { ...r, ...x } : r)))
  const qty = (r: Row) => { const n = whole(r.qty); return n && n <= 100 ? n : null }
  const price = (r: Row) => (r.unit.trim() ? tomanToIrr(r.unit) : null)
  const discIrr = discount.trim() ? tomanToIrr(discount) : '0'
  const gross = rows.reduce((n, r) => n + BigInt(price(r) ?? '0') * BigInt(qty(r) ?? 0), 0n)
  const net = discIrr !== null ? gross - BigInt(discIrr) : null
  const bad = !rows.length ? 'کالا را انتخاب کنید.' : rows.some((r) => !qty(r) || !price(r) || price(r) === '0') ? 'تعداد و قیمت هر کالا را درست بنویسید.' : discIrr === null ? 'مبلغ تخفیف را درست بنویسید.' : net !== null && net <= 0n ? 'تخفیف باید کمتر از جمع خرید باشد.' : null

  const save = () => work.run(async () => {
    await book.send({
      method,
      discountIrr: discIrr ?? '0',
      note: note.trim() || null,
      items: rows.map((r) => ({ variantId: r.g.variantId, qty: qty(r), unitPriceIrr: price(r) })),
    })
    setRows([])
    setDiscount('')
    setNote('')
    void list.reload()
  }, 'فروش حضوری ثبت شد و موجودی کم شد')

  const l = list.data
  return <>
    <Head title="فروش حضوری" text="موجودی فروش حضوری و اینترنتی مشترک است؛ کالاهای رزروشده‌ی سفارش اینترنتی اینجا فروخته نمی‌شوند." />
    {can('orders.create') && (
      <form className="card stack16" noValidate onSubmit={(e) => { e.preventDefault(); if (!bad && !work.busy) void save() }}>
        <fieldset className="plainset" disabled={book.open}>
          <h2>ثبت فروش جدید</h2>
          <GoodsPicker sale price chosen={new Set(rows.map((r) => r.g.variantId))} add={(g) => setRows((cur) => [...cur, { g, qty: '۱', unit: irrToToman(g.priceIrr) }])} />
          {rows.length > 0 && (
            <ul className="lines">
              {rows.map((r) => (
                <li key={r.g.variantId}>
                  <div className="cut"><b>{r.g.productName}</b><small className="mu blk">{r.g.colorName}، {r.g.sizeLabel}{r.g.available !== null && ` • موجودی ${fa(r.g.available)}`}</small></div>
                  <Inp label="تعداد" inputMode="numeric" maxLength={5} value={r.qty} set={(v) => change(r.g.variantId, { qty: v })} />
                  <Inp label="قیمت واحد (تومان)" inputMode="numeric" maxLength={16} value={r.unit} set={(v) => change(r.g.variantId, { unit: v })} />
                  <Ib name="حذف ردیف" i="x" onClick={() => setRows((cur) => cur.filter((x) => x !== r))} />
                </li>
              ))}
            </ul>
          )}
          <div className="g3">
            <Sel label="روش پرداخت" value={method} set={(v) => setMethod(v as 'CASH' | 'CARD_TERMINAL')} options={METHODS} />
            <Inp label="تخفیف کل (تومان)" inputMode="numeric" maxLength={16} value={discount} set={setDiscount} />
            <Inp label="یادداشت (اختیاری)" maxLength={300} value={note} set={setNote} />
          </div>
          {rows.length > 0 && net !== null && net > 0n && <div className="kv tot2"><b>مبلغ قابل دریافت</b><b><Money irr={String(net)} /></b></div>}
        </fieldset>
        <Err>{work.text && (book.open ? UNCLEAR : work.text)}</Err>
        <div className="row wrap"><Btn type="submit" k="p" busy={work.busy} disabled={!!bad}>{book.open ? 'بررسی دوباره' : 'ثبت فروش'}</Btn>{bad && <span className="mu sm">{bad}</span>}</div>
      </form>
    )}
    <h2 style={{ marginTop: 20 }}>تاریخچه‌ی فروش حضوری</h2>
    {!l ? list.error ? <Failed error={list.error} retry={() => void list.reload()} /> : <Loading /> : l.items.length ? (
      <>
        <div className={`card flat ${list.loading ? 'stale' : ''}`}>
          <table className="tb li orders">
            <thead><tr><th>شماره</th><th>زمان</th><th>کالا</th><th>روش</th><th>مبلغ</th><th>ثبت‌کننده</th><th>وضعیت</th><th><span className="sr">کارها</span></th></tr></thead>
            <tbody>
              {l.items.map((s) => (
                <tr key={s.id} className={s.status === 'CANCELLED' ? 'gone' : ''}>
                  <td className="nw"><b>{s.number}</b></td>
                  <td className="mu nw">{momentOf(s.placedAt)}</td>
                  <td className="nw">{fa(s.count)} عدد</td>
                  <td className="nw">{s.method === 'CASH' ? 'نقد' : 'کارت‌خوان'}</td>
                  <td><Money irr={s.totalIrr} /></td>
                  <td className="mu">{s.recordedByName}</td>
                  <td>{s.status === 'CANCELLED' ? <Tag k="mute">لغوشده</Tag> : <Tag k="ok">ثبت‌شده</Tag>}</td>
                  <td>{s.status !== 'CANCELLED' && can('orders.cancel') && <Ib name="لغو فروش" i="x" onClick={() => setVoiding(s)} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager page={page} size={PER} total={l.total} set={setPage} />
      </>
    ) : <div className="card"><Empty i="bag" title="هنوز فروش حضوری ثبت نشده است" /></div>}
    {voiding && <VoidModal sale={voiding} close={() => { setVoiding(null); void list.reload() }} />}
  </>
}

function VoidModal({ sale, close }: { sale: SaleRow; close: () => void }) {
  const [reason, setReason] = useState('')
  const work = useWork()
  return (
    <Modal danger title={`لغو فروش ${sale.number}`} yes="لغو شود" busy={work.busy} off={reason.trim().length < 3} error={work.text} close={close} save={() => work.run(() => api(`/admin/in-store-sales/${sale.id}/void`, { method: 'POST', body: { reason: reason.trim(), version: sale.version } }), 'فروش لغو شد و کالا به انبار برگشت').then((ok) => { if (ok) close() })}>
      <p>کالاهای مرجوع‌نشده‌ی این فروش به موجودی انبار برگردانده می‌شوند و سابقه‌ی مالی آن در تاریخچه می‌ماند.</p>
      <Area label="دلیل لغو" rows={2} maxLength={300} value={reason} set={setReason} />
    </Modal>
  )
}
