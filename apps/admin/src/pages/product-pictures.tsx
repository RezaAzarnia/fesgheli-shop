import { useEffect, useRef, useState } from 'react'
import { api, ApiError } from '../lib/api'
import { fa } from '../lib/format'
import { say } from '../lib/messages'
import { FAILURES, upload } from '../lib/picture'
import type { Product, ProductMedia } from '../lib/types'
import { useWork } from '../lib/use'
import { MenuBtn, Modal } from '../ui/layers'
import { Btn, Icon, Inp, Sel } from '../ui/parts'
import { useToast } from '../ui/toast'
import type { Write } from './product-form'
import { pictureOf, Trouble } from './shared'

const MOST = 20
type Sent = { key: number; name: string; fault: string | null }
const items = (l: ProductMedia[]) => l.map((m) => ({ mediaId: m.id, colorId: m.colorId, altText: m.altText }))
let count = 0

export function Pictures({ p, write, ro, waiting }: { p: Product; write: Write; ro: boolean; waiting: (on: boolean) => void }) {
  const [sent, setSent] = useState<Sent[]>([]), [over, setOver] = useState(false), [open, setOpen] = useState<string | null>(null), work = useWork(), tell = useToast(), here = useRef(true), input = useRef<HTMLInputElement>(null), under = useRef(0)
  useEffect(() => { here.current = true; return () => { here.current = false } }, [])
  const put = (change: (l: ProductMedia[]) => ProductMedia[]) => write((now) => api<Product>(`/admin/products/${now.id}/media`, { method: 'PUT', body: { items: items(change(now.media)), version: now.version } }))
  const send = async (files: File[]) => {
    const l = files.slice(0, Math.max(0, MOST - p.media.length - sent.length)).map((file) => ({ file, key: ++count }))
    if (l.length < files.length) tell(`هر محصول تا ${fa(MOST)} عکس دارد. ${fa(files.length - l.length)} عکس فرستاده نشد.`, true)
    if (!l.length) return
    setSent((s) => [...s, ...l.map(({ file, key }) => ({ key, name: file.name, fault: null }))]); under.current++; waiting(true)
    // One after the other: they keep their order, and a phone line is not split.
    for (const { file, key } of l) {
      if (!here.current) break
      let fault: string | null = null
      try {
        const m = await upload(file, () => here.current)
        if (m.status === 'READY') await put((x) => x.some((y) => y.id === m.id) ? x : [...x, { ...m, colorId: null, altText: null }])
        else fault = m.status === 'FAILED' ? FAILURES[m.failure ?? ''] ?? 'عکس آماده نشد.' : 'آماده شدن عکس طول کشید. دوباره بفرستید.'
      } catch (e) { if (!(e instanceof ApiError)) throw e; fault = say(e) }
      if (here.current) setSent((s) => fault ? s.map((x) => x.key === key ? { ...x, fault } : x) : s.filter((x) => x.key !== key))
    }
    if (--under.current === 0 && here.current) waiting(false)
  }
  const swap = (i: number, to: number) => void work.run(() => put((l) => { const n = [...l], [m] = n.splice(i, 1); n.splice(to, 0, m!); return n }))
  const shown = p.media.find((m) => m.id === open), full = p.media.length + sent.length >= MOST
  return <section className="card fs" id="s2"><div className="fpart"><h2>۲. عکس‌ها</h2>{p.media.length > 0 && <span className="mu sm">{fa(p.media.length)} از {fa(MOST)}</span>}</div>
    <div className={`phs ${over ? 'dz' : ''}`} onDragOver={(e) => { if (!ro) { e.preventDefault(); setOver(true) } }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); if (!ro) void send([...e.dataTransfer.files]) }}>
      {p.media.map((m, i) => <figure key={m.id} className={i ? '' : 'main'}>{pictureOf(m) ? <img src={pictureOf(m)!} alt={m.altText ?? `عکس ${fa(i + 1)}`} /> : <span className="ph none" style={{ width: '100%', height: '100%' }}><Icon n="image" /></span>}{i === 0 ? <figcaption className="glass">عکس اصلی</figcaption> : m.colorId && <figcaption className="glass">{p.variants.find((x) => x.colorId === m.colorId)?.colorName}</figcaption>}
        {!ro && <div className="pa glass"><MenuBtn name={`کارهای عکس ${fa(i + 1)}`} items={[i > 0 && { t: 'عکس اصلی شود', i: 'check', go: () => swap(i, 0) }, i > 0 && { t: 'یکی جلوتر', i: 'up', go: () => swap(i, i - 1) }, i < p.media.length - 1 && { t: 'یکی عقب‌تر', i: 'fall', go: () => swap(i, i + 1) }, { t: 'رنگ و توضیح عکس', i: 'edit', go: () => setOpen(m.id) }, { t: 'برداشتن', i: 'x', danger: true, go: () => void work.run(() => put((l) => l.filter((x) => x.id !== m.id)), 'عکس برداشته شد') }]}><Icon n="dots" /></MenuBtn></div>}</figure>)}
      {sent.map((s) => <figure key={s.key} className={`wait ${s.fault ? 'bad' : ''}`} role={s.fault ? 'alert' : 'status'}>{s.fault ? <Icon n="warn" s={24} /> : <span className="spin" />}<span>{s.fault ?? 'در حال آماده شدن'}</span><small className="cut" dir="auto">{s.name}</small>{s.fault && <Btn k="s" onClick={() => setSent((x) => x.filter((y) => y.key !== s.key))}>بستن</Btn>}</figure>)}
      {!ro && !full && <button type="button" className="phadd" onClick={() => input.current!.click()}><Icon n="image" s={24} /><b>افزودن عکس</b><small className="mu">چند عکس با هم هم می‌شود</small></button>}</div>
    <input ref={input} type="file" accept="image/*" multiple hidden aria-label="فایل عکس" onChange={(e) => { void send([...(e.target.files ?? [])]); e.target.value = '' }} />
    {!p.media.length && !sent.length && <p className="mu sm">عکس خود کالا را بگذارید، نه عکس سایت دیگر. عکس اول در فهرست فروشگاه دیده می‌شود.</p>}<Trouble work={work} />
    {shown && <About p={p} m={shown} close={() => setOpen(null)} save={(x) => put((l) => l.map((m) => m.id === shown.id ? { ...m, ...x } : m))} />}</section>
}
function About({ p, m, close, save }: { p: Product; m: ProductMedia; close: () => void; save: (x: { colorId: string | null; altText: string | null }) => Promise<unknown> }) {
  const [color, setColor] = useState(m.colorId ?? ''), [alt, setAlt] = useState(m.altText ?? ''), work = useWork(), colors = [...new Map(p.variants.map((v) => [v.colorId, v.colorName]))]
  return <Modal title="رنگ و توضیح عکس" busy={work.busy} error={work.text} close={close} save={() => work.run(() => save({ colorId: color || null, altText: alt.trim() || null }), 'عکس ذخیره شد').then((ok) => { if (ok) close() })}><img className="bigimg" src={pictureOf(m, 640) ?? ''} alt="" />
    <Sel label="این عکس کدام رنگ را نشان می‌دهد؟" value={color} set={setColor} empty="همه‌ی رنگ‌ها" options={colors} hint={colors.length ? undefined : 'پس از ساختن رنگ و سایز می‌توانید انتخاب کنید.'} /><Inp label="توضیح عکس" maxLength={160} value={alt} set={setAlt} hint="برای کسی که عکس را نمی‌بیند، و برای گوگل." placeholder={`مثلاً ${p.name} روی پارچه‌ی سفید`} /></Modal>
}
