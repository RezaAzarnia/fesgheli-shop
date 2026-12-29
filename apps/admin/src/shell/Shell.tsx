import { Suspense, useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router'
import { ApiError } from '../lib/api'
import { fa } from '../lib/format'
import { say } from '../lib/messages'
import { ROLE_NAMES, useSession } from '../lib/session'
import { MenuBtn, Pop, SideDrawer } from '../ui/layers'
import { Ib, Icon, Loading } from '../ui/parts'
import { useToast } from '../ui/toast'
import { Command } from './Command'
import { Logo } from './Logo'
import { allowed, hereOf, type Section } from './nav'

const FOLD = 'fesgheli-admin-menu'
const remembered = () => { try { const v = localStorage.getItem(FOLD); return v === null ? innerWidth < 1200 : v === 'folded' } catch { return false } }

function Menu({ list, folded, go }: { list: Section[]; folded: boolean; go?: () => void }) {
  const path = useLocation().pathname, here = hereOf(path), [open, setOpen] = useState<string | null>(here.section), [fly, setFly] = useState<{ s: Section; at: HTMLElement } | null>(null)
  const [seen, setSeen] = useState(path)
  if (seen !== path) { setSeen(path); setOpen(here.section); setFly(null) }
  const link = (p: { to: string; title: string }) => <Link key={p.to} to={p.to} className={here.page === p.to ? 'on' : ''} aria-current={here.page === p.to ? 'page' : undefined} onClick={go}>{p.title}</Link>
  return <><nav className="smenu" aria-label="منوی اصلی"><ul>{list.map((s) => {
    const on = here.section === s.key && (s.key !== 'home' || path === '/')
    if (s.later) return <li key={s.key}><span className="sitem later0" aria-disabled="true" title={folded ? `${s.title}، در دست توسعه` : undefined}><Icon n={s.icon} s={20} /><span className="st0">{s.title}</span><em>در دست توسعه</em></span></li>
    if (!s.pages) return <li key={s.key}><Link to={s.to!} className={`sitem ${on ? 'on' : ''}`} aria-current={on ? 'page' : undefined} title={folded ? s.title : undefined} onClick={go}><Icon n={s.icon} s={20} /><span className="st0">{s.title}</span></Link></li>
    const wide = !folded && open === s.key
    return <li key={s.key} className={on ? 'has' : ''}><button type="button" className={`sitem ${on ? (folded || !wide ? 'on' : 'in') : ''}`} aria-expanded={folded ? fly?.s.key === s.key : wide} aria-haspopup={folded ? 'dialog' : undefined} title={folded ? s.title : undefined}
      onClick={(e) => folded ? setFly(fly?.s.key === s.key ? null : { s, at: e.currentTarget }) : setOpen(wide ? null : s.key)}><Icon n={s.icon} s={20} /><span className="st0">{s.title}</span><span className="arr"><Icon n="down" s={15} /></span></button>
      <div className={`ssub ${wide ? 'open' : ''}`} inert={!wide}><div>{s.pages.map(link)}</div></div></li>
  })}</ul></nav>
    {fly && <Pop at={fly.at} side close={() => setFly(null)} name={fly.s.title} cls="fly"><h3>{fly.s.title}</h3>{fly.s.pages!.map(link)}</Pop>}</>
}

export default function Shell() {
  const { me, can, signOut } = useSession(), tell = useToast(), go = useNavigate(), at = useLocation(), list = allowed(can), [folded, setFolded] = useState(remembered), [phone, setPhone] = useState(false), [find, setFind] = useState(false), view = useRef<HTMLElement>(null), first = useRef(true)
  const fold = () => { setFolded(!folded); try { localStorage.setItem(FOLD, folded ? 'open' : 'folded') } catch { /* a private window: only this visit */ } }
  useEffect(() => { if (first.current) { first.current = false; return } scrollTo(0, 0); view.current?.focus({ preventScroll: true }) }, [at.pathname])
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') { e.preventDefault(); const under = document.getElementById('root')!.inert; setFind((x) => !x && !under) } }
    addEventListener('keydown', key); return () => removeEventListener('keydown', key)
  }, [])
  const quick = [can('catalog.write') && { t: 'محصول تازه', i: 'shirt' as const, go: () => go('/products/new') }, can('inventory.adjust') && { t: 'اصلاح موجودی', i: 'swap' as const, go: () => go('/stock') }, can('catalog.import') && { t: 'ورود اکسل', i: 'upload' as const, go: () => go('/excel') }]
  const account = [{ t: 'حساب من', i: 'user' as const, go: () => go('/account') }, { t: 'خروج', i: 'out' as const, go: () => void signOut().catch((e: unknown) => { if (!(e instanceof ApiError)) throw e; tell(`هنوز از پنل بیرون نرفته‌اید. ${say(e)}`, true) }) }]
  return <div className={`app ${folded ? 'folded' : ''}`}><a className="skip" href="#view" onClick={(e) => { e.preventDefault(); view.current?.focus() }}>رفتن به محتوای صفحه</a>
    <div className="light" aria-hidden="true"><i /><i /><i /></div>
    <aside className="side glass"><div className="shead"><Link to="/" aria-label="فسقلی، داشبورد"><Logo /></Link><Ib className="foldb" name={folded ? 'باز کردن منو' : 'جمع کردن منو'} i="fold" aria-expanded={!folded} onClick={fold} /></div><Menu list={list} folded={folded} /></aside>
    <div className="main"><header id="top"><div className="bar glass"><Ib className="mb" name="باز کردن منو" i="menu" aria-haspopup="dialog" aria-expanded={phone} onClick={() => setPhone(true)} /><span className="mlogo"><Logo /></span>
      <button type="button" className="find" aria-label="جست‌وجو، Ctrl K" onClick={() => setFind(true)}><Icon n="search" /><span>جست‌وجوی صفحه یا محصول</span><kbd>Ctrl K</kbd></button><span className="grow" />
      {quick.some(Boolean) && <MenuBtn name="کار تازه" items={quick}><Icon n="plus" /></MenuBtn>}
      <span className="who"><b>{me.fullName}</b><small>{ROLE_NAMES[me.role] ?? me.role}</small></span><MenuBtn name="حساب من" cls="me" items={account}>{[...me.fullName][0] ?? fa(1)}</MenuBtn></div></header>
      <main id="view" ref={view} tabIndex={-1}><Suspense fallback={<Loading />}><div className="page" key={at.pathname}><Outlet /></div></Suspense></main></div>
    {phone && <SideDrawer name="منوی اصلی" close={() => setPhone(false)}><div className="shead"><Logo /><Ib name="بستن منو" i="x" onClick={() => setPhone(false)} /></div><Menu list={list} folded={false} go={() => setPhone(false)} /></SideDrawer>}
    {find && <Command close={() => setFind(false)} list={list} />}</div>
}
