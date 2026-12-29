import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { code, fa, irrToToman, momentOf, tomanToIrr, whole } from '../lib/format'
import { useSession } from '../lib/session'
import type { Color, Guide, PriceChange, Product, SizeSystem, Stock, Variant } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { Drawer, Modal } from '../ui/layers'
import { Btn, Chip, Chips, Empty, Failed, Go, Icon, Inp, Loading, Money, Note, Sel, Swatch, Tog } from '../ui/parts'
import { useToast } from '../ui/toast'
import { common, flip, type Form, type Write } from './product-form'
import { offered, Trouble } from './shared'
import { Adjust, Receive, StockMatrix } from './stock-parts'

const LOCK = <Icon n="lock" s={14} />, money = (irr: string | null | undefined) => irr ? irrToToman(irr) : ''
/** Empty is "none", and that is no mistake; anything that is no price is one. */
const read = (t: string): { irr: string | null; bad: boolean } => t.trim() ? { irr: tomanToIrr(t), bad: tomanToIrr(t) === null || whole(t) === 0 } : { irr: null, bad: false }
const lower = (price: string | null, former: string | null) => !!price && !!former && BigInt(former) <= BigInt(price)
const NOT_HIGHER = 'قیمت پیش از تخفیف باید از قیمت فروش بیشتر باشد.', DIGITS = 'قیمت را فقط با عدد و به تومان بنویسید.'

/** Tells the page that something typed here is not saved yet. */
function useWaiting(on: boolean, tell: (on: boolean) => void) { useEffect(() => { tell(on); return () => tell(false) }, [on, tell]) }

export function Variants({ p, write, ro, form, patch, waiting }: { p: Product; write: Write; ro: boolean; form: Form; patch: (x: Partial<Form>) => Promise<void>; waiting: (on: boolean) => void }) {
  const { can } = useSession(), tell = useToast(), work = useWork(), small = useWork(), systems = useApi<SizeSystem[]>('/admin/size-systems'), colors = useApi<Color[]>('/admin/colors'), guides = useApi<Guide[]>('/admin/size-guides'), vs = p.variants
  const mineC = [...new Set(vs.map((v) => v.colorId))], mineS = [...new Set(vs.map((v) => v.sizeId))], [moreC, setMoreC] = useState<string[] | null>(null), [moreS, setMoreS] = useState<string[] | null>(null), pickC = moreC ?? mineC, pickS = moreS ?? mineS
  const [price, setPrice] = useState<string | null>(null), [former, setFormer] = useState<string | null>(null), same = common(vs.map((v) => v.priceIrr)), sameF = common(vs.map((v) => v.compareAtIrr)), pr = read(price ?? money(same)), fo = read(former ?? money(sameF))
  const [cell, setCell] = useState<string | null>(null), [change, setChange] = useState(false), system = systems.data?.find((s) => s.id === p.sizeSystemId), fresh = pickC.flatMap((c) => pickS.filter((s) => !vs.some((v) => v.colorId === c && v.sizeId === s))).length
  const wrong = pr.bad || fo.bad ? DIGITS : lower(pr.irr, fo.irr) ? NOT_HIGHER : null, make = !ro && can('prices.write'), open = vs.find((v) => v.id === cell)
  useWaiting(make && fresh > 0 && (moreC !== null || moreS !== null || price !== null || former !== null), waiting)
  const create = () => work.run(async () => { await write(async () => { await api(`/admin/products/${p.id}/variants`, { method: 'POST', body: { colorIds: pickC, sizeIds: pickS, priceIrr: pr.irr, compareAtIrr: fo.irr } }) }); setMoreC(null); setMoreS(null); setPrice(null); setFormer(null); tell(`${fa(fresh)} تنوع ساخته شد`) })
  // The order of the lists of the shop, not that of making
  const cl = (colors.data ?? []).filter((c) => mineC.includes(c.id)), sl = (system?.sizes ?? []).filter((s) => mineS.includes(s.id)), pick = offered(colors.data, (x) => pickC.includes(x))
  return <section className="card fs" id="s3"><div className="fpart"><h2>۳. رنگ و سایز</h2>{vs.length > 0 && !p.publishedAt && !ro && <Btn k="s t" onClick={() => setChange(true)}>تغییر نظام سایز</Btn>}</div>
    {systems.error ? <Failed error={systems.error} retry={() => void systems.reload()} /> : <>
      {!vs.length && <div className="g2"><Sel label="نظام سایز" value={p.sizeSystemId ?? ''} disabled={ro || small.busy} empty="انتخاب کنید" options={offered(systems.data, (x) => x === p.sizeSystemId).filter((s) => !s.brandId || s.brandId === p.brandId).map((s) => [s.id, s.name] as const)} set={(x) => { setMoreS(null); void small.run(() => patch({ sizeSystemId: x })) }} /></div>}
      {make && system && <><Chips label="رنگ‌ها">{pick.map((c) => <Chip key={c.id} on={pickC.includes(c.id)} set={() => setMoreC(flip(pickC, c.id))}><Swatch hex={c.hex} s={18} />{c.name}</Chip>)}{!pick.length && colors.data && <Go to="/colors" k="s soft" i="plus">ساختن رنگ</Go>}</Chips>
        <Chips label={`سایزهای «${system.name}»`}>{offered(system.sizes, (x) => pickS.includes(x)).map((s) => <Chip key={s.id} on={pickS.includes(s.id)} set={() => setMoreS(flip(pickS, s.id))}>{s.label}</Chip>)}{!system.sizes.length && <Go to="/sizes" k="s soft" i="plus">ساختن سایز</Go>}</Chips>
        {fresh > 0 && <><div className="vtools"><Inp label="قیمت فروش (تومان)" inputMode="numeric" value={price ?? money(same)} set={setPrice} /><Inp label="قیمت پیش از تخفیف (اختیاری)" inputMode="numeric" value={former ?? money(sameF)} set={setFormer} /><Btn k="p" busy={work.busy} disabled={!pr.irr || !!wrong} onClick={() => void create()}>ساختن {fa(fresh)} تنوع تازه</Btn></div>{wrong && <p className="err" role="alert">{wrong}</p>}</>}</>}<Trouble work={work} /><Trouble work={small} />
      {vs.length ? <><p><b>{fa(vs.filter((v) => v.isActive).length)} تنوع</b> فروخته می‌شود. <span className="mu">برای SKU، بارکد، قیمت جدا یا نفروختن، روی خانه بزنید.</span></p><div className="mxw"><table className="mx vb"><thead><tr><th>رنگ</th>{sl.map((s) => <th key={s.id}>{s.label}</th>)}</tr></thead><tbody>{cl.map((c) => <tr key={c.id}><th scope="row"><Swatch hex={c.hex} s={18} /> {c.name}</th>{sl.map((s) => { const v = vs.find((x) => x.colorId === c.id && x.sizeId === s.id); return <td key={s.id}>{v ? <button type="button" className={v.isActive ? same === undefined && v.priceIrr !== vs[0]!.priceIrr ? 'own' : '' : 'none'} aria-haspopup="dialog" onClick={() => setCell(v.id)} aria-label={`${c.name}، ${s.label}: ${v.isActive ? `${irrToToman(v.priceIrr)} تومان` : 'فروخته نمی‌شود'}`}><em>{s.label}</em><b>{v.isActive ? irrToToman(v.priceIrr) : 'نمی‌فروشیم'}</b><small className="ltr">{v.sku}</small></button> : <span className="mu">ندارد</span>}</td> })}</tr>)}</tbody></table></div></>
        : <Empty i="grid" title={!p.sizeSystemId ? 'اول نظام سایز را انتخاب کنید' : !pickC.length ? 'رنگ‌ها را انتخاب کنید' : !pickS.length ? 'حالا سایزها را انتخاب کنید' : 'قیمت را بنویسید و تنوع‌ها را بسازید'}>هر رنگ در هر سایز یک تنوع با کد و موجودی خودش می‌شود.</Empty>}
      <div className="g2"><Sel label="راهنمای سایز" value={form.sizeGuideId} disabled={ro || small.busy} set={(x) => void small.run(() => patch({ sizeGuideId: x }), 'راهنمای سایز ذخیره شد')} empty="همان راهنمای نظام سایز" options={offered(guides.data, (x) => x === form.sizeGuideId).map((g) => [g.id, g.name] as const)} /><div className="fld"><span>تأیید سایز</span><Tog on={p.sizeChecked} disabled={ro || small.busy || (p.sizeChecked && p.status === 'PUBLISHED')} set={(on) => void small.run(() => patch({ sizeChecked: on }))}><span>سایزهای این محصول درست است</span></Tog></div></div></>}
    {open && <One key={open.id} v={open} p={p} write={write} ro={ro} close={() => setCell(null)} hex={colors.data?.find((c) => c.id === open.colorId)?.hex} />}{change && systems.data && <Change p={p} list={systems.data} write={write} close={() => setChange(false)} />}</section>
}

function One({ v, p, write, ro, close, hex }: { v: Variant; p: Product; write: Write; ro: boolean; close: () => void; hex: string | undefined }) {
  const { can } = useSession(), work = useWork(), hist = useApi<PriceChange[]>(`/admin/variants/${v.id}/price-history`), costs = v.costIrr !== undefined, prices = can('prices.write') && p.status !== 'ARCHIVED', buys = costs && can('costs.write') && p.status !== 'ARCHIVED'
  // Only what is touched here is kept here. Everything else follows the server, so a price that a colleague has changed meanwhile is never sent back as it was.
  const [t, setT] = useState<{ sku?: string; bar?: string; w?: string; on?: boolean; price?: string; former?: string; cost?: string }>({}), put = (k: 'sku' | 'bar' | 'w' | 'price' | 'former' | 'cost') => (x: string) => setT((o) => ({ ...o, [k]: x }))
  const sku = t.sku ?? v.sku, bar = t.bar ?? v.barcode ?? '', w = t.w ?? (v.weightG ? fa(v.weightG) : ''), on = t.on ?? v.isActive, price = t.price ?? money(v.priceIrr), former = t.former ?? money(v.compareAtIrr), cost = t.cost ?? money(v.costIrr)
  // An untouched field stays exactly as it is, also one with odd rials in it.
  const pr = price === money(v.priceIrr) ? { irr: v.priceIrr, bad: false } : read(price), fo = former === money(v.compareAtIrr) ? { irr: v.compareAtIrr, bad: false } : read(former), co = cost === money(v.costIrr) ? { irr: v.costIrr ?? null, bad: false } : read(cost)
  const weight = w.trim() ? whole(w) : null, base = code(sku).toUpperCase() !== v.sku || (code(bar).toUpperCase() || null) !== v.barcode || weight !== v.weightG || on !== v.isActive, newPrice = pr.irr !== v.priceIrr || fo.irr !== v.compareAtIrr, newCost = costs && co.irr !== v.costIrr
  const wrong = !code(sku) ? 'SKU خالی است.' : w.trim() && !weight ? 'وزن را به گرم و با عدد بنویسید.' : pr.bad || !pr.irr || fo.bad || co.bad ? DIGITS : lower(pr.irr, fo.irr) ? NOT_HIGHER : null
  const save = async () => {
    const ok = await work.run(() => write(async () => {
      // Three rights, three requests; each goes on from the version of the one before.
      let version = v.version
      if (base) version = (await api<Variant>(`/admin/variants/${v.id}`, { method: 'PUT', body: { sku: code(sku), barcode: code(bar) || null, weightG: weight, isActive: on, version } })).version
      if (newPrice) version = (await api<Variant[]>('/admin/variants/prices', { method: 'PUT', body: { items: [{ id: v.id, version, priceIrr: pr.irr, compareAtIrr: fo.irr }] } }))[0]!.version
      if (newCost) await api('/admin/variants/costs', { method: 'PUT', body: { items: [{ id: v.id, version, costIrr: co.irr }] } })
    }), 'تنوع ذخیره شد')
    if (ok) close()
  }
  return <Drawer title={`${v.colorName}، ${v.sizeLabel}`} sub={p.name} close={close} foot={<><Btn k="p" busy={work.busy} disabled={!!wrong || !(base || newPrice || newCost)} onClick={() => void save()}>ذخیره</Btn><Btn k="t" onClick={close}>انصراف</Btn>{wrong && <span className="mu sm">{wrong}</span>}</>}>
    <section className="card col"><div className="row">{hex && <Swatch hex={hex} s={22} />}<Tog on={on} disabled={ro} set={(x) => setT((o) => ({ ...o, on: x }))}>این تنوع فروخته می‌شود</Tog></div><div className="g2"><Inp label="SKU" dir="ltr" maxLength={40} disabled={ro} value={sku} set={put('sku')} error={work.faults['sku']} /><Inp label="بارکد" dir="ltr" maxLength={32} disabled={ro} value={bar} set={put('bar')} error={work.faults['barcode']} hint={v.barcodeSuspicious && bar === v.barcode ? 'رقم آخر این بارکد با بقیه نمی‌خواند. دوباره نگاه کنید.' : undefined} /></div><Inp label="وزن (گرم)" inputMode="numeric" maxLength={6} disabled={ro} value={w} set={put('w')} error={work.faults['weightG']} /></section>
    <section className="card col"><h3>قیمت (تومان)</h3><div className="g2"><Inp label="قیمت فروش" inputMode="numeric" disabled={!prices} value={price} set={put('price')} /><Inp label="پیش از تخفیف" inputMode="numeric" disabled={!prices} value={former} set={put('former')} /></div>{costs && <Inp secret label={<>{LOCK} قیمت خرید</>} inputMode="numeric" disabled={!buys} value={cost} set={put('cost')} placeholder="ثبت نشده" />}<Trouble work={work} /></section>
    <section className="card"><h3>سابقه‌ی قیمت</h3>{hist.error ? <p className="mu">سابقه گرفته نشد.</p> : !hist.data ? <Loading /> : hist.data.length ? <ul className="mini">{hist.data.map((h, i) => <li key={i} className="row wrap"><Money irr={h.priceIrr} />{h.compareAtIrr && <s className="mu">{irrToToman(h.compareAtIrr)}</s>}{h.costIrr && <span className="mu sm">خرید {irrToToman(h.costIrr)}</span>}<span className="mu sm end">{h.staffName ?? 'سیستم'}، {momentOf(h.at)}</span></li>)}</ul> : <p className="mu">هنوز تغییری ثبت نشده است.</p>}</section></Drawer>
}

function Change({ p, list, write, close }: { p: Product; list: SizeSystem[]; write: Write; close: () => void }) {
  const [to, setTo] = useState(''), [map, setMap] = useState<Record<string, string>>({}), work = useWork(), used = [...new Map(p.variants.map((v) => [v.sizeId, v.sizeLabel]))], next = list.find((s) => s.id === to), ok = !!next && used.every(([id]) => map[id]) && new Set(Object.values(map)).size === used.length
  return <Modal title="تغییر نظام سایز" yes="تغییر بده" busy={work.busy} off={!ok} error={work.text} close={close} sub="هر سایز امروز باید یک سایز در نظام تازه پیدا کند." save={() => work.run(() => write((now) => api<Product>(`/admin/products/${p.id}/size-system`, { method: 'PUT', body: { sizeSystemId: to, sizes: used.map(([from]) => ({ from, to: map[from] })), version: now.version } })), 'نظام سایز عوض شد').then((x) => { if (x) close() })}>
    <Sel label="نظام تازه" value={to} set={(x) => { setTo(x); setMap({}) }} empty="انتخاب کنید" options={offered(list).filter((s) => s.id !== p.sizeSystemId && (!s.brandId || s.brandId === p.brandId)).map((s) => [s.id, s.name] as const)} />{next && used.map(([id, label]) => <Sel key={id} label={`«${label}» می‌شود`} value={map[id] ?? ''} set={(x) => setMap({ ...map, [id]: x })} empty="انتخاب کنید" options={offered(next.sizes).filter((s) => map[id] === s.id || !Object.values(map).includes(s.id)).map((s) => [s.id, s.label] as const)} />)}</Modal>
}

/** One price for all. What is not touched stays as each has it. */
export function Prices({ p, write, ro, waiting }: { p: Product; write: Write; ro: boolean; waiting: (on: boolean) => void }) {
  const { can } = useSession(), vs = p.variants, costs = vs.some((v) => v.costIrr !== undefined), prices = can('prices.write') && !ro, buys = costs && can('costs.write') && !ro, work = useWork()
  const price0 = common(vs.map((v) => v.priceIrr)), former0 = common(vs.map((v) => v.compareAtIrr)), cost0 = common(vs.map((v) => v.costIrr)), [price, setPrice] = useState<string | null>(null), [former, setFormer] = useState<string | null>(null), [cost, setCost] = useState<string | null>(null)
  useWaiting(price !== null || former !== null || cost !== null, waiting)
  if (!vs.length) return null
  const pr = price === null ? null : read(price), fo = former === null ? null : read(former), co = cost === null ? null : read(cost), next = vs.map((v) => ({ v, priceIrr: pr ? pr.irr : v.priceIrr, compareAtIrr: fo ? fo.irr : v.compareAtIrr }))
  const wrong = pr?.bad || fo?.bad || co?.bad ? DIGITS : pr && !pr.irr ? 'قیمت فروش خالی است.' : (pr || fo) && next.some((x) => lower(x.priceIrr, x.compareAtIrr)) ? NOT_HIGHER : null, now = pr ? pr.irr : price0, buy = co ? co.irr : cost0
  const save = () => work.run(() => write(async () => {
    let versions = new Map(vs.map((v) => [v.id, v.version]))
    if (pr || fo) versions = new Map((await api<Variant[]>('/admin/variants/prices', { method: 'PUT', body: { items: next.map((x) => ({ id: x.v.id, version: x.v.version, priceIrr: x.priceIrr, compareAtIrr: x.compareAtIrr })) } })).map((v) => [v.id, v.version]))
    if (co) await api('/admin/variants/costs', { method: 'PUT', body: { items: vs.map((v) => ({ id: v.id, version: versions.get(v.id), costIrr: co.irr })) } })
  }), 'قیمت‌ها ذخیره شد').then((ok) => { if (ok) { setPrice(null); setFormer(null); setCost(null) } })
  const gain = now && buy ? BigInt(now) - BigInt(buy) : null, share = gain !== null ? Number(gain * 1000n / BigInt(now!)) / 10 : 0, many = 'چند قیمت'
  return <section className="card fs" id="s4"><h2>۴. قیمت</h2><div className="g3"><Inp label="قیمت فروش (تومان)" inputMode="numeric" disabled={!prices} value={price ?? money(price0)} set={setPrice} placeholder={price0 === undefined ? many : ''} hint="برای همه‌ی تنوع‌ها" /><Inp label="قیمت پیش از تخفیف" inputMode="numeric" disabled={!prices} value={former ?? money(former0)} set={setFormer} placeholder={former0 === undefined ? many : 'ندارد'} hint="اختیاری" />{costs && <Inp secret label={<>{LOCK} قیمت خرید (تومان)</>} inputMode="numeric" disabled={!buys} value={cost ?? money(cost0)} set={setCost} placeholder={cost0 === undefined ? many : 'ثبت نشده'} hint="فقط مالک و مالی می‌بینند" />}</div>
    {gain !== null && !wrong && <div><div className="pbar" role="img" aria-label={`سود ${fa(Math.round(share))} درصد`}><i style={{ width: `${Math.min(100, Math.max(0, 100 - share))}%` }} /><i style={{ flex: 1 }} /></div><div className="row sp"><span className="mu">خرید {irrToToman(buy!)}</span><b className={gain >= 0n ? 'up' : 'dn'}>{gain >= 0n ? 'سود' : 'زیان'} هر عدد {irrToToman(String(gain < 0n ? -gain : gain))} ({fa(Math.abs(Math.round(share)))}٪)</b></div></div>}
    {wrong && <p className="err" role="alert">{wrong}</p>}<Trouble work={work} />{(prices || buys) && <footer><Btn k={pr || fo || co ? 'p' : ''} busy={work.busy} disabled={!(pr || fo || co) || !!wrong} onClick={() => void save()}>ذخیره‌ی قیمت</Btn>{(pr || fo || co) && <Btn k="t" onClick={() => { setPrice(null); setFormer(null); setCost(null); work.clear() }}>برگرداندن</Btn>}</footer>}</section>
}

export function StockPart({ p }: { p: Product }) {
  const { can } = useSession(), see = can('inventory.read') && p.variants.length > 0, list = useApi<Stock[]>(see ? `/admin/inventory?productId=${p.id}` : null, true), colors = useApi<Color[]>(see ? '/admin/colors' : null), [one, setOne] = useState<Stock | null>(null), [many, setMany] = useState(false), change = can('inventory.adjust')
  if (!can('inventory.read')) return null
  const l = list.data ?? [], sum = l.reduce((a, x) => a + x.onHand, 0), blank = l.length > 0 && l.every((x) => !x.counted)
  return <section className="card fs" id="stock"><div className="fpart"><h2>۵. موجودی</h2>{l.length > 0 && <b>{fa(sum)} عدد</b>}{change && l.length > 0 && <Btn k="s soft" i="plus" onClick={() => setMany(true)}>{blank ? 'ثبت موجودی اولیه' : 'ثبت کالای رسیده'}</Btn>}</div>
    {!see ? <p className="mu">پس از ساختن رنگ و سایز، موجودی هر کدام را این‌جا ثبت کنید.</p> : list.error ? <Failed error={list.error} retry={() => void list.reload()} /> : !list.data ? <Loading /> : <><StockMatrix items={l} colors={colors.data} pick={change ? setOne : undefined} />{blank ? <Note i="box">هنوز موجودی این محصول ثبت نشده است. در فروشگاه «ناموجود» دیده می‌شود.</Note> : change && <p className="mu sm">برای اصلاح، روی خانه بزنید.</p>}</>}
    {one && <Adjust item={l.find((x) => x.variantId === one.variantId) ?? one} close={() => setOne(null)} done={list.reload} />}{many && <Receive items={l.filter((x) => x.isActive)} close={() => setMany(false)} done={list.reload} />}</section>
}
