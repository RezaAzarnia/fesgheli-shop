import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { api, ApiError } from '../lib/api'
import { dayOf, fa, irrToToman } from '../lib/format'
import { GENDER, NEEDS, say } from '../lib/messages'
import { useSession } from '../lib/session'
import type { Brand, Category, Gender, Page, Status, Summary } from '../lib/types'
import { useApi, useLater, useWork } from '../lib/use'
import { Info, MenuBtn, Modal } from '../ui/layers'
import { useTitle } from '../ui/guard'
import { Btn, Empty, Failed, Go, Head, Ib, Icon, Loading, Money, Pager, Pic, Search, Sel, State, Tabs } from '../ui/parts'
import { useToast } from '../ui/toast'
import { categoryOptions } from './shared'

const SORTS = [['newest', 'تازه‌ترین'], ['updated', 'آخرین تغییر'], ['name', 'نام'], ['oldest', 'قدیمی‌ترین']] as const, PER = 25
const DONE: Record<Status, string> = { PUBLISHED: 'منتشر شد', DRAFT: 'پیش‌نویس شد', ARCHIVED: 'بایگانی شد' }
/** Several at once, or an archive, is asked about first. One product is published and taken back with one press. */
const ASK: Record<Status, { title: string; yes: string; text: string }> = {
  PUBLISHED: { title: 'انتشار محصول‌ها', yes: 'منتشر کن', text: 'همین حالا در فروشگاه دیده می‌شود. هرکدام چیزی کم داشته باشد منتشر نمی‌شود و نامش را می‌بینید.' },
  DRAFT: { title: 'توقف انتشار', yes: 'پیش‌نویس کن', text: 'از فروشگاه برداشته می‌شود و پیش‌نویس می‌ماند.' },
  ARCHIVED: { title: 'بایگانی محصول', yes: 'بایگانی کن', text: 'از فروشگاه برداشته می‌شود. سابقه‌اش می‌ماند و هر وقت خواستید برمی‌گردد.' },
}

export default function Products() {
  useTitle('محصولات')
  const { can } = useSession(), go = useNavigate(), [at, setAt] = useSearchParams(), tell = useToast(), work = useWork(), [text, setText] = useState(at.get('q') ?? ''), q = useLater(text.trim()), [picked, setPicked] = useState<Map<string, Summary>>(new Map()), [sure, setSure] = useState<{ list: Summary[]; to: Status } | null>(null), [refused, setRefused] = useState<string[] | null>(null)
  const status = (at.get('status') ?? '') as Status | '', page = Number(at.get('page') ?? 1) || 1, cat = at.get('categoryId') ?? '', gender = (at.get('gender') ?? '') as Gender | '', brand = at.get('brandId') ?? '', sort = at.get('sort') ?? 'newest'
  const put = (o: Record<string, string>) => { const n = new URLSearchParams(at); n.delete('page'); for (const [k, v] of Object.entries(o)) { if (v) n.set(k, v); else n.delete(k) } setPicked(new Map()); setAt(n, { replace: true }) }
  const ask = new URLSearchParams({ pageSize: String(PER), page: String(page), ...(q ? { q } : { sort }), ...(status ? { status } : {}), ...(cat ? { categoryId: cat } : {}), ...(gender ? { gender } : {}), ...(brand ? { brandId: brand } : {}) })
  const list = useApi<Page<Summary>>(`/admin/products?${ask}`), cats = useApi<Category[]>('/admin/categories'), brands = useApi<Brand[]>('/admin/brands'), items = list.data?.items ?? [], name = (id: string | null) => cats.data?.find((c) => c.id === id)?.name
  const move = (l: Summary[], to: Status) => work.run(async () => {
    const bad: string[] = []; let good = 0
    // One after the other: each is a decision of its own, and one that is refused does not stop the rest.
    const told = () => { if (good) tell(l.length === 1 ? `محصول ${DONE[to]}` : `${fa(good)} محصول ${DONE[to]}`); if (bad.length) setRefused(bad) }
    for (const p of l) try { await api(`/admin/products/${p.id}/status`, { method: 'PUT', body: { status: to, version: p.version } }); good++ } catch (e) { if (!(e instanceof ApiError) || e.status === 401 || e.status === 0) { told(); throw e } bad.push(`${p.name}: ${e.code === 'INCOMPLETE' ? `کم دارد: ${e.fields.map((f) => NEEDS[f.field] ?? f.field).join('، ')}` : say(e)}`) }
    told()
  }).then(async () => { setPicked(new Map()); setSure(null); await list.reload() })
  const chosen = [...picked.values()], not = (to: Status) => chosen.filter((p) => p.status !== to), /* what is there already is left alone */ publish = can('catalog.publish'), filtered = !!(q || status || cat || gender || brand)
  return <><Head title="محصولات">{can('catalog.import') && <Go to="/excel" i="sheet">اکسل</Go>}{can('catalog.write') && <Go to="/products/new" k="p" i="plus">محصول تازه</Go>}</Head>
    <div className="tool glass"><Tabs label="وضعیت" value={status} set={(k) => put({ status: k })} list={[['', 'همه'], ['PUBLISHED', 'منتشرشده'], ['DRAFT', 'پیش‌نویس'], ['ARCHIVED', 'بایگانی']] as const} /><Search value={text} set={(v) => { setText(v); if (page > 1) put({}) }} label="جست‌وجو در محصولات" placeholder="نام، SKU یا بارکد" />
      <Sel label="دسته" value={cat} set={(v) => put({ categoryId: v })} empty="همه‌ی دسته‌ها" options={categoryOptions(cats.data)} /><Sel label="جنسیت" value={gender} set={(v) => put({ gender: v })} empty="دختر و پسر" options={GENDER} />{(brands.data?.length ?? 0) > 0 && <Sel label="برند" value={brand} set={(v) => put({ brandId: v })} empty="همه‌ی برندها" options={brands.data!.map((b) => [b.id, b.name] as const)} />}
      {!q && <MenuBtn cls="btn end" name="ترتیب" items={SORTS.map(([k, t]) => ({ t, on: sort === k, go: () => put({ sort: k === 'newest' ? '' : k }) }))}><Icon n="sort" /><span>{SORTS.find(([k]) => k === sort)?.[1]}</span></MenuBtn>}</div>
    {work.text && <p className="err" role="alert">{work.text}</p>}
    {list.error && !list.data ? <Failed error={list.error} retry={() => void list.reload()} /> : !list.data ? <Loading /> : !items.length ? <div className="card">{filtered ? <Empty i="search" title="محصولی با این شرط‌ها نیست" act={<Btn onClick={() => { setText(''); setAt({}, { replace: true }) }}>پاک کردن فیلترها</Btn>} /> : <Empty i="shirt" title="هنوز محصولی ثبت نشده است" act={can('catalog.write') && <Go to="/products/new" k="p" i="plus">ثبت اولین محصول</Go>} />}</div>
      : <><div className={`card flat ${list.loading ? 'stale' : ''}`}><table className="tb li plist"><thead><tr><th>{publish && <input type="checkbox" className="ck" aria-label="انتخاب همه‌ی ردیف‌ها" checked={items.every((p) => picked.has(p.id))} onChange={(e) => setPicked(e.target.checked ? new Map(items.map((p) => [p.id, p])) : new Map())} />}</th><th>محصول</th><th>دسته</th><th>تنوع</th><th>قیمت</th><th>{items[0]!.onHand === undefined ? '' : 'موجودی'}</th><th>تغییر</th><th>وضعیت</th><th><span className="sr">کارها</span></th></tr></thead>
        <tbody>{items.map((p) => <tr key={p.id} className={picked.has(p.id) ? 'picked' : ''}><td>{publish && <input type="checkbox" className="ck" aria-label={`انتخاب ${p.name}`} checked={picked.has(p.id)} onChange={(e) => { const m = new Map(picked); if (e.target.checked) m.set(p.id, p); else m.delete(p.id); setPicked(m) }} />}</td>
          <td className="f"><Link className="pr" to={`/products/${p.id}`}><Pic url={p.imageUrl} s={54} /><span className="cut"><b>{p.name}</b><small className="mu">شناسه {fa(p.number)}{p.gender ? `، ${GENDER.find(([k]) => k === p.gender)![1]}` : ''}</small></span></Link></td><td className="hide mu sm">{name(p.primaryCategoryId) ?? 'بدون دسته'}</td><td className="hide mu">{fa(p.variantCount)}</td>
          <td className="pc">{p.minPriceIrr ? p.minPriceIrr === p.maxPriceIrr ? <Money irr={p.minPriceIrr} /> : <span className="mo">{irrToToman(p.minPriceIrr)} تا <Money irr={p.maxPriceIrr!} /></span> : <span className="mu">بدون قیمت</span>}</td><td className="sk">{p.onHand !== undefined && <b className={p.onHand ? '' : 'c-bad'}>{p.onHand ? fa(p.onHand) : 'تمام'}</b>}</td><td className="hide mu sm nw">{dayOf(p.updatedAt)}</td><td><State s={p.status} /></td>
          <td className="mm"><MenuBtn name={`کارهای ${p.name}`} items={[{ t: 'باز کردن', i: 'edit', go: () => void go(`/products/${p.id}`) }, can('inventory.read') && { t: 'موجودی', i: 'box', go: () => void go(`/products/${p.id}#stock`) }, publish && p.status === 'DRAFT' && { t: 'انتشار', i: 'eye', go: () => void move([p], 'PUBLISHED') }, publish && p.status === 'PUBLISHED' && { t: 'توقف انتشار', i: 'off', go: () => void move([p], 'DRAFT') }, publish && p.status === 'ARCHIVED' && { t: 'برگشت به پیش‌نویس', i: 'back', go: () => void move([p], 'DRAFT') }, publish && p.status !== 'ARCHIVED' && { t: 'بایگانی', i: 'archive', danger: true, go: () => setSure({ list: [p], to: 'ARCHIVED' }) }]}><Icon n="dots" /></MenuBtn></td></tr>)}</tbody></table></div>
        <Pager page={page} size={PER} total={list.data.total} set={(n) => { setPicked(new Map()); const x = new URLSearchParams(at); x.set('page', String(n)); setAt(x); scrollTo(0, 0) }} /></>}
    {chosen.length > 0 && <div id="bulk"><div className="glass" role="toolbar" aria-label="کار گروهی"><b>{fa(chosen.length)} محصول</b><Btn k="s soft" busy={work.busy} disabled={!not('PUBLISHED').length} onClick={() => setSure({ list: not('PUBLISHED'), to: 'PUBLISHED' })}>انتشار</Btn><Btn k="s soft" disabled={work.busy || !not('DRAFT').length} onClick={() => setSure({ list: not('DRAFT'), to: 'DRAFT' })}>پیش‌نویس</Btn><Btn k="s soft" disabled={work.busy || !not('ARCHIVED').length} onClick={() => setSure({ list: not('ARCHIVED'), to: 'ARCHIVED' })}>بایگانی</Btn><Ib name="لغو انتخاب" i="x" onClick={() => setPicked(new Map())} /></div></div>}
    {sure && <Modal title={ASK[sure.to].title} yes={ASK[sure.to].yes} busy={work.busy} error={work.text} close={() => setSure(null)} save={() => move(sure.list, sure.to)}><p>{sure.list.length === 1 ? `«${sure.list[0]!.name}»` : `${fa(sure.list.length)} محصول`} {ASK[sure.to].text}</p></Modal>}
    {refused && <Info title="این‌ها انجام نشد" close={() => setRefused(null)}><ul className="mini">{refused.map((t) => <li key={t}>{t}</li>)}</ul></Info>}</>
}
