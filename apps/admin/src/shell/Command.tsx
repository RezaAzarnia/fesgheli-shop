import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router'
import { useSession } from '../lib/session'
import type { Page, Summary } from '../lib/types'
import { useApi, useLater } from '../lib/use'
import { useDialog } from '../ui/dialog'
import { Icon, Pic, State } from '../ui/parts'
import type { NavPage, Section } from './nav'

const norm = (t: string) => t.replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\u200c/g, ' ').toLowerCase()
/** Ctrl K: pages by name, products by whatever the server finds. */
export function Command({ close, list }: { close: () => void; list: Section[] }) {
  const { can } = useSession(), go = useNavigate(), [q, setQ] = useState(''), [at, setAt] = useState(0), asked = useLater(q.trim(), 200), ref = useDialog(close)
  const found = useApi<Page<Summary>>(can('catalog.read') && asked.length > 1 ? `/admin/products?pageSize=6&q=${encodeURIComponent(asked)}` : null)
  const pages = list.flatMap((s) => (s.pages ?? (s.to ? [{ to: s.to, title: s.title, need: '' }] : [])).map((p: NavPage) => ({ ...p, icon: s.icon }))).filter((p) => norm(q).split(/\s+/).every((w) => norm(`${p.title} ${p.words ?? ''}`).includes(w))).slice(0, q ? 6 : 9)
  const goods = q.trim() ? (found.data?.items ?? []) : [], hits = [...pages.map((p) => p.to), ...goods.map((p) => `/products/${p.id}`)], pick = (to: string) => { close(); void go(to) }
  const cls = (i: number) => ({ className: `it ${i === at ? 'on' : ''}`, role: 'option', 'aria-selected': i === at, id: `hit${i}`, tabIndex: -1 })
  return createPortal(<><div className="scrim" onClick={close} /><div ref={ref} className="cmd glass" role="dialog" aria-modal="true" aria-label="جست‌وجو"><div className="in"><Icon n="search" s={20} />
    <input data-first role="combobox" aria-expanded="true" aria-controls="res" aria-activedescendant={`hit${at}`} aria-label="جست‌وجوی صفحه یا محصول" placeholder="نام صفحه، محصول، SKU یا بارکد" autoComplete="off" maxLength={100} value={q} onChange={(e) => { setQ(e.target.value); setAt(0) }}
      onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (hits.length) setAt((at + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length) } if (e.key === 'Enter' && hits[at]) pick(hits[at]) }} /><kbd>Esc</kbd></div>
    <div className="res" id="res" role="listbox" aria-label="نتیجه‌ها">{pages.length > 0 && <h3>صفحه‌ها</h3>}{pages.map((p, i) => <button type="button" key={p.to} {...cls(i)} onClick={() => pick(p.to)}><Icon n={p.icon} /><span>{p.title}</span></button>)}
      {goods.length > 0 && <h3>محصول‌ها</h3>}{goods.map((p, i) => <button type="button" key={p.id} {...cls(pages.length + i)} onClick={() => pick(`/products/${p.id}`)}><Pic url={p.imageUrl} s={36} /><span className="grow cut">{p.name}</span><State s={p.status} /></button>)}
      {!hits.length && <div className="empty"><Icon n="search" s={26} /><b>{found.loading || asked !== q.trim() ? 'در حال جست‌وجو' : 'چیزی پیدا نشد'}</b></div>}</div></div></>, document.body)
}
