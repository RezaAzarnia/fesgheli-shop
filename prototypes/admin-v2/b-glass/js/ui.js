// Everything that floats: popover, menu, drawer, modal, command search, toast. One stack: Escape closes the top one, focus goes back to its opener.
(() => {
  const { $, $$, ic, e, act } = B, stack = [], L = () => $('#layers')
  const close = (all) => { do { const l = stack.pop(); if (!l) return; l.el.remove(); l.scrim?.remove(); l.opener?.setAttribute?.('aria-expanded', 'false'); if (!l.opener?.hasAttribute?.('aria-haspopup')) l.opener?.removeAttribute?.('aria-expanded'); document.body.classList.toggle('locked', stack.some((x) => x.scrim)); if (l.opener?.isConnected) l.opener.focus({ preventScroll: true }); l.done?.() } while (all && stack.length) }
  const push = (el, o = {}) => {
    const l = { el, opener: o.opener ?? document.activeElement, done: o.done, kind: o.kind }
    if (o.scrim) { l.scrim = document.createElement('div'); l.scrim.className = 'scrim'; l.scrim.onclick = () => close(); L().append(l.scrim); document.body.classList.add('locked') }
    if (o.kind === 'pop') l.opener?.setAttribute('aria-expanded', 'true')
    L().append(el); stack.push(l); (el.querySelector('[autofocus]') ?? el.querySelector('input:not([type=hidden]),.mi,select,textarea,a,button'))?.focus({ preventScroll: true }); return el
  }
  const node = (cls, html, a = {}) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; for (const k in a) d.setAttribute(k, a[k]); return d }
  const pop = (opener, html, o = {}) => {
    if (stack.at(-1)?.kind === 'pop') { const same = stack.at(-1).opener === opener; close(); if (same) return }
    const el = push(node('pop glass ' + (o.cls ?? ''), html, { role: o.role ?? 'dialog', 'aria-label': o.name ?? opener?.getAttribute('aria-label') ?? opener?.textContent.trim() ?? 'منو' }), { opener, kind: 'pop' })
    const r = o.at ? { left: o.at.x, right: o.at.x, top: o.at.y, bottom: o.at.y } : opener.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight
    let x = o.at ? r.right - w : (r.left + r.right) / 2 > innerWidth / 2 ? r.right - w : r.left, y = r.bottom + (opener?.closest?.('.bar') && !o.at ? 18 : 8)
    if (y + h > innerHeight - 10) y = Math.max(10, r.top - h - 8)
    el.style.left = Math.min(Math.max(10, x), innerWidth - w - 10) + 'px'; el.style.top = y + 'px'; return el
  }
  // items: [label, icon, do, {danger, on}] or null for a gap
  const menu = (opener, items, o = {}) => pop(opener, items.filter(Boolean).map(([t, i, d, x = {}]) => `<button type="button" role="menuitem" class="mi ${x.danger ? 'danger' : ''}" data-do="menu:${e(d)}">${i ? ic(i) : ''}<span>${t}</span>${x.on ? `<span class="tick">${ic('check')}</span>` : ''}</button>`).join(''), { role: 'menu', ...o })
  act.menu = (d, el, ev) => { const o = stack.at(-1)?.opener; close(); const [n, ...r] = d.split(':'); act[n]?.(r.join(':'), o?.isConnected ? o : document.body, ev) }
  const drawer = (title, body, foot = '', o = {}) => push(node('drawer glass ' + (o.cls ?? ''), `<header><div class="grow"><h2>${title}</h2>${o.sub ? `<div class="mu sm">${o.sub}</div>` : ''}</div>${o.top ?? ''}<button type="button" class="ib" aria-label="بستن" data-do="close">${ic('x')}</button></header><div class="body">${body}</div>${foot ? `<footer>${foot}</footer>` : ''}`, { role: 'dialog', 'aria-modal': 'true', 'aria-label': title.replace(/<[^>]+>/g, '') }), { scrim: true, kind: 'drawer', ...o })
  const modal = (title, body, foot = '', o = {}) => push(node('modal glass', `<header><h2 class="grow">${title}</h2><button type="button" class="ib" aria-label="بستن" data-do="close">${ic('x')}</button></header><div class="body">${body}</div><footer>${foot}</footer>`, { role: 'dialog', 'aria-modal': 'true', 'aria-label': title.replace(/<[^>]+>/g, '') }), { scrim: true, kind: 'modal', ...o })
  let after
  const ask = (title, text, yes, fn, o = {}) => { after = fn; return modal(title, `<p>${text}</p>`, `${B.btn(yes, 'yes', { k: 'p', a: 'autofocus' })}${B.btn('انصراف', 'close', { k: 't' })}`, o) }
  act.yes = () => { const f = after; close(); f?.() }
  const toast = (t, undo) => { const d = node('toast glass', `${ic('check')}<span>${t}</span>${undo ? '<button type="button" class="link">برگرداندن</button>' : ''}`); $('#toast').replaceChildren(d); if (undo) d.querySelector('button').onclick = () => { undo(); d.remove() }; setTimeout(() => d.remove(), 5000) }
  act.close = () => close()
  act.toast = (t) => toast(t)
  addEventListener('keydown', (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && (ev.code === 'KeyK')) { ev.preventDefault(); if ($('.cmd')) close(); else act.search('', document.activeElement); return }
    const top = stack.at(-1); if (!top) return
    if (ev.key === 'Escape') { ev.preventDefault(); close() }
    if (ev.key === 'Tab') { const f = $$('a[href],button:not(:disabled),input,select,textarea', top.el).filter((x) => x.offsetParent !== null || getComputedStyle(x).position === 'fixed'); if (!f.length) return; const i = f.indexOf(document.activeElement); if (ev.shiftKey ? i <= 0 : i === f.length - 1) { ev.preventDefault(); f.at(ev.shiftKey ? -1 : 0).focus() } }
    if (top.el.getAttribute('role') === 'menu' && /Arrow(Up|Down)/.test(ev.key)) { ev.preventDefault(); const m = $$('.mi', top.el), i = m.indexOf(document.activeElement); m.at((i + (ev.key === 'ArrowDown' ? 1 : -1)) % m.length)?.focus() }
  })
  addEventListener('pointerdown', (ev) => { const t = stack.at(-1); if (t?.kind === 'pop' && !t.el.contains(ev.target) && !t.opener?.contains?.(ev.target)) close() }, true)
  addEventListener('resize', () => { if (stack.at(-1)?.kind === 'pop') close() })

  // Search: pages, products, orders, actions
  let hits = [], at = 0
  const DO = [['ثبت محصول تازه', 'plus', 'go:products/new'], ['ثبت سفارش', 'bag', 'neworder'], ['اصلاح موجودی', 'swap', 'pickstock'], ['ورود اکسل', 'upload', 'go:products/excel'], ['شروع انبارگردانی', 'count', 'go:stock/count']]
  const results = (q) => {
    const row = (html, d) => { hits.push(d); return `<button type="button" class="it" role="option" id="hit${hits.length - 1}" data-do="hit:${hits.length - 1}" tabindex="-1">${html}</button>` }
    hits = []; at = 0; let h = ''
    const sec = (t, l) => { if (l.length) h += `<h3>${t}</h3>` + l.join('') }
    const m = (t) => !q || B.has(t, q)
    sec('کارها', DO.filter(([t]) => m(t)).map(([t, i, d]) => row(`${ic(i)}<span>${t}</span>`, d)))
    if (q) sec('محصول‌ها', B.D.products.filter((p) => m(p.name + ' ' + p.id + ' ' + p.category + ' ' + p.variants.map((v) => v.sku).join(' '))).slice(0, 5).map((p) => row(`${B.img(p, 36)}<span class="grow cut">${p.name}</span><span class="mu sm">موجودی ${B.fa(p.stock)}</span>`, 'quick:' + p.id)))
    if (q) sec('سفارش‌ها', B.D.orders.filter((o) => m(o.no + ' ' + o.customer)).slice(0, 5).map((o) => row(`${ic('bag')}<span class="grow">${B.dg(o.no)}، ${o.customer}</span>${B.st(o.status)}`, 'peek:' + o.no)))
    sec('صفحه‌ها', Object.entries(B.pages).filter(([r, p]) => p.title && !p.hidden && (q ? m(p.title + ' ' + (p.words ?? '')) : ['dashboard', 'products', 'stock', 'orders'].includes(r))).slice(0, 7).map(([r, p]) => row(`${ic(p.icon ?? 'next')}<span>${p.title}</span>`, 'go:' + r)))
    return h || `<div class="empty">${ic('search', 26)}<b>چیزی با «${e(q)}» پیدا نشد</b><span>نام محصول، شماره‌ی سفارش یا نام مشتری را بنویسید.</span></div>`
  }
  const mark = () => { $$('.cmd .it').forEach((x, i) => { x.classList.toggle('on', i === at); x.setAttribute('aria-selected', i === at) }); $('.cmd .on')?.scrollIntoView({ block: 'nearest' }); $('.cmd input').setAttribute('aria-activedescendant', 'hit' + at) }
  act.search = (_, opener) => {
    const el = push(node('cmd glass', `<div class="in">${ic('search', 20)}<input role="combobox" aria-expanded="true" aria-controls="res" aria-label="جست‌وجو در همه‌جا" placeholder="صفحه، محصول، شماره‌ی سفارش یا مشتری" autocomplete="off"><kbd>Esc</kbd></div><div class="res" id="res" role="listbox" aria-label="نتیجه‌ها">${results('')}</div>`, { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'جست‌وجو' }), { scrim: true, kind: 'cmd', opener }); mark()
    const i = $('input', el); i.oninput = () => { $('.res', el).innerHTML = results(i.value.trim()); mark() }
    i.onkeydown = (ev) => { if (/Arrow(Up|Down)/.test(ev.key) && hits.length) { ev.preventDefault(); at = (at + (ev.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length; mark() } if (ev.key === 'Enter' && hits[at]) act.hit(at) }
  }
  act.hit = (i) => { const d = hits[i]; close(); const [n, ...r] = d.split(':'); act[n]?.(r.join(':'), $('.find') ?? document.body) }
  Object.assign(B, { close, pop, menu, drawer, modal, ask, toast, layers: stack })
})()
