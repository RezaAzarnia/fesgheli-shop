import { type MouseEvent, type ReactNode, type Ref, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLayer } from './dialog'
import { Btn, Icon, Ib } from './parts'
import type { IconName } from './paths'
import { ToastContext } from './toast'

type Box = { title: string; sub?: ReactNode; top?: ReactNode; foot?: ReactNode; close: () => void; children: ReactNode; cls?: string }
/** Escape, the cross and a click beside the form are easily a slip: once something was typed or chosen they ask first. "انصراف" says what it does. */
function useSlip(close: () => void, plain = false) {
  const typed = useRef(false), on = () => { typed.current = true }
  return { slip: () => { if (plain || !typed.current || confirm('چیزی که این‌جا نوشته‌اید ذخیره نشده است. بسته شود؟')) close() }, marks: { onInput: on, onClick: (e: MouseEvent) => { if ((e.target as Element).closest('[aria-pressed],[role=switch]')) on() } } }
}
const Frame = ({ kind, ref, marks, title, sub, top, foot, close, children, cls = '' }: Box & { kind: string; ref: Ref<HTMLDivElement>; marks?: ReturnType<typeof useSlip>['marks'] }) => createPortal(<><div className="scrim" onClick={close} />
  <div ref={ref} {...marks} className={`${kind} glass ${cls}`} role="dialog" aria-modal="true" aria-label={title}><header><div className="grow"><h2>{title}</h2>{sub && <div className="mu sm">{sub}</div>}</div>{top}<Ib name="بستن" i="x" onClick={close} /></header><div className="body">{children}</div>{foot && <footer>{foot}</footer>}</div></>, document.body)
export function Drawer(p: Box) { const { slip, marks } = useSlip(p.close); return <Frame {...p} close={slip} marks={marks} kind="drawer" ref={useLayer(slip, true)} /> }
/** The menu of a phone comes from the side on which it stands on a desk: the right. */
export function SideDrawer({ close, children, name }: { close: () => void; children: ReactNode; name: string }) {
  const ref = useLayer(close, true)
  return createPortal(<><div className="scrim" onClick={close} /><div ref={ref} className="side side-m glass" role="dialog" aria-modal="true" aria-label={name}>{children}</div></>, document.body)
}

export type FormProps = Omit<Box, 'foot'> & { save: () => void | Promise<void>; yes?: string; busy?: boolean; danger?: boolean; error?: ReactNode; wide?: boolean; off?: boolean; plain?: boolean }
/** A small form over the page. Enter saves. */
export function Modal({ save, yes = 'ذخیره', busy, danger, error, off, wide, plain, ...p }: FormProps) {
  const { slip, marks } = useSlip(p.close, plain), ref = useLayer(slip, true)
  return createPortal(<><div className="scrim" onClick={slip} />
    <div ref={ref} {...marks} className={`modal glass ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={p.title}><form className="mform" noValidate onSubmit={(e) => { e.preventDefault(); if (!busy && !off) void save() }}><header><div className="grow"><h2>{p.title}</h2>{p.sub && <div className="mu sm">{p.sub}</div>}</div><Ib name="بستن" i="x" onClick={slip} /></header>
      <div className="body">{p.children}{error && <p className="err" role="alert">{error}</p>}</div><footer><Btn type="submit" k={danger ? 'danger' : 'p'} busy={!!busy} disabled={!!off}>{yes}</Btn><Btn k="t" onClick={p.close}>انصراف</Btn></footer></form></div></>, document.body)
}
/** Only something to read, no form. */
export function Info({ foot, ...p }: Box) { return <Frame {...p} foot={foot ?? <Btn onClick={p.close}>بستن</Btn>} kind="modal" ref={useLayer(p.close, true)} /> }

export function Pop({ at, close, children, cls = '', name, side }: { at: HTMLElement; close: () => void; children: ReactNode; cls?: string; name: string; side?: boolean }) {
  const ref = useLayer(close, false), [pos, setPos] = useState<{ left: number; top: number }>()
  useLayoutEffect(() => {
    const el = ref.current!, r = at.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight
    let x = side ? r.left - w - 12 : r.left + r.width / 2 > innerWidth / 2 ? r.right - w : r.left, y = side ? r.top - 6 : r.bottom + 8
    if (y + h > innerHeight - 10) y = side ? innerHeight - h - 10 : Math.max(10, r.top - h - 8)
    x = Math.min(Math.max(10, x), innerWidth - w - 10)
    setPos({ left: x, top: Math.max(10, y) })
  }, [at, side, ref])
  useEffect(() => { addEventListener('resize', close); return () => removeEventListener('resize', close) }, [close])
  return createPortal(<div ref={ref} className={`pop glass ${cls}`} role="dialog" aria-label={name} style={pos ?? { left: 0, top: 0, visibility: 'hidden' }}>{children}</div>, document.body)
}
export type Item = { t: string; i?: IconName; go: () => void; danger?: boolean; on?: boolean }
export function MenuBtn({ name, items, children, cls = 'ib' }: { name: string; items: (Item | false | null | undefined)[]; children: ReactNode; cls?: string }) {
  const [at, setAt] = useState<HTMLElement | null>(null), list = items.filter((x): x is Item => !!x)
  return <><button type="button" className={cls} aria-label={name} title={name} aria-haspopup="menu" aria-expanded={!!at} onClick={(e) => setAt(at ? null : e.currentTarget)}>{children}</button>
    {at && <Pop at={at} close={() => setAt(null)} name={name}><div role="menu" aria-label={name} onKeyDown={(e) => { if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault(); const m = [...e.currentTarget.querySelectorAll<HTMLElement>('.mi')], i = m.indexOf(document.activeElement as HTMLElement); m.at((i + (e.key === 'ArrowDown' ? 1 : -1)) % m.length)?.focus() }}>{list.map((x) => <button type="button" role="menuitem" key={x.t} className={`mi ${x.danger ? 'danger' : ''}`} onClick={() => { setAt(null); x.go() }}>{x.i && <Icon n={x.i} />}<span>{x.t}</span>{x.on && <span className="tick"><Icon n="check" /></span>}</button>)}</div></Pop>}</>
}

export function Toasts({ children }: { children: ReactNode }) {
  const [t, setT] = useState<{ text: string; bad: boolean; n: number } | null>(null)
  useEffect(() => { if (!t) return; const h = setTimeout(() => setT(null), t.bad ? 9000 : 5000); return () => clearTimeout(h) }, [t])
  const [tell] = useState(() => (text: string, bad = false) => setT((x) => ({ text, bad, n: (x?.n ?? 0) + 1 })))
  return <ToastContext value={tell}>{children}{createPortal(<div id="toast" role={t?.bad ? 'alert' : 'status'} aria-live="polite">{t && <div className={`toast glass ${t.bad ? 'bad' : ''}`} key={t.n}><Icon n={t.bad ? 'warn' : 'check'} /><span>{t.text}</span></div>}</div>, document.body)}</ToastContext>
}
