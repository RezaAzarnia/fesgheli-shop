import { useState } from 'react'
import { dg, fa, momentOf } from '../lib/format'
import type { CustomerPage } from '../lib/types'
import { useApi, useLater } from '../lib/use'
import { useTitle } from '../ui/guard'
import { Empty, Failed, Head, Loading, Money, Pager, Search, Tag } from '../ui/parts'

const PER = 25

export default function Customers() {
  useTitle('مشتریان')
  const [text, setText] = useState('')
  const [page, setPage] = useState(1)
  const q = useLater(text.trim())
  const params = new URLSearchParams({ pageSize: String(PER), page: String(page), ...(q ? { q } : {}) })
  const list = useApi<CustomerPage>(`/admin/customers?${params}`)
  const l = list.data

  return <>
    <Head title="مشتریان" text="فهرست مشتریان و سابقه‌ی خرید آن‌ها. شماره‌ی کامل فقط برای دارندگان مجوز اطلاعات شخصی نمایش داده می‌شود." />
    <div className="tool glass"><Search label="جست‌وجوی مشتری" placeholder="نام یا شماره موبایل" value={text} set={(v) => { setText(v); setPage(1) }} /></div>
    {!l ? list.error ? <Failed error={list.error} retry={() => void list.reload()} /> : <Loading /> : l.items.length ? (
      <>
        <div className={`card flat ${list.loading ? 'stale' : ''}`}>
          <table className="tb li orders">
            <thead><tr><th>مشتری</th><th>شماره</th><th>سفارش‌ها</th><th>جمع خرید</th><th>عضویت</th><th>وضعیت</th></tr></thead>
            <tbody>
              {l.items.map((c) => (
                <tr key={c.id}>
                  <td><b>{c.fullName ?? 'بدون نام'}</b></td>
                  <td className="ltr nw">{dg(c.phone)}</td>
                  <td className="nw">{fa(c.orderCount)} سفارش</td>
                  <td><Money irr={c.totalSpentIrr} /></td>
                  <td className="mu nw">{momentOf(c.createdAt)}</td>
                  <td>{c.status === 'ACTIVE' ? <Tag k="ok">فعال</Tag> : <Tag k="mute">مسدود</Tag>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager page={page} size={PER} total={l.total} set={setPage} />
      </>
    ) : <div className="card"><Empty i="users" title="مشتری‌ای پیدا نشد" /></div>}
  </>
}
