// One listener per event kind; letters are read by key position, so a Persian keyboard works too.
{
  const { S, $, $$, acts, inputs, pages, render, close, stack, go, step } = A
  document.addEventListener('click', (e) => { const el = e.target.closest('[data-do]'); if (!el || el.disabled) return; if (el.dataset.do === 'close-nav') return void close(true); const f = acts[el.dataset.do]; if (f) { if (el.tagName !== 'A') e.preventDefault(); f(el, e) } })
  const inp = (e) => { const el = e.target.closest('[data-in]'); if (!el) return; if (e.type === 'change' && !/checkbox|radio|select-one|file/.test(el.type)) return; if (e.type === 'input' && /checkbox|radio|select-one/.test(el.type)) return; inputs[el.dataset.in]?.(el, e) }
  document.addEventListener('input', inp); document.addEventListener('change', inp)
  document.addEventListener('contextmenu', (e) => { const r = e.target.closest('.row[data-id]'), b = r && $('.end [data-do]', r); if (!b) return; e.preventDefault(); acts[b.dataset.do](b, e, { x: e.clientX, y: e.clientY }) })
  document.addEventListener('submit', (e) => e.preventDefault())
  let g = 0
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') { e.preventDefault(); return A.palette() }
    if (e.key === 'Escape') { if (stack.length) { e.preventDefault(); return close() } if (A.closeFly()) return; if (S.quick) { S.quick = null; return render() } const a = $('.detail .dbar a.ib'); if (a) return go(a.getAttribute('href').slice(1)); return }
    if (stack.length) { if (e.key === 'Tab') { const l = A.focusables(stack.at(-1).el), i = l.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === l.length - 1) { e.preventDefault(); l.at(e.shiftKey ? -1 : 0)?.focus() } } return }
    if (e.target.closest('input:not([type=checkbox]),select,textarea') || e.ctrlKey || e.metaKey || e.altKey || document.body.classList.contains('bare')) return
    if (g && Date.now() - g < 900) { g = 0; const it = A.groups.flatMap((x) => x.items).find((i) => i?.[2] && `Key${i[2]}` === e.code); if (it) { e.preventDefault(); return go(it[0]) } }
    const id = S.nav?.open ?? document.activeElement?.closest?.('.row')?.dataset.id
    if (e.code === 'KeyG') g = Date.now()
    else if (e.code === 'KeyJ') step(1)
    else if (e.code === 'KeyK') step(-1)
    else if (e.code === 'KeyC') go('products/new')
    else if (e.code === 'KeyX' && id) $(`#pk-${CSS.escape(id)}`)?.click()
    else if (e.code === 'KeyE' && id && $('#view').className === 'p-products') { acts['p-quick']({ dataset: { v: id } }) }
    else if (e.key === '?' || e.key === '؟') A.keys()
    else if (e.code === 'Slash') { const s = $('#view .sf input'); if (s) { e.preventDefault(); s.focus() } }
  })
  addEventListener('hashchange', () => { if (location.hash === '#view') return; S.nav = null; S.quick = null; while (stack.length) close(); render() })
  $('#skip').onclick = (e) => { e.preventDefault(); $('#view').focus() }
  let w = innerWidth; addEventListener('resize', () => { if (innerWidth !== w) { w = innerWidth; render() } })
  render()
}
