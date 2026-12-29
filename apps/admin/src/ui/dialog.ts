import { useEffect, useRef } from 'react'

// Everything that floats lies directly in <body>: inside a glass surface "position: fixed" would be measured from that surface.
const stack: { close: () => void; el: HTMLElement; modal: boolean }[] = []
const FOCUS = 'a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled)'
const lock = () => { const on = stack.some((l) => l.modal); document.body.classList.toggle('locked', on); document.getElementById('root')!.inert = on }

document.addEventListener('keydown', (ev) => {
  const top = stack.at(-1)
  if (!top) return
  if (ev.key === 'Escape') { ev.preventDefault(); top.close() }
  if (ev.key !== 'Tab') return
  const all = [...top.el.querySelectorAll<HTMLElement>(FOCUS)].filter((x) => x.getClientRects().length)
  if (!all.length) return
  const i = all.indexOf(document.activeElement as HTMLElement)
  if (ev.shiftKey ? i <= 0 : i === all.length - 1) { ev.preventDefault(); all.at(ev.shiftKey ? -1 : 0)!.focus() }
})

/** One stack: Escape closes the top one, and the focus goes back to where it came from. */
export function useLayer(close: () => void, modal: boolean) {
  const ref = useRef<HTMLDivElement>(null), now = useRef(close)
  useEffect(() => { now.current = close })
  useEffect(() => {
    const el = ref.current!, from = document.activeElement as HTMLElement | null, me = { close: () => now.current(), el, modal }
    stack.push(me); lock()
    if (!el.contains(from)) (el.querySelector<HTMLElement>('[autofocus],[data-first]') ?? el.querySelector<HTMLElement>('input:not([type=hidden]),select,textarea,.mi,a[href],button'))?.focus({ preventScroll: true })
    const out = (ev: PointerEvent) => { if (!modal && stack.at(-1) === me && !el.contains(ev.target as Node) && !from?.contains(ev.target as Node)) me.close() }
    document.addEventListener('pointerdown', out, true)
    return () => { stack.splice(stack.indexOf(me), 1); lock(); document.removeEventListener('pointerdown', out, true); if (from?.isConnected) from.focus({ preventScroll: true }) }
  }, [modal])
  return ref
}

export const useDialog = (close: () => void) => useLayer(close, true)
