import { useState } from 'react'
import { api } from '../lib/api'
import { slugOk } from '../lib/format'
import { useSession } from '../lib/session'
import { propose } from '../lib/slug'
import type { Brand } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { Modal } from '../ui/layers'
import { useTitle } from '../ui/guard'
import { Btn, Empty, Failed, Go, Head, Ib, Inp, Loading, Tag, Tog } from '../ui/parts'

export default function Brands() {
  useTitle('برندها')
  const list = useApi<Brand[]>('/admin/brands'), w = useSession().can('catalog.write'), [form, setForm] = useState<Brand | 'new' | null>(null)
  if (!list.data) return list.error ? <Failed error={list.error} retry={() => void list.reload()} /> : <Loading />
  return <><Head title="برندها" text="فقط اگر کالای سازنده‌ی دیگری را هم می‌فروشید. مشتری می‌تواند با برند فیلتر کند.">{w && <Btn k="p" i="plus" onClick={() => setForm('new')}>برند تازه</Btn>}</Head>
    {list.data.length ? <ul className="card mini br">{list.data.map((b) => <li key={b.id} className="row"><span className="ai">{b.name[0]}</span><b className="grow">{b.name}</b>{!b.isActive && <Tag k="mute">کنار گذاشته</Tag>}<Go to={`/products?brandId=${b.id}`} k="s">محصول‌ها</Go>{w && <Ib name={`ویرایش ${b.name}`} i="edit" onClick={() => setForm(b)} />}</li>)}</ul>
      : <div className="card"><Empty i="shop" title="هنوز برندی ثبت نشده است" act={w && <Btn k="soft" i="plus" onClick={() => setForm('new')}>ساختن اولین برند</Btn>}>بدون برند هم می‌توانید محصول منتشر کنید.</Empty></div>}
    {form && <Form b={form === 'new' ? null : form} close={() => setForm(null)} done={() => { setForm(null); void list.reload() }} />}</>
}
function Form({ b, close, done }: { b: Brand | null; close: () => void; done: () => void }) {
  const [name, setName] = useState(b?.name ?? ''), [slug, setSlug] = useState<string | null>(null), [on, setOn] = useState(b?.isActive ?? true), work = useWork(), address = b?.slug ?? slug ?? propose(name)
  const save = () => work.run(() => b ? api(`/admin/brands/${b.id}`, { method: 'PUT', body: { name: name.trim(), isActive: on, version: b.version } }) : api('/admin/brands', { method: 'POST', body: { name: name.trim(), slug: address } }), 'برند ذخیره شد').then((ok) => { if (ok) done() })
  return <Modal title={b ? 'ویرایش برند' : 'برند تازه'} busy={work.busy} off={!name.trim() || !slugOk(address)} error={work.text} close={close} save={save}><Inp label="نام برند" maxLength={80} value={name} set={setName} error={work.faults['name']} /><Inp label="نشانی انگلیسی" dir="ltr" maxLength={60} disabled={!!b} value={address} set={(x) => setSlug(x.trim().toLowerCase())} error={work.faults['slug']} hint="بعداً تغییر نمی‌کند." />{b && <Tog on={on} set={setOn}>برای محصول تازه پیشنهاد شود</Tog>}</Modal>
}
