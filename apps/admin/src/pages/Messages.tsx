import { useState } from 'react'
import { api } from '../lib/api'
import { momentOf } from '../lib/format'
import type { SmsOverview, SmsTemplate } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { useTitle } from '../ui/guard'
import { Area, Btn, Empty, Failed, Head, Loading, Note, Tag, Tog } from '../ui/parts'

const EVENT_NAMES: Record<SmsTemplate['event'], string> = {
  ORDER_PAID: 'تأیید پرداخت سفارش',
  ORDER_SHIPPED: 'ارسال سفارش',
  ORDER_CANCELLED: 'لغو سفارش',
  RETURN_APPROVED: 'تأیید مرجوعی',
}

export default function Messages() {
  useTitle('اطلاع‌رسانی پیامکی')
  const data = useApi<SmsOverview>('/admin/sms')
  const d = data.data
  if (!d) return data.error ? <Failed error={data.error} retry={() => void data.reload()} /> : <Loading />
  const realOff = d.provider === 'none' || d.provider === 'sandbox'

  return <>
    <Head title="اطلاع‌رسانی پیامکی" text="تنظیم متن پیامک‌های وضعیت سفارش و مشاهده‌ی گزارش ارسال. از هر رویداد برای هر سفارش فقط یک پیامک ثبت می‌شود." />
    {realOff && <Note i="lock" k="w">سرویس پیامک واقعی فعلاً غیرفعال است (وضعیت سرور: <b className="ltr">{d.provider}</b>). تا زمان دریافت اطلاعات سرویس‌دهنده و تأیید مالک، هیچ پیامک واقعی ارسال نمی‌شود.</Note>}
    <div className="stack16" style={{ marginTop: 16 }}>
      {d.templates.map((t) => <TemplateCard key={t.event} t={t} saved={() => void data.reload()} />)}
      <section className="card flat">
        <h2 style={{ padding: '14px 16px 0' }}>سابقه‌ی ارسال</h2>
        {d.logs.length ? (
          <table className="tb li orders">
            <thead><tr><th>سفارش</th><th>رویداد</th><th>متن</th><th>وضعیت</th><th>زمان</th></tr></thead>
            <tbody>
              {d.logs.map((l) => (
                <tr key={l.id}>
                  <td className="nw"><b>{l.orderNumber}</b></td>
                  <td className="nw">{EVENT_NAMES[l.event]}</td>
                  <td className="f"><small>{l.body}</small></td>
                  <td><Tag k={l.status === 'SENT' ? 'ok' : l.status === 'FAILED' ? 'bad' : 'mute'}>{l.status}</Tag></td>
                  <td className="mu nw">{momentOf(l.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div style={{ padding: 16 }}><Empty i="bell" title="هنوز پیامک سفارشی ثبت نشده است" /></div>}
      </section>
    </div>
  </>
}

function TemplateCard({ t, saved }: { t: SmsTemplate; saved: () => void }) {
  const [body, setBody] = useState(t.body)
  const [isActive, setIsActive] = useState(t.isActive)
  const work = useWork()
  const dirty = body !== t.body || isActive !== t.isActive
  const save = () => work.run(async () => {
    await api(`/admin/sms/templates/${t.event}`, { method: 'PUT', body: { body: body.trim(), isActive, version: t.version } })
    saved()
  }, 'قالب پیامک ذخیره شد')

  return (
    <section className="card stack16">
      <div className="fpart"><h2>{EVENT_NAMES[t.event]}</h2><Tog on={isActive} set={setIsActive}>فعال</Tog></div>
      <Area label="متن پیامک" hint="متغیرهای مجاز: {number} و {tracking}" rows={2} maxLength={300} value={body} set={setBody} />
      <div className="row"><Btn k="p" busy={work.busy} disabled={!dirty || body.trim().length < 5} onClick={() => void save()}>ذخیره‌ی قالب</Btn>{work.text && <span className="err">{work.text}</span>}</div>
    </section>
  )
}
