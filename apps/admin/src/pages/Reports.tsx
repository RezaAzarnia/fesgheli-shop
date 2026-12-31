import { useState } from 'react'
import { apiFile } from '../lib/api'
import { dg, fa } from '../lib/format'
import { jalali, monthOf, MONTHS, shortDay, todayIso } from '../lib/jalali'
import { useSession } from '../lib/session'
import type { SalesReport } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { useTitle } from '../ui/guard'
import { Btn, Empty, Failed, Head, Loading, Money, Note, Sel } from '../ui/parts'

const now = jalali(todayIso())
const YEARS = Array.from({ length: Math.max(1, now.y - 1403) }, (_, i) => dg(now.y - i))

export default function Reports() {
  useTitle('گزارش‌های مالی و فروش')
  const { can } = useSession()
  const [y, setY] = useState(dg(now.y))
  const [m, setM] = useState(String(now.m))
  const year = now.y - YEARS.indexOf(y)
  const span = m ? monthOf(year, Number(m)) : { from: monthOf(year, 1).from, to: monthOf(year, 12).to }
  const q = new URLSearchParams(span).toString()
  const report = useApi<SalesReport>(`/admin/reports/sales?${q}`)
  const work = useWork()
  const r = report.data
  const exportExcel = () => work.run(async () => {
    const blob = await apiFile(`/admin/reports/sales/export?${q}`)
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `fesgheli-report-${span.from}-${span.to}.xlsx`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }, 'فایل اکسل گزارش ساخته شد')

  return <>
    <Head title="گزارش‌های مالی و فروش" text="مبالغ بر اساس داده‌ی واقعی، روزهای تقویم شمسی (تهران) و بهای تمام‌شده‌ی منجمدشده‌ی لحظه‌ی فروش محاسبه می‌شوند.">
      {can('reports.export') && <Btn k="s" i="download" busy={work.busy} onClick={() => void exportExcel()}>خروجی Excel</Btn>}
    </Head>
    <div className="tool glass">
      <Sel label="سال" value={y} set={setY} options={YEARS.map((x) => [x, x] as const)} />
      <Sel label="ماه" value={m} set={setM} empty="همه‌ی سال" options={MONTHS.map((n, i) => [String(i + 1), n] as const)} />
    </div>
    {!r ? report.error ? <Failed error={report.error} retry={() => void report.reload()} /> : <Loading /> : (
      <div className="stack16">
        <div className="g3">
          <div className="card"><small className="mu">فروش خالص</small><div style={{ fontSize: 22, fontWeight: 700, marginTop: 6 }}><Money irr={r.netSalesIrr} /></div><small className="mu">{fa(r.orders)} سفارش • {fa(r.pieces)} کالا</small></div>
          <div className="card"><small className="mu">هزینه‌ها</small><div style={{ fontSize: 22, fontWeight: 700, marginTop: 6 }}><Money irr={r.expensesIrr} /></div><small className="mu">تخفیف‌ها: <Money irr={r.discountsIrr} /></small></div>
          {r.netProfitIrr != null
            ? <div className="card"><small className="mu">سود پس از هزینه‌ها</small><div style={{ fontSize: 22, fontWeight: 700, marginTop: 6 }}><Money irr={r.netProfitIrr} /></div><small className="mu">سود ناخالص: <Money irr={r.grossProfitIrr ?? '0'} /></small></div>
            : <div className="card"><small className="mu">ارسال و مرجوعی</small><div style={{ fontSize: 18, fontWeight: 600, marginTop: 6 }}>ارسال: <Money irr={r.shippingIrr} /></div><small className="mu">مرجوعی: <Money irr={r.refundsIrr} /></small></div>}
        </div>
        {!!r.unknownCostLines && <Note i="warn" k="w">{fa(r.unknownCostLines)} ردیف سفارش در این بازه بدون قیمت خرید ثبت شده‌اند؛ این موارد در گزارش صفر در نظر گرفته نشده‌اند.</Note>}
        <div className="duo">
          <section className="card">
            <h2>فروش اینترنتی و حضوری</h2>
            <div className="kv"><span>اینترنتی ({fa(r.online.orders)} سفارش)</span><b><Money irr={r.online.netSalesIrr} /></b></div>
            <div className="kv"><span>حضوری ({fa(r.inStore.orders)} سفارش)</span><b><Money irr={r.inStore.netSalesIrr} /></b></div>
            <div className="kv"><span>هزینه‌ی ارسال (جدا از کالا)</span><Money irr={r.shippingIrr} /></div>
            <div className="kv"><span>بازپرداخت و مرجوعی</span><Money irr={r.refundsIrr} /></div>
            {r.cogsIrr != null && <div className="kv"><span>بهای تمام‌شده‌ی کالا</span><Money irr={r.cogsIrr} /></div>}
          </section>
          <section className="card">
            <h2>فروش روزانه</h2>
            {r.byDay.length ? (
              <ul className="oi">{r.byDay.map((d) => <li key={d.day} className="kv"><span>{shortDay(d.day)} ({fa(d.orders)} سفارش)</span><b><Money irr={d.netSalesIrr} /></b></li>)}</ul>
            ) : <Empty i="chart" title="در این بازه فروشی ثبت نشده است" />}
          </section>
        </div>
        <section className="card flat">
          <h2 style={{ padding: '14px 16px 0' }}>محصولات پرفروش</h2>
          {r.bestSellers.length ? (
            <table className="tb li orders">
              <thead><tr><th>محصول</th><th>رنگ و سایز</th><th>تعداد فروش</th><th>فروش</th></tr></thead>
              <tbody>{r.bestSellers.map((b) => <tr key={b.variantId}><td><b>{b.productName}</b><small className="mu blk ltr">{b.sku}</small></td><td className="mu">{b.colorName}، {b.sizeLabel}</td><td className="nw">{fa(b.pieces)} عدد</td><td><Money irr={b.revenueIrr} /></td></tr>)}</tbody>
            </table>
          ) : <div style={{ padding: 16 }}><Empty i="box" title="داده‌ای برای نمایش وجود ندارد" /></div>}
        </section>
      </div>
    )}
  </>
}
