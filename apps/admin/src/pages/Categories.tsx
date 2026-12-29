import { useState } from 'react'
import { api } from '../lib/api'
import { fa, slugOk } from '../lib/format'
import { useSession } from '../lib/session'
import { propose } from '../lib/slug'
import type { Category } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { Modal } from '../ui/layers'
import { useTitle } from '../ui/guard'
import { Area, Btn, Empty, Failed, Go, Head, Ib, Icon, Inp, Loading, Sel } from '../ui/parts'
import { Trouble } from './shared'

const PATH = '/admin/categories'
type Open = { c: Category | null; parentId: string | null }
export default function Categories() {
  useTitle('دسته‌ها')
  const list = useApi<Category[]>(PATH), w = useSession().can('catalog.write'), work = useWork(), [at, setAt] = useState<string | null>(null), [form, setForm] = useState<Open | null>(null)
  if (!list.data) return list.error ? <Failed error={list.error} retry={() => void list.reload()} /> : <Loading />
  const all = list.data, main = all.filter((c) => !c.parentId), kids = (id: string) => all.filter((c) => c.parentId === id), open = main.find((c) => c.id === at) ?? main[0]
  const act = (job: () => Promise<unknown>, done?: string) => work.run(job, done).then(() => list.reload())
  const move = (l: Category[], i: number, d: number) => { const ids = l.map((c) => c.id); [ids[i], ids[i + d]] = [ids[i + d]!, ids[i]!]; void act(() => api(`${PATH}/order`, { method: 'PUT', body: { ids, parentId: l[0]!.parentId } })) }
  const show = (c: Category) => void act(() => api(`${PATH}/${c.id}`, { method: 'PUT', body: { name: c.name, parentId: c.parentId, seoTitle: c.seoTitle, seoDescription: c.seoDescription, isVisible: !c.isVisible, version: c.version } }), c.isVisible ? `«${c.name}» از فروشگاه پنهان شد` : `«${c.name}» در فروشگاه دیده می‌شود`)
  const ops = (l: Category[], i: number) => { const c = l[i]!; return w && <span className="ops"><Ib name={`${c.name} بالاتر`} i="up" disabled={!i || work.busy} onClick={() => move(l, i, -1)} /><Ib name={`${c.name} پایین‌تر`} i="fall" disabled={i === l.length - 1 || work.busy} onClick={() => move(l, i, 1)} /><Ib name={c.isVisible ? `پنهان کردن ${c.name}` : `نمایش ${c.name}`} i={c.isVisible ? 'eye' : 'off'} disabled={work.busy} onClick={() => show(c)} /></span> }
  return <><Head title="دسته‌ها" text="ترتیب این‌جا همان ترتیب منوی فروشگاه است. دسته‌ی پنهان می‌ماند، ولی مشتری آن را نمی‌بیند.">{w && <Btn k="p" i="plus" onClick={() => setForm({ c: null, parentId: null })}>دسته‌ی تازه</Btn>}</Head><Trouble work={work} />
    {!open ? <div className="card"><Empty i="tree" title="هنوز دسته‌ای نیست" /></div> : <div className="duo"><ol className="card flat tree">{main.map((c, i) => <li key={c.id} className={`${c === open ? 'on' : ''} ${c.isVisible ? '' : 'hid'}`}><button type="button" className="nm" aria-pressed={c === open} onClick={() => setAt(c.id)}><span className="ph none" style={{ '--s': '42px' } as React.CSSProperties}><Icon n="tree" /></span><span className="grow"><b>{c.name}</b><small className="mu">{kids(c.id).length ? `${fa(kids(c.id).length)} زیردسته` : 'بدون زیردسته'}{c.isVisible ? '' : '، پنهان'}</small></span></button>{ops(main, i)}</li>)}</ol>
      <section className="card stick"><div className="ct"><h2 className="grow">{open.name}</h2>{w && <Ib name={`ویرایش ${open.name}`} i="edit" onClick={() => setForm({ c: open, parentId: null })} />}</div><Go to={`/products?categoryId=${open.id}`} k="s">محصول‌های این دسته</Go><h3 style={{ margin: '14px 0 6px' }}>زیردسته‌ها</h3>
        {kids(open.id).length ? <ol className="subs">{kids(open.id).map((s, i, l) => <li key={s.id} className={s.isVisible ? '' : 'hid'}><button type="button" className="grow link" style={{ textAlign: 'start' }} disabled={!w} onClick={() => setForm({ c: s, parentId: open.id })}>{s.name}</button>{ops(l, i)}</li>)}</ol> : <p className="mu">این دسته زیردسته ندارد.</p>}{w && <div style={{ marginTop: 12 }}><Btn k="soft s" i="plus" onClick={() => setForm({ c: null, parentId: open.id })}>زیردسته‌ی تازه</Btn></div>}</section></div>}
    {form && <Form {...form} main={main} hasKids={!!form.c && kids(form.c.id).length > 0} close={() => setForm(null)} done={(c) => { setForm(null); if (!c.parentId) setAt(c.id); void list.reload() }} />}</>
}
function Form({ c, parentId, main, hasKids, close, done }: Open & { main: Category[]; hasKids: boolean; close: () => void; done: (c: Category) => void }) {
  const [name, setName] = useState(c?.name ?? ''), [slug, setSlug] = useState<string | null>(null), [parent, setParent] = useState((c ? c.parentId : parentId) ?? ''), [title, setTitle] = useState(c?.seoTitle ?? ''), [text, setText] = useState(c?.seoDescription ?? ''), work = useWork(), address = c?.slug ?? slug ?? propose(name)
  const save = () => work.run(async () => { const body = { name: name.trim(), parentId: parent || null, seoTitle: title || null, seoDescription: text || null }; done(await api<Category>(c ? `${PATH}/${c.id}` : PATH, c ? { method: 'PUT', body: { ...body, isVisible: c.isVisible, version: c.version } } : { method: 'POST', body: { ...body, slug: address } })) }, 'دسته ذخیره شد').then(() => {})
  return <Modal title={c ? 'ویرایش دسته' : parentId ? 'زیردسته‌ی تازه' : 'دسته‌ی تازه'} busy={work.busy} off={!name.trim() || !slugOk(address)} error={work.text} close={close} save={save}><Inp label="نام" value={name} set={setName} maxLength={80} error={work.faults['name']} />
    <Inp label="نشانی انگلیسی" dir="ltr" maxLength={60} disabled={!!c} value={address} set={(x) => setSlug(x.trim().toLowerCase())} error={work.faults['slug']} hint={c ? 'نشانی عوض نمی‌شود تا پیوندهای قبلی خراب نشوند.' : 'بعداً تغییر نمی‌کند.'} />
    {!hasKids && <Sel label="زیر کدام دسته؟" value={parent} set={setParent} empty="خودش دسته‌ی اصلی است" options={main.filter((m) => m.id !== c?.id).map((m) => [m.id, m.name] as const)} />}<details className="more"><summary>عنوان و توضیح در گوگل</summary><div className="col"><Inp label="عنوان" maxLength={120} value={title} set={setTitle} placeholder={name} /><Area label="توضیح" rows={2} maxLength={300} value={text} set={setText} /></div></details></Modal>
}
