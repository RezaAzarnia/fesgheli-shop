import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { dg, fa, latin, momentOf } from '../lib/format'
import { localPhone, STATES, WAY } from '../lib/orders'
import type { OrderPage, OrderState } from '../lib/types'
import { useApi, useLater } from '../lib/use'
import { useTitle } from '../ui/guard'
import { Btn, Empty, Failed, Head, Icon, Loading, Money, Note, Pager, Search, Tabs, Tag } from '../ui/parts'

const PER = 25, REST = ['PAYMENT_REVIEW', 'PENDING_PAYMENT', 'CANCELLED', 'EXPIRED'] as const, OWED = 'OWED', LOOK = { PAID: 'new', PROCESSING: 'packing', SHIPPED: 'shipped', DELIVERED: 'delivered' }
type View = OrderState | typeof OWED
/** One list by stage. A search looks through all stages; its text may be a name or a phone and stays out of the address. */
export default function Orders() {
  useTitle('سفارش‌ها')
  const [at, setAt] = useSearchParams(), said = at.get('stage') ?? '', view: View = said === OWED || said in STATES ? said as View : 'PAID', [text, setText] = useState(''), q = useLater(latin(text).trim()), [page, setPage] = useState(1)
  const ask: Record<string, string> = q ? { q } : view === OWED ? { owed: 'true' } : { status: view }, list = useApi<OrderPage>(`/admin/orders?${new URLSearchParams({ pageSize: String(PER), page: String(page), ...ask })}`), owed = useApi<OrderPage>('/admin/orders?owed=true&pageSize=1')
  const go = (v: View) => { setText(''); setPage(1); setAt(v === 'PAID' ? {} : { stage: v }, { replace: true }) }, counts = (list.data ?? owed.data)?.counts, n = (s: OrderState) => counts?.find((c) => c.status === s)?.count ?? 0, wait = n('PAYMENT_REVIEW'), now = q ? '' : view
  return <><Head title="سفارش‌ها" />
    {wait > 0 && view !== 'PAYMENT_REVIEW' && <div className="gap"><Note i="warn" k="w">پرداخت {fa(wait)} سفارش روشن نیست و باید کسی تصمیم بگیرد.<Btn k="s" onClick={() => go('PAYMENT_REVIEW')}>دیدن</Btn></Note></div>}
    <div className="flowtabs" role="group" aria-label="مرحله‌ی سفارش">{WAY.map((s) => <button type="button" key={s} className={`${LOOK[s]} ${now === s ? 'on' : ''}`} aria-pressed={now === s} onClick={() => go(s)}><b>{counts ? fa(n(s)) : '…'}</b><span>{STATES[s][1]}</span></button>)}</div>
    <div className="tool glass"><Search value={text} set={(v) => { setText(v); setPage(1) }} label="جست‌وجو در همه‌ی سفارش‌ها" placeholder="شماره‌ی سفارش، گیرنده یا تلفن" /><Tabs label="سفارش‌های دیگر" value={now} set={(v) => { if (v) go(v) }} list={[...REST.map((s) => [s, STATES[s][1], n(s)] as const), [OWED, 'پول بدهکار به مشتری', owed.data?.total ?? 0]]} /></div>
    {list.error && !list.data ? <Failed error={list.error} retry={() => void list.reload()} /> : !list.data ? <Loading /> : list.data.items.length ? <><div className={`card flat ${list.loading ? 'stale' : ''}`}><table className="tb li orders"><thead><tr><th>سفارش</th><th>گیرنده</th><th>زمان</th><th>کالا</th><th>مبلغ</th><th>وضعیت</th></tr></thead><tbody>{list.data.items.map((o) => <tr key={o.id}>
      <td><Link className="link nw" to={`/orders/${o.id}`}>{dg(o.number)}</Link></td><td className="f"><b>{o.recipient}</b> <small className="mu">{o.city}، <span className="ltr">{dg(localPhone(o.phone))}</span></small></td><td className="mu nw">{momentOf(o.placedAt)}</td><td className="nw">{fa(o.count)} عدد</td><td><Money irr={o.totalIrr} /></td><td><Tag k={STATES[o.status][0]}>{STATES[o.status][1]}</Tag>{o.refundDueIrr !== '0' && <small className="owe c-bad">بدهی <Money irr={o.refundDueIrr} /></small>}</td></tr>)}</tbody></table></div><Pager page={page} size={PER} total={list.data.total} set={setPage} /></>
      : <div className="card"><Empty i="bag" title={q ? 'سفارشی پیدا نشد' : counts?.length ? 'سفارشی در این بخش نیست' : 'هنوز سفارشی ثبت نشده است'}>{q ? 'شماره‌ی سفارش یا نام دیگری بنویسید.' : 'سفارش‌هایی که مشتری در فروشگاه ثبت کند این‌جا می‌آید.'}</Empty></div>}
    {list.error && list.data && <p className="err" role="alert"><Icon n="warn" s={15} /> این فهرست تازه نشد و شاید قدیمی باشد.</p>}</>
}
