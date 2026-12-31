import { useState } from 'react'
import { api } from '../lib/api'
import { code, dg } from '../lib/format'
import type { Supplier } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { useTitle } from '../ui/guard'
import { Modal } from '../ui/layers'
import { Area, Btn, Empty, Failed, Head, Ib, Inp, Loading, Tag, Tog } from '../ui/parts'

export default function Suppliers() {
  useTitle('تأمین‌کنندگان')
  const list = useApi<Supplier[]>('/admin/suppliers'), [form, setForm] = useState<Supplier | 'new' | null>(null), l = list.data
  if (!l) return list.error ? <Failed error={list.error} retry={() => void list.reload()} /> : <Loading />
  const add = <Btn k="p" i="plus" onClick={() => setForm('new')}>تأمین‌کننده‌ی تازه</Btn>
  return <><Head title="تأمین‌کنندگان" text="کسانی که از آن‌ها جنس می‌خرید. هنگام ثبت خرید انتخابشان می‌کنید.">{l.length > 0 && add}</Head>
    {l.length ? <ul className="card mini br">{l.map((s) => <li key={s.id} className="row"><div className="grow"><b>{s.name}</b>{s.phone && <small className="mu"> <span className="ltr">{dg(s.phone)}</span></small>}{s.note && <small className="mu blk">{s.note}</small>}</div>{!s.isActive && <Tag k="mute">خاموش</Tag>}<Ib name={`ویرایش ${s.name}`} i="edit" onClick={() => setForm(s)} /></li>)}</ul>
      : <div className="card"><Empty i="users" title="هنوز تأمین‌کننده‌ای ننوشته‌اید" act={add}>اختیاری است؛ خرید را بدون آن هم می‌شود ثبت کرد.</Empty></div>}
    {form && <Form s={form === 'new' ? null : form} close={() => { setForm(null); void list.reload() }} />}</>
}
function Form({ s, close }: { s: Supplier | null; close: () => void }) {
  const [v, setV] = useState({ name: s?.name ?? '', phone: s?.phone ?? '', note: s?.note ?? '', isActive: s?.isActive ?? true }), work = useWork(), set = (k: 'name' | 'phone' | 'note') => (x: string) => setV({ ...v, [k]: x })
  const save = () => work.run(() => api(`/admin/suppliers${s ? `/${s.id}` : ''}`, { method: s ? 'PUT' : 'POST', body: { name: v.name.trim(), phone: code(v.phone) || null, note: v.note.trim() || null, isActive: v.isActive, ...(s ? { version: s.version } : {}) } }), 'ذخیره شد').then((ok) => { if (ok) close() })
  return <Modal title={s ? 'ویرایش تأمین‌کننده' : 'تأمین‌کننده‌ی تازه'} busy={work.busy} off={v.name.trim().length < 2} error={work.text} close={close} save={save}>
    <Inp label="نام" maxLength={80} value={v.name} set={set('name')} error={work.faults['name']} /><Inp label="تلفن (اختیاری)" dir="ltr" inputMode="tel" maxLength={40} value={v.phone} set={set('phone')} error={work.faults['phone']} /><Area label="یادداشت (اختیاری)" maxLength={300} rows={2} value={v.note} set={set('note')} />
    <Tog on={v.isActive} set={(isActive) => setV({ ...v, isActive })}>در فرم خرید دیده شود</Tog></Modal>
}
