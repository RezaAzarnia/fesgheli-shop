import { useEffect, useState } from 'react'
import { api, type ApiError } from '../lib/api'
import { dayOf, fa, slugOk } from '../lib/format'
import { GENDER, GROUPS, say } from '../lib/messages'
import { useSession } from '../lib/session'
import { propose } from '../lib/slug'
import type { Attribute, Brand, Category, Collection, Gender, Page, Rules, Status, Summary } from '../lib/types'
import { useApi, useLater, useWork } from '../lib/use'
import { Drawer } from '../ui/layers'
import { useTitle } from '../ui/guard'
import { Area, Btn, Chip, Chips, Empty, Failed, Fld, Head, Ib, Icon, Inp, Loading, Note, Pic, Seg, Sel, State, Tag } from '../ui/parts'
import { useToast } from '../ui/toast'
import { flip } from './product-form'
import { categoryOptions, offered } from './shared'

const PATH = '/admin/collections', AGES = [['0-3', '۰ تا ۳ ماه'], ['3-6', '۳ تا ۶ ماه'], ['6-12', '۶ تا ۱۲ ماه'], ['12-24', '۱ تا ۲ سال'], ['24-60', '۲ تا ۵ سال']] as const
export default function Collections() {
  useTitle('کالکشن‌ها')
  const list = useApi<Collection[]>(PATH), w = useSession().can('catalog.write'), [open, setOpen] = useState<Collection | 'new' | null>(null)
  if (!list.data) return list.error ? <Failed error={list.error} retry={() => void list.reload()} /> : <Loading />
  return <><Head title="کالکشن‌ها" text="گروهی از محصول‌ها برای نمایش کنار هم؛ خودکار با شرط، یا دستی با ترتیب دلخواه.">{w && <Btn k="p" i="plus" onClick={() => setOpen('new')}>کالکشن تازه</Btn>}</Head>
    {list.data.length ? <div className="cgrid">{list.data.map((c) => <Card key={c.id} c={c} open={() => setOpen(c)} />)}</div> : <div className="card"><Empty i="layers" title="هنوز کالکشنی نیست" act={w && <Btn k="soft" i="plus" onClick={() => setOpen('new')}>ساختن اولین کالکشن</Btn>}>مثلاً «زمستان نوزاد» یا «هدیه‌ی تولد».</Empty></div>}
    {open && <Form key={open === 'new' ? 'new' : open.id} c={open === 'new' ? null : open} close={() => setOpen(null)} done={() => { setOpen(null); void list.reload() }} moved={() => void list.reload()} />}</>
}
const time = (c: Collection) => c.startsAt || c.endsAt ? [c.startsAt && `از ${dayOf(c.startsAt)}`, c.endsAt && `تا ${dayOf(c.endsAt)}`].filter(Boolean).join(' ') : 'همیشه'
function Card({ c, open }: { c: Collection; open: () => void }) {
  const l = useApi<Page<Summary>>(`${PATH}/${c.id}/products?pageSize=3`), pics = (l.data?.items ?? []).filter((p) => p.imageUrl)
  return <button type="button" className="card ccard" onClick={open}><span className="mos">{pics.length ? pics.map((p) => <img key={p.id} src={p.imageUrl!} alt="" loading="lazy" />) : <span className="ph none" style={{ width: '100%', height: '100%' }}><Icon n="layers" s={30} /></span>}</span><span className="cb"><b>{c.name}</b><State s={c.status} /><em>{l.data ? `${fa(l.data.total)} محصول` : ' '}</em><small className="mu"><Tag k={c.isAutomatic ? 'info' : 'mute'}>{c.isAutomatic ? 'خودکار' : 'دستی'}</Tag> {time(c)}</small></span></button>
}
/** The day somebody chooses is a day of Iran, whatever clock the computer has. */
const toDay = (iso: string | null) => iso ? new Date(Date.parse(iso) + 12_600_000).toISOString().slice(0, 10) : ''
const start = (d: string) => d ? new Date(`${d}T00:00:00+03:30`).toISOString() : null, end = (d: string) => d ? new Date(`${d}T23:59:59+03:30`).toISOString() : null
function Form({ c, close, done, moved }: { c: Collection | null; close: () => void; done: () => void; moved: () => void }) {
  const { can } = useSession(), tell = useToast(), work = useWork(), state = useWork(), ro = !can('catalog.write') || c?.status === 'ARCHIVED'
  const cats = useApi<Category[]>('/admin/categories'), brands = useApi<Brand[]>('/admin/brands'), atts = useApi<Attribute[]>('/admin/attributes')
  const [name, setName] = useState(c?.name ?? ''), [slug, setSlug] = useState<string | null>(null), [auto, setAuto] = useState(c?.isAutomatic ?? true), [r, setR] = useState<Rules>(c?.rules ?? { attributeIds: [] }), [from, setFrom] = useState(toDay(c?.startsAt ?? null)), [to, setTo] = useState(toDay(c?.endsAt ?? null)), [title, setTitle] = useState(c?.seoTitle ?? ''), [text, setText] = useState(c?.seoDescription ?? '')
  const had = useApi<Summary[]>(c && !c.isAutomatic ? `${PATH}/${c.id}/products` : null, true), [hand, setHand] = useState<Summary[] | null>(null), goods = hand ?? had.data ?? [], address = c?.slug ?? slug ?? propose(name)
  const [q, setQ] = useState(''), asked = useLater(q.trim()), found = useApi<Page<Summary>>(!auto && asked ? `/admin/products?pageSize=6&q=${encodeURIComponent(asked)}` : null)
  const age = r.minAgeMonths != null && r.maxAgeMonths != null ? `${r.minAgeMonths}-${r.maxAgeMonths}` : '', ages = AGES.some(([k]) => k === age) || !age ? AGES : [...AGES, [age, `${fa(r.minAgeMonths!)} تا ${fa(r.maxAgeMonths!)} ماه`] as const], none = !r.gender && !age && !r.categoryId && !r.brandId && !r.attributeIds.length
  const bad = !name.trim() || !slugOk(address) || (auto && none) || (!!from && !!to && from > to), waiting = !!c && !auto && !had.data && !hand
  const typed = JSON.stringify([name, from, to, title, text, auto ? r : hand?.map((p) => p.id)]), [begun] = useState(typed), dirty = typed !== begun
  const store = async () => {
    const body = { name: name.trim(), startsAt: start(from), endsAt: end(to), rules: auto ? r : null, seoTitle: title || null, seoDescription: text || null }
    const n = await api<Collection>(c ? `${PATH}/${c.id}` : PATH, c ? { method: 'PUT', body: { ...body, version: c.version } } : { method: 'POST', body: { ...body, slug: address, isAutomatic: auto } })
    if (!auto && hand) await api(`${PATH}/${n.id}/products`, { method: 'PUT', body: { productIds: hand.map((p) => p.id), version: n.version } }).catch((e: unknown) => { moved(); close(); tell('نام کالکشن ذخیره شد، ولی فهرست محصول‌ها نه. دوباره بازش کنید.', true); throw e })
  }
  const save = () => work.run(async () => { await store(); done() }, 'کالکشن ذخیره شد')
  const move = (s: Status) => state.run(() => api(`${PATH}/${c!.id}/status`, { method: 'PUT', body: { status: s, version: c!.version } }), s === 'PUBLISHED' ? 'کالکشن منتشر شد' : s === 'DRAFT' ? 'کالکشن پیش‌نویس شد' : 'کالکشن بایگانی شد').then((ok) => { if (ok) done() })
  const shift = (i: number, d: number) => { const l = [...goods]; [l[i], l[i + d]] = [l[i + d]!, l[i]!]; setHand(l) }
  return <Drawer title={c?.name ?? 'کالکشن تازه'} top={c && <State s={c.status} />} close={close} foot={<>{!ro && <Btn k="p" busy={work.busy} disabled={bad || waiting} onClick={() => void save()}>ذخیره</Btn>}{c && can('catalog.publish') && <>{c.status === 'DRAFT' && <Btn busy={state.busy} disabled={dirty} onClick={() => void move('PUBLISHED')}>انتشار</Btn>}{c.status !== 'DRAFT' && <Btn busy={state.busy} disabled={dirty} onClick={() => void move('DRAFT')}>{c.status === 'PUBLISHED' ? 'توقف انتشار' : 'برگشت به پیش‌نویس'}</Btn>}{c.status !== 'ARCHIVED' && <Btn k="t danger" disabled={state.busy || dirty} onClick={() => void move('ARCHIVED')}>بایگانی</Btn>}</>}<Btn k="t" onClick={close}>{dirty ? 'انصراف' : 'بستن'}</Btn>{dirty && c && <span className="mu sm">پیش از عوض کردن وضعیت، تغییرها را ذخیره کنید.</span>}</>}>
    {(work.text ?? state.text) && <p className="err" role="alert">{work.text ?? state.text}</p>}
    <fieldset className="card col" disabled={ro}><Inp label="نام کالکشن" maxLength={80} value={name} set={setName} error={work.faults['name']} /><Inp label="نشانی انگلیسی" dir="ltr" maxLength={60} disabled={!!c} value={address} set={(x) => setSlug(x.trim().toLowerCase())} error={work.faults['slug']} />{!c && <Seg big label="روش چیدن" value={auto ? 'a' : 'h'} set={(k) => setAuto(k === 'a')} list={[['a', 'خودکار، با شرط'], ['h', 'دستی']] as const} />}
      <div className="g2"><Fld label="شروع نمایش (اختیاری)" hint={from ? dayOf(start(from)!) : undefined}><input type="date" className="inp" value={from} onChange={(e) => setFrom(e.target.value)} /></Fld><Fld label="پایان نمایش (اختیاری)" hint={to ? dayOf(start(to)!) : undefined} error={from && to && from > to ? 'پایان پیش از شروع است.' : undefined}><input type="date" className="inp" value={to} onChange={(e) => setTo(e.target.value)} /></Fld></div><details className="more"><summary>عنوان و توضیح در گوگل</summary><div className="col"><Inp label="عنوان" maxLength={120} value={title} set={setTitle} /><Area label="توضیح" rows={2} maxLength={300} value={text} set={setText} /></div></details></fieldset>
    {auto ? <><fieldset className="card col" disabled={ro}><h3>محصولی می‌آید که همه‌ی این شرط‌ها را داشته باشد</h3><Chips label="جنسیت">{GENDER.map(([k, t]) => <Chip key={k} on={r.gender === k} set={() => setR({ ...r, gender: r.gender === k ? null : (k as Gender) })}>{t}</Chip>)}</Chips><div className="g2"><Sel label="دسته" value={r.categoryId ?? ''} set={(x) => setR({ ...r, categoryId: x || null })} empty="همه" options={categoryOptions(cats.data)} /><Sel label="سن" value={age} set={(x) => { const [a, b] = x.split('-'); setR({ ...r, minAgeMonths: x ? Number(a) : null, maxAgeMonths: x ? Number(b) : null }) }} empty="همه" options={ages} /></div>
      {(brands.data?.length ?? 0) > 0 && <Sel label="برند" value={r.brandId ?? ''} set={(x) => setR({ ...r, brandId: x || null })} empty="همه" options={offered(brands.data, (x) => x === r.brandId).map((b) => [b.id, b.name] as const)} />}{GROUPS.map(([g, t]) => { const l = offered(atts.data, (x) => r.attributeIds.includes(x)).filter((a) => a.group === g); return l.length > 0 && <Chips key={g} label={t}>{l.map((a) => <Chip key={a.id} on={r.attributeIds.includes(a.id)} set={() => setR({ ...r, attributeIds: flip(r.attributeIds, a.id) })}>{a.label}</Chip>)}</Chips> })}</fieldset><Preview rules={none ? null : r} /></>
      : <fieldset className="card col" disabled={ro}><h3>ترتیب نمایش در فروشگاه</h3>{had.error ? <Failed error={had.error} retry={() => void had.reload()} /> : waiting ? <Loading /> : goods.length ? <ol className="mini">{goods.map((p, i) => <li className="row" key={p.id}><Pic url={p.imageUrl} s={40} /><span className="cut grow">{p.name}</span>{p.status !== 'PUBLISHED' && <State s={p.status} />}<Ib name={`${p.name} بالاتر`} i="up" disabled={!i} onClick={() => shift(i, -1)} /><Ib name={`${p.name} پایین‌تر`} i="fall" disabled={i === goods.length - 1} onClick={() => shift(i, 1)} /><Ib name={`برداشتن ${p.name}`} i="x" onClick={() => setHand(goods.filter((x) => x.id !== p.id))} /></li>)}</ol> : <p className="mu">هنوز محصولی ندارد.</p>}
        <label className="sbox" style={{ maxWidth: 'none' }}><Icon n="search" /><input className="inp" type="search" maxLength={100} value={q} placeholder="نام محصول را بنویسید تا اضافه کنید" aria-label="افزودن محصول" onChange={(e) => setQ(e.target.value)} /></label>{asked && <ul className="mini">{(found.data?.items ?? []).filter((p) => !goods.some((x) => x.id === p.id)).map((p) => <li key={p.id}><button type="button" onClick={() => setHand([...goods, p])}><Pic url={p.imageUrl} s={36} /><span className="cut grow">{p.name}</span><Icon n="plus" /></button></li>)}{found.data && !found.data.items.length && <li className="mu">محصولی پیدا نشد.</li>}</ul>}</fieldset>}
    <Note>در فروشگاه فقط محصول‌های منتشرشده‌ی این کالکشن دیده می‌شود.</Note></Drawer>
}
function Preview({ rules }: { rules: Rules | null }) {
  const text = useLater(JSON.stringify(rules)), [got, setGot] = useState<Page<Summary> | null>(null), [fault, setFault] = useState<string | null>(null)
  useEffect(() => {
    if (text === 'null') return
    const stop = new AbortController()
    api<Page<Summary>>(`${PATH}/preview?pageSize=18`, { method: 'POST', body: JSON.parse(text), signal: stop.signal }).then((page) => { if (!stop.signal.aborted) { setGot(page); setFault(null) } }, (e: ApiError) => { if (!stop.signal.aborted) setFault(say(e)) })
    return () => stop.abort()
  }, [text])
  return <section className="card"><div className="ct"><h3 className="grow">پیش‌نمایش</h3>{rules && got && <b>{fa(got.total)} محصول</b>}</div>{!rules ? <p className="mu">دست‌کم یک شرط انتخاب کنید.</p> : fault ? <p className="err">{fault}</p> : !got ? <Loading /> : got.items.length ? <div className="wall s">{got.items.map((p) => p.imageUrl ? <img key={p.id} src={p.imageUrl} alt={p.name} title={p.name} /> : <span key={p.id} className="mu sm">{p.name}</span>)}</div> : <p className="mu">هیچ محصولی این شرط‌ها را ندارد.</p>}</section>
}
