import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useParams } from 'react-router'
import { api, ApiError } from '../lib/api'
import { fa, slugOk } from '../lib/format'
import { GENDER, GROUPS, NEEDS } from '../lib/messages'
import { useSession } from '../lib/session'
import type { Attribute, Brand, Category, Product, Status } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { Info, Modal } from '../ui/layers'
import { useTitle, useUnsaved } from '../ui/guard'
import { Area, Btn, Chip, Chips, Failed, Head, Ib, Icon, Inp, Loading, Note, Ring, Sel, State } from '../ui/parts'
import { useToast } from '../ui/toast'
import { bodyOf, clashes, edited, flip, type Form, formOf, NONE, open, rebased, without, type Write } from './product-form'
import { Pictures } from './product-pictures'
import { Prices, StockPart, Variants } from './product-variants'
import { categoryOptions, offered, treeOf, Trouble } from './shared'

const WHERE: Record<string, string> = { primaryCategoryId: 's1', media: 's2', variants: 's3', sizeChecked: 's3' }
const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' })

export default function ProductEdit() {
  const { id } = useParams()
  return <Edit key={id} id={id!} />
}
function Edit({ id }: { id: string }) {
  const path = `/admin/products/${id}`, page = useApi<Product>(path), p = page.data, { hash } = useLocation(), there = !!p
  useTitle(p?.name ?? 'محصول')
  useEffect(() => { if (there && hash) document.getElementById(hash.slice(1))?.scrollIntoView() }, [there, hash])
  if (!p) return page.error ? <Failed error={page.error} retry={() => void page.reload()} /> : <Loading />
  return <Work p={p} path={path} set={page.set} />
}

function Work({ p, path, set }: { p: Product; path: string; set: (p: Product) => void }) {
  const { can } = useSession(), tell = useToast(), work = useWork(), state = useWork()
  const cats = useApi<Category[]>('/admin/categories'), brands = useApi<Brand[]>('/admin/brands'), atts = useApi<Attribute[]>('/admin/attributes')
  const latest = useRef(p), queue = useRef<Promise<unknown>>(Promise.resolve())
  useEffect(() => { latest.current = p }, [p])
  const write: Write = useCallback((job) => {
    const next = queue.current.then(async () => {
      const keep = (n: Product) => { latest.current = n; set(n); return n }
      try { return keep((await job(latest.current)) ?? (await api<Product>(path))) } catch (e) {
        // Somebody else was faster, or one of several steps is already done: the truth is shown, and what is typed here stays.
        if (e instanceof ApiError && e.status !== 401) await api<Product>(path).then(keep, () => {})
        throw e
      }
    })
    queue.current = next.catch(() => {})
    return next
  }, [path, set])

  const server = formOf(p), [draft, setDraft] = useState(NONE), v: Form = { ...server, ...draft.v }, dirty = open(draft, server).length > 0, clash = clashes(draft, server).length > 0, [busyPics, setBusyPics] = useState(false), [priced, setPriced] = useState(false), [planned, setPlanned] = useState(false)
  useUnsaved(dirty || busyPics || priced || planned)
  const edit = (x: Partial<Form>) => setDraft((d) => edited(d, server, x))
  const send = (x: Partial<Form>) => write((now) => api<Product>(path, { method: 'PUT', body: bodyOf({ ...formOf(now), ...x }, now.version) }))
  const saveDetails = async () => {
    const sent = draft.v
    try { await send(sent) } catch (e) {
      // Changed by somebody else, but nothing that was changed here: both can stand.
      if (!(e instanceof ApiError && e.code === 'VERSION_CONFLICT') || clashes(draft, formOf(latest.current)).length) throw e
      await send(sent)
    }
    setDraft((d) => without(d, sent))
  }
  /** One choice that is written at once; whatever else is typed stays unsaved. */
  const patch = async (x: Partial<Form>) => { await send(x) }

  const [missing, setMissing] = useState<string[] | null>(null), [archive, setArchive] = useState(false)
  const move = (to: Status) => state.run(async () => {
    try {
      if (dirty && to === 'PUBLISHED') await saveDetails()
      await write((now) => api<Product>(`${path}/status`, { method: 'PUT', body: { status: to, version: now.version } }))
      setArchive(false); tell({ PUBLISHED: 'محصول منتشر شد', DRAFT: p.status === 'PUBLISHED' ? 'محصول پیش‌نویس شد؛ حداکثر تا یک دقیقه‌ی دیگر از دید همه برداشته می‌شود' : 'محصول پیش‌نویس شد', ARCHIVED: 'محصول بایگانی شد' }[to])
    } catch (e) { if (e instanceof ApiError && e.code === 'INCOMPLETE') setMissing(e.fields.map((f) => f.field)); else throw e }
  })
  const ro = !can('catalog.write') || p.status === 'ARCHIVED', bad = !v.name.trim() || !slugOk(v.slug) || v.specs.some((s) => !s.label.trim() !== !s.value.trim()), needs = Object.keys(NEEDS), done = needs.length - p.missing.length, full = !p.missing.length
  const f = (k: 'name' | 'slug' | 'subtitle' | 'seoTitle' | 'seoDescription' | 'searchExtra' | 'description') => ({ value: v[k], set: (x: string) => edit({ [k]: x }), error: work.faults[k] })
  return <><Head title={<>{p.name} <State s={p.status} /></>} up={{ to: '/products', name: 'محصولات' }} text={`شناسه ${fa(p.number)}`} />
    {p.status === 'ARCHIVED' && <Note k="w" i="archive">این محصول بایگانی است و ویرایش نمی‌شود. اول آن را به پیش‌نویس برگردانید.</Note>}
    {clash && <div className="note w" role="alert"><Icon n="warn" /><span>هم‌زمان کس دیگری معرفی این محصول را عوض کرده است. نوشته‌ی شما هنوز این‌جاست.</span><Btn k="s" onClick={() => setDraft(NONE)}>دیدن نسخه‌ی تازه</Btn><Btn k="s t" onClick={() => setDraft(rebased(draft, server))}>نوشته‌ی من بماند</Btn></div>}
    <div className="pform"><div className="col fmain">
      <fieldset className="card fs" id="s1" disabled={ro}><h2>۱. معرفی</h2><Inp label="نام محصول" maxLength={120} {...f('name')} />
        <div className="g2"><Sel label="دسته‌ی اصلی" value={v.primaryCategoryId} set={(x) => edit({ primaryCategoryId: x, categoryIds: [...v.categoryIds.filter((c) => c !== v.primaryCategoryId && c !== x), ...(x ? [x] : [])].sort() })} empty="انتخاب کنید" options={categoryOptions(cats.data)} error={work.faults['primaryCategoryId']} /><Chips label="مناسبِ">{GENDER.map(([k, t]) => <Chip key={k} on={v.gender === k} set={() => edit({ gender: v.gender === k ? null : k })}>{t}</Chip>)}</Chips></div>
        <Area label="توضیح" rows={5} maxLength={5000} placeholder="جنس پارچه، دوخت و روش شست‌وشو را کوتاه بنویسید. فقط چیزی را بنویسید که از آن مطمئنید." {...f('description')} />
        <details className="more"><summary>برند، ویژگی‌ها، مشخصات و نشانی صفحه</summary><div className="col"><Inp label="زیرعنوان" maxLength={160} {...f('subtitle')} />
          <div className="g2"><Sel label="برند" value={v.brandId} set={(x) => edit({ brandId: x })} empty="بدون برند" options={offered(brands.data, (x) => x === v.brandId).map((b) => [b.id, b.name] as const)} error={work.faults['brandId']} /><Sel label="افزودن به دسته‌ی دیگر" value="" set={(x) => { if (x) edit({ categoryIds: [...new Set([...v.categoryIds, x])].sort() }) }} empty="انتخاب کنید" options={categoryOptions((cats.data ?? []).filter((c) => !v.categoryIds.includes(c.id) || !c.parentId))} /></div>
          {v.categoryIds.some((c) => c !== v.primaryCategoryId) && <div className="chips">{treeOf(cats.data).filter((c) => v.categoryIds.includes(c.id) && c.id !== v.primaryCategoryId).map((c) => <span className="chip rm" key={c.id}>{c.name}<button type="button" aria-label={`برداشتن از ${c.name}`} onClick={() => edit({ categoryIds: v.categoryIds.filter((x) => x !== c.id) })}><Icon n="x" s={14} /></button></span>)}</div>}
          {GROUPS.map(([g, t]) => { const l = offered(atts.data, (x) => v.attributeIds.includes(x)).filter((a) => a.group === g); return l.length > 0 && <Chips key={g} label={t}>{l.map((a) => <Chip key={a.id} on={v.attributeIds.includes(a.id)} set={() => edit({ attributeIds: flip(v.attributeIds, a.id).sort() })}>{a.label}</Chip>)}</Chips> })}
          <div className="fld"><span>مشخصات</span><div className="col">{v.specs.map((s, i) => { const at = (x: Partial<typeof s>) => edit({ specs: v.specs.map((y, k) => k === i ? { ...y, ...x } : y) }); return <div className="spec" key={i}><input className="inp s" maxLength={60} aria-label={`نام مشخصه‌ی ${fa(i + 1)}`} placeholder="مثلاً شست‌وشو" value={s.label} onChange={(e) => at({ label: e.target.value })} /><input className="inp s" maxLength={200} aria-label={`مقدار مشخصه‌ی ${fa(i + 1)}`} placeholder="مثلاً با آب سرد" value={s.value} onChange={(e) => at({ value: e.target.value })} /><Ib name="برداشتن مشخصه" i="x" onClick={() => edit({ specs: v.specs.filter((_, k) => k !== i) })} /></div> })}<div><Btn k="s soft" i="plus" disabled={ro || v.specs.length >= 30} onClick={() => edit({ specs: [...v.specs, { label: '', value: '' }] })}>مشخصه‌ی تازه</Btn></div></div></div>
          <Inp label="نشانی صفحه در فروشگاه" dir="ltr" maxLength={100} {...f('slug')} set={(x) => edit({ slug: x.trim().toLowerCase() })} error={work.faults['slug'] ?? (slugOk(v.slug) ? undefined : 'فقط حروف کوچک انگلیسی، عدد و خط تیره.')} hint={p.publishedAt ? 'نشانی قبلی هم کار می‌کند و به نشانی تازه می‌رسد.' : undefined} />
          <Inp label="عنوان در گوگل" maxLength={120} placeholder={v.name} {...f('seoTitle')} /><Area label="توضیح در گوگل" rows={2} maxLength={300} {...f('seoDescription')} /><Inp label="کلمه‌های دیگر برای جست‌وجو" maxLength={300} hint="نام‌های دیگری که مشتری ممکن است بنویسد. در صفحه دیده نمی‌شود." {...f('searchExtra')} /></div></details>
        <Trouble work={work} />{!ro && <footer><Btn k={dirty ? 'p' : ''} busy={work.busy} disabled={!dirty || clash || bad} onClick={() => void work.run(saveDetails, 'معرفی محصول ذخیره شد')}>ذخیره‌ی معرفی</Btn>{dirty && !clash && <><Btn k="t" onClick={() => { setDraft(NONE); work.clear() }}>برگرداندن</Btn><span className="mu sm">ذخیره نشده</span></>}</footer>}</fieldset>
      <Pictures p={p} write={write} ro={ro} waiting={setBusyPics} />
      <Variants p={p} write={write} ro={ro} form={v} patch={patch} waiting={setPlanned} />
      <Prices p={p} write={write} ro={p.status === 'ARCHIVED'} waiting={setPriced} />
      <StockPart key={`stock${p.variants.length}-${p.variants.filter((x) => x.isActive).length}`} p={p} />
    </div>
      <aside className="fside glass"><div id="fneed"><Ring x={done / needs.length} size={132} w={12} color={full ? '#0a9a8c' : '#b2583f'} track={full ? '#d5f0eb' : '#f6ddd4'} name={`${fa(done)} از ${fa(needs.length)} مورد کامل است`}><b>{fa(done)}<small>از {fa(needs.length)}</small></b></Ring><p className="rt">{p.status === 'PUBLISHED' ? 'در فروشگاه دیده می‌شود' : full ? 'آماده‌ی انتشار است' : 'برای انتشار این‌ها مانده'}</p>
        <ul className="need">{needs.map((k) => { const ok = !p.missing.includes(k); return <li key={k} className={ok ? 'done' : ''}><button type="button" onClick={() => jump(WHERE[k]!)}>{ok ? <Icon n="check" s={15} /> : <i />}{NEEDS[k]}</button></li> })}</ul></div>
        <div className="col">{can('catalog.publish') && <>{priced && <button type="button" className="note w" onClick={() => jump('s4')}><Icon n="warn" /><span>قیمت تازه ذخیره نشده است. {p.status === 'DRAFT' ? 'پیش از انتشار ذخیره‌اش کنید.' : 'فروشگاه هنوز قیمت قبلی را نشان می‌دهد.'}</span></button>}{p.status === 'DRAFT' && <Btn k="p" busy={state.busy} disabled={clash || priced || (dirty && bad)} onClick={() => void move('PUBLISHED')}>{dirty ? 'ذخیره و انتشار' : 'انتشار'}</Btn>}{p.status !== 'DRAFT' && <Btn busy={state.busy} onClick={() => void move('DRAFT')}>{p.status === 'PUBLISHED' ? 'توقف انتشار' : 'برگشت به پیش‌نویس'}</Btn>}{p.status !== 'ARCHIVED' && <Btn k="t danger" disabled={state.busy} onClick={() => setArchive(true)}>بایگانی</Btn>}</>}{!archive && <Trouble work={state} />}</div></aside></div>
    {missing && <Info title="هنوز آماده‌ی انتشار نیست" close={() => setMissing(null)}><p>این‌ها را کامل کنید. تا آن وقت محصول پیش‌نویس می‌ماند.</p><ul className="need">{missing.map((k) => <li key={k}><button type="button" onClick={() => { setMissing(null); setTimeout(() => jump(WHERE[k] ?? 's1')) }}><i />{NEEDS[k] ?? k}</button></li>)}</ul></Info>}
    {archive && <Modal title="بایگانی محصول" yes="بایگانی کن" danger busy={state.busy} error={state.text} close={() => setArchive(false)} save={() => void move('ARCHIVED')}><p>محصول از فروشگاه برداشته می‌شود، ولی سابقه‌اش می‌ماند و هر وقت خواستید برمی‌گردد.</p>{(dirty || priced) && <Note k="w" i="warn">تغییرهای ذخیره‌نشده‌ی این صفحه ذخیره نمی‌شود.</Note>}</Modal>}</>
}
