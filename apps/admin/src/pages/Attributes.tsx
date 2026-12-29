import { useState } from 'react'
import { api } from '../lib/api'
import { GROUPS } from '../lib/messages'
import { useSession } from '../lib/session'
import { propose } from '../lib/slug'
import type { Attribute, AttributeGroup } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { Modal } from '../ui/layers'
import { useTitle } from '../ui/guard'
import { Btn, Failed, Head, Inp, Loading, Tog } from '../ui/parts'

export default function Attributes() {
  useTitle('ویژگی‌ها')
  const list = useApi<Attribute[]>('/admin/attributes'), w = useSession().can('catalog.write'), [form, setForm] = useState<{ a: Attribute | null; group: AttributeGroup } | null>(null)
  if (!list.data) return list.error ? <Failed error={list.error} retry={() => void list.reload()} /> : <Loading />
  return <><Head title="ویژگی‌ها" text="هر مقدار یک گزینه‌ی فیلتر در فروشگاه می‌شود، وقتی دست‌کم یک محصول منتشرشده آن را داشته باشد." />
    <div className="card flat attr">{GROUPS.map(([g, t]) => { const l = list.data!.filter((a) => a.group === g); return <section key={g}><h2>{t}</h2><div className="chips">{l.map((a) => <button type="button" key={a.id} className="chip" disabled={!w} style={a.isActive ? undefined : { opacity: 0.6 }} aria-label={`ویرایش ${a.label}`} onClick={() => setForm({ a, group: g })}>{a.label}{!a.isActive && <small>کنار گذاشته</small>}</button>)}{!l.length && <span className="mu">هنوز مقداری ندارد.</span>}</div>{w && <Btn k="s soft" i="plus" onClick={() => setForm({ a: null, group: g })}>مقدار تازه</Btn>}</section> })}</div>
    {form && <Form {...form} close={() => setForm(null)} done={() => { setForm(null); void list.reload() }} />}</>
}
function Form({ a, group, close, done }: { a: Attribute | null; group: AttributeGroup; close: () => void; done: () => void }) {
  const [label, setLabel] = useState(a?.label ?? ''), [code, setCode] = useState<string | null>(null), [on, setOn] = useState(a?.isActive ?? true), work = useWork(), key = a?.code ?? code ?? propose(label).slice(0, 40).replace(/-+$/, '')
  const save = () => work.run(() => a ? api(`/admin/attributes/${a.id}`, { method: 'PUT', body: { label: label.trim(), isActive: on, version: a.version } }) : api('/admin/attributes', { method: 'POST', body: { group, code: key, label: label.trim() } }), 'ویژگی ذخیره شد').then((ok) => { if (ok) done() })
  return <Modal title={a ? 'ویرایش مقدار' : `مقدار تازه برای «${GROUPS.find(([g]) => g === group)![1]}»`} busy={work.busy} off={!label.trim() || !key} error={work.text} close={close} save={save}><Inp label="مقدار" maxLength={60} value={label} set={setLabel} error={work.faults['label']} /><Inp label="کد انگلیسی" dir="ltr" maxLength={40} disabled={!!a} value={key} set={(x) => setCode(x.trim().toLowerCase())} error={work.faults['code']} hint="در نشانی فیلترها می‌آید و بعداً تغییر نمی‌کند." />{a && <Tog on={on} set={setOn}>برای محصول تازه پیشنهاد شود</Tog>}</Modal>
}
