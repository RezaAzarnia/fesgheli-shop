import { useState } from 'react'
import { fa, momentOf } from '../lib/format'
import { REASONS } from '../lib/messages'
import type { Movement, Page } from '../lib/types'
import { useApi } from '../lib/use'
import { useTitle } from '../ui/guard'
import { Empty, Failed, Go, Head, Loading, Pager, Tabs } from '../ui/parts'

const PER = 50, KINDS = ['INITIAL', 'RECEIPT', 'SALE', 'RETURN', 'ADJUSTMENT', 'DAMAGE', 'COUNT']
export default function Moves() {
  useTitle('گردش کالا')
  const [why, setWhy] = useState(''), [page, setPage] = useState(1), list = useApi<Page<Movement>>(`/admin/inventory/movements?pageSize=${PER}&page=${page}${why ? `&reason=${why}` : ''}`)
  return <><Head title="گردش کالا" text="هر کم و زیاد شدن کالا، با دلیل و مانده. هیچ سطری پاک یا ویرایش نمی‌شود."><Go to="/stock" k="p" i="box">موجودی</Go></Head>
    <div className="tool glass"><Tabs label="دلیل" value={why} set={(k) => { setWhy(k); setPage(1) }} list={[['', 'همه'], ...KINDS.map((k) => [k, REASONS[k]!] as const)]} /></div>
    {list.error && !list.data ? <Failed error={list.error} retry={() => void list.reload()} /> : !list.data ? <Loading /> : list.data.items.length ? <><div className={`card flat ${list.loading ? 'stale' : ''}`}><table className="tb li mv"><thead><tr><th>تغییر</th><th>کالا</th><th>دلیل</th><th>مانده</th><th>ثبت‌کننده</th><th>زمان</th></tr></thead><tbody>{list.data.items.map((m) => <tr key={m.id}><td><span className={`df ${m.delta < 0 ? 'm' : 'a'}`}>{m.delta < 0 ? '−' : m.delta ? '+' : ''}{fa(Math.abs(m.delta))}</span></td><td className="f"><b className="cut" style={{ display: 'block' }}>{m.productName}</b><small className="mu ltr">{m.sku}</small></td><td className="w">{REASONS[m.reason] ?? m.reason}{m.note && <small className="mu">، {m.note}</small>}</td><td data-l="مانده">{fa(m.balanceAfter)}</td><td className="mu hide">{m.staffName ?? 'سیستم'}</td><td className="mu nw">{momentOf(m.createdAt)}</td></tr>)}</tbody></table></div><Pager page={page} size={PER} total={list.data.total} set={(n) => { setPage(n); scrollTo(0, 0) }} /></> : <div className="card"><Empty i="swap" title="حرکتی ثبت نشده است" /></div>}</>
}
