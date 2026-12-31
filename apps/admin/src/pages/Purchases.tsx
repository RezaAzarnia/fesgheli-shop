import { useState } from 'react'
import { Link } from 'react-router'
import { api } from '../lib/api'
import { dg, fa, momentOf } from '../lib/format'
import { shortDay } from '../lib/jalali'
import { useSession } from '../lib/session'
import type { Purchase, PurchasePage } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { useTitle } from '../ui/guard'
import { Drawer, Modal } from '../ui/layers'
import { Area, Btn, Empty, Failed, Go, Head, Loading, Money, Note, Pager, Tag } from '../ui/parts'

const PER = 25
export default function Purchases() {
  useTitle('خرید کالا')
  const [page, setPage] = useState(1), list = useApi<PurchasePage>(`/admin/purchases?pageSize=${PER}&page=${page}`), [open, setOpen] = useState<string | null>(null), l = list.data, money = l?.items.some((p) => p.totalIrr !== undefined), add = <Go to="/purchases/new" k="p" i="plus">خرید تازه</Go>
  return <><Head title="خرید کالا" text="هر خرید، موجودی انبار و میانگین قیمت خرید را خودش درست می‌کند.">{!!l?.total && add}</Head>
    {!l ? list.error ? <Failed error={list.error} retry={() => void list.reload()} /> : <Loading /> : l.items.length ? <><div className={`card flat ${list.loading ? 'stale' : ''}`}><table className="tb li orders"><thead><tr><th>خرید</th><th>تأمین‌کننده</th><th>روز</th><th>کالا</th>{money && <th>مبلغ</th>}<th>وضعیت</th></tr></thead><tbody>{l.items.map((p) => <tr key={p.id}>
      <td><button type="button" className="link nw" onClick={() => setOpen(p.id)}>{dg(p.number)}</button></td><td className="f">{p.supplierName ? <b>{p.supplierName}</b> : <span className="mu">نوشته نشده</span>}{p.invoiceNo && <small className="mu"> فاکتور {dg(p.invoiceNo)}</small>}</td><td className="mu nw">{shortDay(p.boughtOn)}</td><td className="nw">{fa(p.count)} عدد</td>
      {money && <td>{p.totalIrr ? <Money irr={p.totalIrr} /> : <span className="mu">بدون قیمت</span>}</td>}<td>{p.voided ? <Tag k="mute">لغوشده</Tag> : <Tag k="ok">ثبت‌شده</Tag>}</td></tr>)}</tbody></table></div><Pager page={page} size={PER} total={l.total} set={setPage} /></>
      : <div className="card"><Empty i="receipt" title="هنوز خریدی ثبت نشده است" act={add}>وقتی جنس رسید، آن را این‌جا ثبت کنید.</Empty></div>}
    {open && <Details id={open} close={() => setOpen(null)} changed={list.reload} />}</>
}
function Details({ id, close, changed }: { id: string; close: () => void; changed: () => Promise<void> }) {
  const { can } = useSession(), page = useApi<Purchase>(`/admin/purchases/${id}`), [ask, setAsk] = useState(false), [reason, setReason] = useState(''), work = useWork(), p = page.data
  const may = p && !p.voided && (!p.priced || can('costs.write'))
  const undo = () => work.run(async () => { page.set(await api<Purchase>(`/admin/purchases/${id}/void`, { method: 'POST', body: { reason: reason.trim() } })); setAsk(false); void changed() }, 'خرید لغو شد')
  return <><Drawer title={p ? `خرید ${dg(p.number)}` : 'خرید'} close={close} foot={<><Btn onClick={close}>بستن</Btn>{may && <Btn k="t" onClick={() => { work.clear(); setAsk(true) }}>لغو این خرید</Btn>}</>}>{!p ? page.error ? <Failed error={page.error} retry={() => void page.reload()} /> : <Loading /> : <div className="stack16">
    {p.voided && <Note i="warn" k="w">این خرید در {momentOf(p.voidedAt!)} به دست {p.voidedBy} لغو شد: {p.voidReason}</Note>}
    <section className="card"><div className="kv"><span>روز خرید</span><b>{shortDay(p.boughtOn)}</b></div><div className="kv"><span>تأمین‌کننده</span><span>{p.supplierName ?? 'نوشته نشده'}</span></div>{p.invoiceNo && <div className="kv"><span>شماره‌ی فاکتور</span><span>{dg(p.invoiceNo)}</span></div>}<div className="kv"><span>ثبت</span><span>{p.staffName}، {momentOf(p.createdAt)}</span></div>{p.note && <Note>{p.note}</Note>}</section>
    <section className="card"><h2>کالاها</h2><ul className="oi">{p.items.map((i) => <li className="row" key={i.variantId}><div className="grow cut"><Link className="link" to={`/products/${i.productId}`}>{i.productName}</Link><small className="mu blk">{i.colorName}، {i.sizeLabel}، {fa(i.qty)} عدد</small></div>{i.unitIrr && <span className="end"><Money irr={i.unitIrr} />{i.landedIrr !== i.unitIrr && <small className="mu blk">با هزینه‌ها <Money irr={i.landedIrr!} /></small>}</span>}</li>)}</ul>
      {p.extraIrr && p.extraIrr !== '0' && <div className="kv"><span>حمل و هزینه‌های دیگر</span><Money irr={p.extraIrr} /></div>}{p.totalIrr && <div className="kv tot2"><b>جمع</b><b><Money irr={p.totalIrr} /></b></div>}</section></div>}</Drawer>
    {ask && <Modal danger title="لغو خرید" yes="خرید لغو شود" busy={work.busy} off={reason.trim().length < 3} error={work.error?.code === 'NOT_ENOUGH_STOCK' ? 'بخشی از این کالاها فروخته یا رزرو شده است، پس کل خرید لغو نمی‌شود. موجودی را در صفحه‌ی «موجودی» اصلاح کنید.' : work.text} close={() => setAsk(false)} save={() => undo().then(() => {})}><p>همه‌ی کالاهای این خرید از موجودی کم می‌شود و قیمت خرید به حساب پیش از آن برمی‌گردد.</p><Area label="دلیل" maxLength={300} rows={2} value={reason} set={setReason} /></Modal>}</>
}
