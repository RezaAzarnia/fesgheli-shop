import { useState } from 'react'
import { api } from '../lib/api'
import { momentOf } from '../lib/format'
import { useSession } from '../lib/session'
import type { AuditEntry, Staff } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { Drawer } from '../ui/layers'
import { useTitle } from '../ui/guard'
import { Btn, Empty, Failed, Head, Loading, Sel, Tag } from '../ui/parts'
import { actName as say } from '../lib/audit-names'
import { Trouble } from './shared'

type Log = { items: AuditEntry[]; nextCursor: string | null }
export default function Audit() {
  useTitle('سابقه‌ی کارها')
  const { me, can } = useSession(), staff = useApi<Staff[]>(can('staff.manage') ? '/admin/staff' : null), [who, setWho] = useState(''), path = `/admin/audit?limit=50${who ? `&staffId=${who}` : ''}`, first = useApi<Log>(path), [more, setMore] = useState<{ path: string; items: AuditEntry[]; next: string | null } | null>(null), [open, setOpen] = useState<AuditEntry | null>(null), work = useWork()
  const mine = more?.path === path ? more : null, items = [...(first.data?.items ?? []), ...(mine?.items ?? [])], next = mine ? mine.next : first.data?.nextCursor, name = (id: string | null) => !id ? 'سیستم' : id === me.id ? me.fullName : staff.data?.find((s) => s.id === id)?.fullName ?? 'همکار'
  return <><Head title="سابقه‌ی کارها" text="چه کسی چه چیزی را کی عوض کرد. این سابقه ویرایش یا پاک نمی‌شود." />{staff.data && <div className="tool glass"><Sel label="همکار" value={who} set={setWho} empty="همه‌ی همکاران" options={staff.data.map((s) => [s.id, s.fullName] as const)} /></div>}
    {first.error && !first.data ? <Failed error={first.error} retry={() => void first.reload()} /> : !first.data ? <Loading /> : items.length ? <><div className="card flat"><table className="tb li"><thead><tr><th>کار</th><th>چه کسی</th><th>زمان</th><th>نتیجه</th><th><span className="sr">جزئیات</span></th></tr></thead><tbody>{items.map((a) => <tr key={a.id}><td className="f"><b>{say(a.action)}</b>{a.reason && <small className="mu" style={{ display: 'block' }}>{a.reason}</small>}</td><td>{name(a.staffId)}</td><td className="mu nw">{momentOf(a.at)}</td><td><Tag k={a.result === 'SUCCESS' ? 'ok' : 'bad'}>{a.result === 'SUCCESS' ? 'انجام شد' : a.result === 'DENIED' ? 'رد شد' : 'ناموفق'}</Tag></td><td><Btn k="s t" onClick={() => setOpen(a)}>جزئیات</Btn></td></tr>)}</tbody></table></div><Trouble work={work} />{next && <div className="row foot"><Btn k="s" busy={work.busy} onClick={() => void work.run(async () => { const r = await api<Log>(`${path}&cursor=${next}`); setMore({ path, items: [...(mine?.items ?? []), ...r.items], next: r.nextCursor }) })}>قدیمی‌ترها</Btn></div>}</> : <div className="card"><Empty i="history" title="هنوز کاری ثبت نشده است" /></div>}
    {open && <Drawer title={say(open.action)} sub={`${name(open.staffId)}، ${momentOf(open.at)}`} close={() => setOpen(null)}><section className="card">{([['شناسه‌ی مورد', open.entityId], ['نشانی اینترنتی', open.ip], ['شناسه‌ی درخواست', open.requestId]] as const).map(([t, v]) => v && <div className="kv" key={t}><span>{t}</span><span className="ltr sm">{v}</span></div>)}</section>{([['پیش از کار', open.before], ['پس از کار', open.after]] as const).map(([t, v]) => v != null && <section className="card" key={t}><h3 style={{ marginBottom: 8 }}>{t}</h3><pre className="json">{JSON.stringify(v, null, 2)}</pre></section>)}</Drawer>}</>
}
