import { useState } from 'react'
import { api } from '../lib/api'
import { fa, momentOf, tomanToIrr, whole } from '../lib/format'
import { UNCLEAR, useBooking } from '../lib/once'
import { useSession } from '../lib/session'
import type { Goods, ReturnPage, ReturnRow } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { useTitle } from '../ui/guard'
import { Modal } from '../ui/layers'
import { Area, Btn, Empty, Failed, Head, Ib, Inp, Loading, Money, Pager, Sel, Tag } from '../ui/parts'
import { GoodsPicker } from './goods-picker'

const PER = 25
const STATUS = { PENDING: ['warn', 'در انتظار بررسی'], APPROVED: ['ok', 'تأییدشده'], REJECTED: ['mute', 'ردشده'] } as const
const REFUND_METHODS = [['CARD_TO_CARD', 'کارت‌به‌کارت'], ['CASH', 'نقد'], ['GATEWAY', 'درگاه'], ['EXCHANGE', 'تعویض']] as const

export default function Returns() {
  useTitle('مرجوعی و بازپرداخت')
  const { can } = useSession()
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [deciding, setDeciding] = useState<{ row: ReturnRow; decision: 'APPROVED' | 'REJECTED' } | null>(null)
  const [exchanging, setExchanging] = useState<ReturnRow | null>(null)
  const [refunding, setRefunding] = useState<ReturnRow | null>(null)
  const list = useApi<ReturnPage>(`/admin/returns?pageSize=${PER}&page=${page}${status ? `&status=${status}` : ''}`)
  const l = list.data

  return <>
    <Head title="مرجوعی و بازپرداخت" text="تأیید مرجوعی، برگشت کالاهای سالم به موجودی انبار و ثبت بازپرداخت واقعی به مشتری." />
    <div className="tool glass">
      <Sel label="وضعیت" value={status} set={(v) => { setStatus(v); setPage(1) }} empty="همه" options={[['PENDING', 'در انتظار'], ['APPROVED', 'تأییدشده'], ['REJECTED', 'ردشده']]} />
    </div>
    {!l ? list.error ? <Failed error={list.error} retry={() => void list.reload()} /> : <Loading /> : l.items.length ? (
      <>
        <div className={`card flat ${list.loading ? 'stale' : ''}`}>
          <table className="tb li orders">
            <thead><tr><th>شماره</th><th>سفارش</th><th>علت</th><th>مبلغ بازگشتی</th><th>وضعیت</th><th>زمان</th><th><span className="sr">کارها</span></th></tr></thead>
            <tbody>
              {l.items.map((r) => (
                <tr key={r.id}>
                  <td className="nw"><b>{r.number}</b></td>
                  <td className="nw">{r.orderNumber}</td>
                  <td className="f">{r.reason}<small className="mu blk">{r.items.map((i) => `${i.productName} (${fa(i.qty)}${i.sellable ? '' : ' آسیب‌دیده'})`).join('، ')}</small></td>
                  <td><Money irr={r.refundIrr} /></td>
                  <td><Tag k={STATUS[r.status][0]}>{STATUS[r.status][1]}</Tag></td>
                  <td className="mu nw">{momentOf(r.createdAt)}</td>
                  <td className="nw">
                    {r.status === 'PENDING' && (
                      <div className="row">
                        <Btn k="s" onClick={() => setDeciding({ row: r, decision: 'APPROVED' })}>تأیید</Btn>
                        {can('orders.create') && <Btn k="s soft" onClick={() => setExchanging(r)}>تعویض</Btn>}
                        <Btn k="t" onClick={() => setDeciding({ row: r, decision: 'REJECTED' })}>رد</Btn>
                      </div>
                    )}
                    {r.status === 'APPROVED' && can('refunds.approve') && r.refundIrr !== '0' && (
                      <Btn k="s" onClick={() => setRefunding(r)}>ثبت بازپرداخت</Btn>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager page={page} size={PER} total={l.total} set={setPage} />
      </>
    ) : <div className="card"><Empty i="box" title="درخواست مرجوعی ثبت نشده است" /></div>}
    {deciding && <DecideModal {...deciding} close={() => { setDeciding(null); void list.reload() }} />}
    {exchanging && <ExchangeModal row={exchanging} close={() => { setExchanging(null); void list.reload() }} />}
    {refunding && <RefundModal row={refunding} close={() => { setRefunding(null); void list.reload() }} />}
  </>
}

function ExchangeModal({ row, close }: { row: ReturnRow; close: () => void }) {
  const [items, setItems] = useState<{ g: Goods; qty: string }[]>([])
  const [method, setMethod] = useState<'CASH' | 'CARD_TERMINAL'>('CARD_TERMINAL')
  const [note, setNote] = useState('')
  const work = useWork()
  const book = useBooking(`/admin/returns/${row.id}/exchange`)
  const bad = !items.length || items.some((x) => !whole(x.qty))
  const save = () => work.run(() => book.send({ method, note: note.trim() || null, items: items.map((x) => ({ variantId: x.g.variantId, qty: whole(x.qty) })) }), 'تعویض در یک مرحله ثبت شد').then((ok) => { if (ok) close() })
  return (
    <Modal title={`تعویض مرجوعی ${row.number}`} yes={book.open ? 'بررسی دوباره' : 'ثبت تعویض'} busy={work.busy} off={bad} error={work.text && (book.open ? UNCLEAR : work.text)} close={close} save={save}>
      <fieldset className="plainset" disabled={book.open}>
        <p className="mu sm">اعتبار این مرجوعی: <Money irr={row.refundIrr} /> — کالای جایگزین را انتخاب کنید تا مرجوعی تأیید و سفارش تعویضی هم‌زمان ثبت شوند.</p>
        <GoodsPicker sale price chosen={new Set(items.map((x) => x.g.variantId))} add={(g) => setItems((cur) => [...cur, { g, qty: '۱' }])} />
        {items.length > 0 && (
          <ul className="lines">
            {items.map((x) => (
              <li key={x.g.variantId}>
                <div className="cut"><b>{x.g.productName}</b><small className="mu blk">{x.g.colorName}، {x.g.sizeLabel}</small></div>
                <Inp label="تعداد" inputMode="numeric" maxLength={5} value={x.qty} set={(v) => setItems((cur) => cur.map((r) => r.g.variantId === x.g.variantId ? { ...r, qty: v } : r))} />
                <Ib name="حذف" i="x" onClick={() => setItems((cur) => cur.filter((r) => r !== x))} />
              </li>
            ))}
          </ul>
        )}
        <div className="g2">
          <Sel label="روش پرداخت مابه‌التفاوت" value={method} set={(v) => setMethod(v as typeof method)} options={[['CARD_TERMINAL', 'کارت‌خوان'], ['CASH', 'نقد']]} />
          <Inp label="یادداشت (اختیاری)" maxLength={300} value={note} set={setNote} />
        </div>
      </fieldset>
    </Modal>
  )
}

function DecideModal({ row, decision, close }: { row: ReturnRow; decision: 'APPROVED' | 'REJECTED'; close: () => void }) {
  const [note, setNote] = useState('')
  const work = useWork()
  const ok = decision === 'APPROVED'
  return (
    <Modal danger={!ok} title={`${ok ? 'تأیید' : 'رد'} مرجوعی ${row.number}`} yes={ok ? 'تأیید شود' : 'رد شود'} busy={work.busy} error={work.text} close={close} save={() => work.run(() => api(`/admin/returns/${row.id}/decide`, { method: 'POST', body: { decision, note: note.trim() || null } }), ok ? 'مرجوعی تأیید شد' : 'مرجوعی رد شد').then((done) => { if (done) close() })}>
      <p>{ok ? 'کالاهای سالم به موجودی برمی‌گردند و مبلغ بازگشتی به بدهی سفارش اضافه می‌شود.' : 'این درخواست بدون تغییر موجودی و بدهی بسته می‌شود.'}</p>
      <Area label="توضیح (اختیاری)" rows={2} maxLength={300} value={note} set={setNote} />
    </Modal>
  )
}

function RefundModal({ row, close }: { row: ReturnRow; close: () => void }) {
  const [amount, setAmount] = useState(String(BigInt(row.refundIrr) / 10n))
  const [method, setMethod] = useState<'CARD_TO_CARD' | 'CASH' | 'GATEWAY' | 'EXCHANGE'>('CARD_TO_CARD')
  const [reference, setReference] = useState('')
  const [note, setNote] = useState('')
  const work = useWork()
  const book = useBooking('/admin/refunds')
  const irr = tomanToIrr(amount)
  const save = () => work.run(() => book.send({ orderId: row.orderId, returnId: row.id, amountIrr: irr, method, reference: reference.trim() || null, note: note.trim() || null }), 'بازپرداخت ثبت شد').then((done) => { if (done) close() })
  return (
    <Modal title={`ثبت بازپرداخت ${row.number}`} yes={book.open ? 'بررسی دوباره' : 'ثبت بازپرداخت'} busy={work.busy} off={!irr || irr === '0'} error={work.text && (book.open ? UNCLEAR : work.text)} close={close} save={save}>
      <fieldset className="plainset" disabled={book.open}>
        <div className="g2">
          <Inp label="مبلغ (تومان)" inputMode="numeric" maxLength={16} value={amount} set={setAmount} />
          <Sel label="روش پرداخت" value={method} set={(v) => setMethod(v as typeof method)} options={REFUND_METHODS} />
        </div>
        <Inp label="شماره پیگیری (اختیاری)" dir="ltr" maxLength={100} value={reference} set={setReference} />
        <Area label="یادداشت (اختیاری)" rows={2} maxLength={300} value={note} set={setNote} />
      </fieldset>
    </Modal>
  )
}
