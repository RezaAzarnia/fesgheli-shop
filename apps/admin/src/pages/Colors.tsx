import { type CSSProperties, useState } from 'react'
import { api } from '../lib/api'
import { useSession } from '../lib/session'
import type { Color } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { Modal } from '../ui/layers'
import { useTitle } from '../ui/guard'
import { Btn, Empty, Failed, Fld, Head, Inp, Loading, Tog } from '../ui/parts'

export default function Colors() {
  useTitle('رنگ‌ها')
  const list = useApi<Color[]>('/admin/colors'), w = useSession().can('catalog.write'), [form, setForm] = useState<Color | 'new' | null>(null)
  if (!list.data) return list.error ? <Failed error={list.error} retry={() => void list.reload()} /> : <Loading />
  const l = list.data, fams = [...new Set(l.map((c) => c.family))]
  return <><Head title="رنگ‌ها" text="مشتری با خانواده‌ی رنگ فیلتر می‌کند و نام دقیق را روی محصول می‌بیند.">{w && <Btn k="p" i="plus" onClick={() => setForm('new')}>رنگ تازه</Btn>}</Head>
    {l.length ? <div className="fams">{fams.map((f) => { const m = l.filter((c) => c.family === f); return <section key={f} style={{ '--n': m.length } as CSSProperties}><h2>{f}</h2><div>{m.map((c) => <button type="button" key={c.id} className={`cloth ${c.isActive ? '' : 'off0'}`} style={{ '--c': c.hex } as CSSProperties} disabled={!w} onClick={() => setForm(c)}><span className="lab glass"><b>{c.name}</b><small><span className="ltr">{c.code}</span>{c.isActive ? '' : '، کنار گذاشته'}</small></span></button>)}</div></section> })}</div> : <div className="card"><Empty i="drop" title="هنوز رنگی نیست" /></div>}
    {form && <Form c={form === 'new' ? null : form} fams={fams} close={() => setForm(null)} done={() => { setForm(null); void list.reload() }} />}</>
}
function Form({ c, fams, close, done }: { c: Color | null; fams: string[]; close: () => void; done: () => void }) {
  const [name, setName] = useState(c?.name ?? ''), [hex, setHex] = useState(c?.hex ?? '#DEC4BC'), [family, setFamily] = useState(c?.family ?? ''), [code, setCode] = useState(c?.code ?? ''), [on, setOn] = useState(c?.isActive ?? true), work = useWork()
  const save = () => work.run(() => { const body = { name: name.trim(), hex: hex.toUpperCase(), family: family.trim() }; return c ? api(`/admin/colors/${c.id}`, { method: 'PUT', body: { ...body, isActive: on, version: c.version } }) : api('/admin/colors', { method: 'POST', body: { ...body, code } }) }, 'رنگ ذخیره شد').then((ok) => { if (ok) done() })
  return <Modal title={c ? 'ویرایش رنگ' : 'رنگ تازه'} busy={work.busy} off={!name.trim() || !family.trim() || !/^[A-Z0-9]{2,6}$/.test(code)} error={work.text} close={close} save={save}><Inp label="نام رنگ" maxLength={60} value={name} set={setName} error={work.faults['name']} />
    <div className="g2 keep"><Fld label="رنگ"><input className="inp" type="color" value={hex} onChange={(e) => setHex(e.target.value)} /></Fld><Inp label="خانواده" list="fams" maxLength={40} value={family} set={setFamily} error={work.faults['family']} placeholder="مثلاً صورتی" /></div><datalist id="fams">{fams.map((f) => <option key={f} value={f} />)}</datalist>
    <Inp label="کد رنگ" dir="ltr" maxLength={6} disabled={!!c} value={code} set={(x) => setCode(x.toUpperCase().replace(/[^A-Z0-9]/g, ''))} error={work.faults['code']} hint={c ? 'کد در SKU محصول‌ها آمده و تغییر نمی‌کند.' : 'دو تا شش حرف انگلیسی، مثل CRM. در SKU می‌آید و بعداً تغییر نمی‌کند.'} />{c && <Tog on={on} set={setOn}>برای محصول تازه پیشنهاد شود</Tog>}</Modal>
}
