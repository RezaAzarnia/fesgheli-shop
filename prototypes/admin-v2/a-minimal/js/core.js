// Helpers shared by every page: text, numbers, icons, routes, layers (dialog, drawer, menu), the split view.
window.A = (() => {
  const D = window.DEMO, S = {}, pages = {}, acts = {}, inputs = {}
  const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)]
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const latin = (t) => String(t ?? '').replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
  const num = (t) => { const x = latin(t).replace(/[^\d.-]/g, ''); return x === '' || x === '-' ? NaN : Number(x) }
  const norm = (t) => latin(t).toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\u200c\s]+/g, ' ').trim()
  const fa = D.fa, fd = D.faDigits, pct = (x) => `${fa(Math.round(x * 100))}٪`
  const toman = (n) => `${fa(n)} <small>تومان</small>`
  const cname = (c) => String(c).replace(/\s*\(.*\)/, '')
  const P = { // one family: 24 box, 1.5 stroke
    tag: 'M4 11.5V4h7.5l8.500 8.500-7.500 7.500zM8 8h.01', chart: 'M4.500 19.500h15M7 16v-4M12 16V6M17 16V9',
    sun: 'M12 7.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4', bag: 'M5 8h14l1 12.5H4zM8.5 10.5V7a3.5 3.5 0 0 1 7 0v3.5', shirt: 'M8.5 3.5 3 6.5 5 11l2-1v10.5h10V10l2 1 2-4.5-5.5-3a3.5 3.5 0 0 1-7 0', box: 'M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5zM3.5 7.5 12 12l8.5-4.5M12 12v9', cart: 'M3 4h2.5l2 11.5h10.5L20 7.5H6.3M9 20.2h.01M17 20.2h.01', coin: 'M4 19.5h16M6 16V10M10.7 16V5M15.3 16v-7M20 16V7.5', cog: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
    search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14M16.2 16.2 20.5 20.5', plus: 'M12 5v14M5 12h14', bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4', x: 'M6 6l12 12M18 6 6 18', check: 'M5 12.5 10 17.5 19.5 7', more: 'M5.500 11.300a.7.7 0 1 1 0 1.400.7.7 0 0 1 0-1.400M12 11.300a.7.7 0 1 1 0 1.400.7.7 0 0 1 0-1.400M18.500 11.300a.7.7 0 1 1 0 1.400.7.7 0 0 1 0-1.400', back: 'M9 5l7 7-7 7', fwd: 'M15 5l-7 7 7 7', down: 'M6 9.5l6 6 6-6', up: 'M6 14.5l6-6 6 6', pin: 'M9 4h6l-1 6 3 3.5H7L10 10zM12 13.5V20', filter: 'M4 6.5h16M7 12h10M10 17.5h4', sort: 'M8 5v14M8 19l-3-3M8 19l3-3M16 19V5M16 5l-3 3M16 5l3 3', lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12M12 9.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5', off: 'M4 4l16 16M9.5 6A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3 3.7M6 7.8A15 15 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4-1', file: 'M6 3.5h8l4 4V20.5H6zM14 3.5v4h4', edit: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3', image: 'M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 9h.01', truck: 'M3 6h11v11H3zM14 10h4l3 3.5V17h-7M7 19.5h.01M17.5 19.5h.01', undo: 'M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-4', users: 'M9 4.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 5a3.3 3.3 0 0 1 0 6.3M18 14.5c2.3.8 3.5 2.700 3.500 5.500', menu: 'M4 7h16M4 12h16M4 17h16', key: 'M8 11a4 4 0 1 1 0 8 4 4 0 0 1 0-8M11 12.500 20 4M16.500 7.500 19 10', grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01', phone: 'M7 3h10v18H7zM11 18h2',
  }
  const icon = (n, s = 18) => `<svg class="i" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[n]}"/></svg>`
  const kbd = (k) => `<kbd>${k}</kbd>`
  const later = '<span class="later">فاز بعد</span>'
  const img = (p, s = 36) => `<img class="th" src="${p.image}" alt="" width="${s}" height="${s}" loading="lazy">`
  const sw = (hex, name) => `<i class="sw" style="background:${hex}"${name ? ` title="${esc(name)}"` : ''}></i>`
  const STATE = { published: ['منتشرشده', 'on'], draft: ['پیش‌نویس', 'half'], archived: ['بایگانی', 'off'] }
  const OS = { new: 'wait', packing: 'half', ready: 'go', shipped: 'on', delivered: 'done', cancelled: 'off' }
  const dot = (cls, text) => `<span class="st ${cls}">${text}</span>`
  const state = (p) => dot(STATE[p.status][1], STATE[p.status][0]), ostate = (o) => dot(OS[o.status], D.STATUS[o.status])
  const btn = (label, act, o = {}) => `<button type="button" class="btn ${o.cls ?? ''}" data-do="${act}"${o.v !== undefined ? ` data-v="${esc(o.v)}"` : ''}${o.id ? ` id="${o.id}"` : ''}${o.off ? ' disabled' : ''}${o.title ? ` title="${o.title}"` : ''}>${o.icon ? icon(o.icon, 16) : ''}${label}${o.key ? kbd(o.key) : ''}</button>`
  const ib = (ic, label, act, o = {}) => `<button type="button" class="ib ${o.cls ?? ''}" data-do="${act}"${o.v !== undefined ? ` data-v="${esc(o.v)}"` : ''}${o.id ? ` id="${o.id}"` : ''}${o.off ? ' disabled' : ''} aria-label="${esc(label)}" title="${esc(label)}">${icon(ic)}</button>`
  let fid = 0
  const field = (label, name, value = '', o = {}) => { const id = o.id ?? `f${++fid}-${name}`; const at = `id="${id}" name="${name}"${o.on ? ` data-in="${o.on}"` : ''}${o.v !== undefined ? ` data-v="${esc(o.v)}"` : ''}${o.off ? ' readonly' : ''}${o.hint || o.lock ? ` aria-describedby="${id}h"` : ''}`
    const el = o.options ? `<select ${at}>${o.options.map((x) => { const [v, t] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(t)}</option>` }).join('')}</select>` : o.area ? `<textarea ${at} rows="${o.area}" placeholder="${esc(o.ph ?? '')}">${esc(value)}</textarea>` : `<input ${at} type="${o.type ?? 'text'}" value="${esc(value)}" placeholder="${esc(o.ph ?? '')}"${o.num ? ' inputmode="numeric"' : ''}${o.ltr ? ' dir="ltr"' : ''} autocomplete="off">`
    return `<div class="f ${o.cls ?? ''}"><label for="${id}">${label}${o.need ? '<span class="need">لازم</span>' : ''}${o.priv ? `<span class="priv">${icon('lock', 12)}فقط مالک و مالی می‌بینند</span>` : ''}</label><div class="fw">${el}${o.unit ? `<span class="unit">${o.unit}</span>` : ''}${o.lock ? icon('lock', 14) : ''}</div>${o.hint || o.lock ? `<p class="hint" id="${id}h">${o.hint ?? o.lock}</p>` : ''}<p class="err" hidden></p></div>` }
  const fail = (root, name, text) => { const el = root.querySelector(`[name="${name}"]`); const f = el.closest('.f'); f.classList.add('bad'); const e = $('.err', f); e.textContent = text; e.hidden = false; el.setAttribute('aria-invalid', 'true'); el.focus() }
  const clearErr = (root) => $$('.f.bad', root).forEach((f) => { f.classList.remove('bad'); $('.err', f).hidden = true })
  const seg = (name, list, cur, act) => `<div class="seg" role="group" aria-label="${name}">${list.map(([v, t]) => `<button type="button" data-do="${act}" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${t}</button>`).join('')}</div>`
  const tabs = (list, cur) => `<div class="tabs" role="navigation" aria-label="زیربخش‌ها">${list.map(([href, t, n]) => `<a href="#${href}"${href === cur ? ' aria-current="page"' : ''}>${t}${n !== undefined ? `<b>${fa(n)}</b>` : ''}</a>`).join('')}</div>`
  const sw2 = (label, on, act, v) => `<button type="button" class="tg" role="switch" aria-checked="${!!on}" aria-label="${esc(label)}" data-do="${act}"${v !== undefined ? ` data-v="${esc(v)}"` : ''}><i></i></button>`
  const empty = (title, text, action = '') => `<div class="empty"><h2>${title}</h2><p>${text}</p>${action}</div>`
  const head = (title, o = {}) => `<header class="ph"><div><h1>${title}</h1>${o.n !== undefined ? `<span class="n">${o.n}</span>` : ''}${o.later ? later : ''}</div><div class="acts">${o.acts ?? ''}</div>${o.sub ? `<p class="sub1">${o.sub}</p>` : ''}</header>`
  const toast = (t, undo) => { const el = document.createElement('div'); el.className = 'toast'; el.innerHTML = `<span>${t}</span>${undo ? '<button type="button">برگرداندن</button>' : ''}`; if (undo) $('button', el).onclick = () => { undo(); el.remove(); render() }; $('#toasts').replaceChildren(el); setTimeout(() => el.remove(), 5200) }

  // layers -------------------------------------------------------------
  const stack = []
  const mark = (el) => !el || el === document.body ? null : el.id ? '#' + CSS.escape(el.id) : el.dataset?.do ? `[data-do="${el.dataset.do}"]${el.dataset.v !== undefined ? `[data-v="${CSS.escape(el.dataset.v)}"]` : ''}` : el.getAttribute('href') ? `a[href="${CSS.escape(el.getAttribute('href'))}"]` : null
  const focusables = (r) => $$('a[href],button:not([disabled]),input,select,textarea,[tabindex="0"]', r).filter((e) => e.offsetParent !== null)
  const close = (all) => { const l = stack.pop(); if (!l) return false; l.el.remove(); l.onclose?.(); const b = l.back?.isConnected ? l.back : l.sel && $(l.sel); b?.focus?.({ preventScroll: true }); if (all) while (stack.length) close(); return true }
  const layer = ({ kind, label, html, at, onclose, onmount, wide }) => {
    const back = document.activeElement, el = document.createElement('div'); el.className = `layer ${kind}`
    el.innerHTML = `<div class="veil"></div><div class="box ${wide ? 'wide' : ''}" role="${kind === 'menu' ? 'menu' : 'dialog'}" ${kind === 'menu' ? '' : 'aria-modal="true"'} aria-label="${esc(label)}" tabindex="-1">${html}</div>`
    $('#layers').append(el); const l = { el, back, sel: mark(back), onclose }; stack.push(l); $('.veil', el).onclick = () => close(); const box = $('.box', el)
    if (at && innerWidth > 700) { const r = at.getBoundingClientRect ? at.getBoundingClientRect() : { left: at.x, right: at.x, top: at.y, bottom: at.y }, w = box.offsetWidth, h = box.offsetHeight; box.style.left = Math.max(8, Math.min(innerWidth - w - 8, at.x !== undefined && !at.getBoundingClientRect ? at.x - w : r.right - w)) + 'px'; box.style.top = (r.bottom + h + 10 > innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px' }
    onmount?.(box); (box.querySelector('[autofocus]') ?? (kind === 'drawer' ? box : focusables(box)[0]) ?? box).focus({ preventScroll: true }); return box
  }
  const modal = (label, body, foot = '', o = {}) => layer({ kind: 'modal', label, html: `<header><h2>${label}</h2>${ib('x', 'بستن', 'close')}</header><div class="body">${body}</div>${foot ? `<footer>${foot}</footer>` : ''}`, ...o })
  const drawer = (label, body, foot = '', o = {}) => layer({ kind: 'drawer', label, html: `<header><h2>${label}</h2>${ib('x', 'بستن', 'close')}</header><div class="body">${body}</div>${foot ? `<footer>${foot}</footer>` : ''}`, ...o })
  // items: [label, fn, {icon, key, danger}] or null for a line
  const menu = (label, items, at) => layer({ kind: 'menu', label, at, html: items.map((x, i) => x ? `<button type="button" role="menuitem" data-m="${i}" class="${x[2]?.danger ? 'danger' : ''}">${x[2]?.icon ? icon(x[2].icon, 16) : ''}<span>${x[0]}</span>${x[2]?.key ? kbd(x[2].key) : ''}</button>` : '<hr>').join(''), onmount: (b) => { b.onclick = (e) => { const m = e.target.closest('[data-m]'); if (m) { close(); items[m.dataset.m][1]() } }; b.onkeydown = (e) => { const l = $$('[data-m]', b), i = l.indexOf(document.activeElement); if (e.key === 'ArrowDown') { e.preventDefault(); l[(i + 1) % l.length].focus() } if (e.key === 'ArrowUp') { e.preventDefault(); l[(i - 1 + l.length) % l.length].focus() } } } })
  const ask = (title, text, yes, fn, o = {}) => { modal(title, `<p>${text}</p>`, btn('انصراف', 'close', { cls: 'quiet' }) + `<button type="button" class="btn pri" id="ask-yes">${yes}</button>`, o); $('#ask-yes').onclick = () => { close(); fn() } }

  // routes -------------------------------------------------------------
  const route = () => decodeURIComponent(location.hash.slice(1) || 'dashboard').split('/')
  let last = '', hadDetail = false
  const render = () => {
    const [name, ...args] = route(), key = pages[name] ? name : 'dashboard', p = pages[key], view = $('#view'), act = document.activeElement, keep = last === key
    const sc = Object.fromEntries($$('[data-scroll]').map((e) => [e.dataset.scroll, e.scrollTop])), m = keep && view.contains(act) ? mark(act) : null, range = act?.selectionStart, top = view.scrollTop
    fid = 0; view.innerHTML = p.render(args); view.className = `p-${key}`; document.title = `${p.title}، پنل فسقلی`; document.body.classList.toggle('bare', !!p.bare)
    const det = !!$('.detail'); if (det && !(hadDetail && keep)) $('.detail').classList.add('enter'); hadDetail = det
    A.shell(key, p, args); p.mount?.(args)
    if (keep) { $$('[data-scroll]').forEach((e) => { e.scrollTop = sc[e.dataset.scroll] ?? 0 }); view.scrollTop = top; if (m) { const e = $(m, view); e?.focus({ preventScroll: true }); if (e && range != null && /text|search|tel/.test(e.type)) try { e.setSelectionRange(range, range) } catch {} } } else { view.scrollTop = 0; scrollTo(0, 0); if (last) view.focus({ preventScroll: true }) }
    const cur = $('.list .row.cur'), box = cur?.closest('.scroll'); if (box && box.clientHeight < box.scrollHeight) { const r = cur.getBoundingClientRect(), b = box.getBoundingClientRect(); if (r.top < b.top + 34 || r.bottom > b.bottom) box.scrollTop += r.top - b.top - box.clientHeight / 3 }
    last = key
  }
  const go = (h) => { if (location.hash.slice(1) === h) render(); else location.hash = h }

  // split view: the list stays, the opened item sits beside it ----------
  // cols: [{t, p}] p = 1 always, 2 from 620 px, 3 from 960 px of list width. cells(r) gives html per column.
  const split = (o) => {
    const vis = o.rows.map(o.id).map(String), open = o.open !== undefined && o.open !== null ? String(o.open) : null
    S.nav = { base: o.base, ids: vis, open }
    const row = (r) => { const id = String(o.id(r)), c = o.cells(r); return `<li class="row${id === open ? ' cur' : ''}${o.sel?.has(id) ? ' picked' : ''}" data-id="${esc(id)}">${o.sel ? `<label class="pick"><input type="checkbox" data-in="${o.selAct}" data-v="${esc(id)}" id="pk-${esc(id)}"${o.sel.has(id) ? ' checked' : ''} aria-label="انتخاب ${esc(o.name(r))}"></label>` : ''}${c.map((x, i) => i === 0 ? `<div class="c main">${o.lead?.(r) ?? ''}<div><a href="#${o.base}/${encodeURIComponent(id)}" class="t"${id === open ? ' aria-current="true"' : ''}>${esc(o.name(r))}</a>${x ?? ''}</div></div>` : `<div class="c p${o.cols[i].p}${o.cols[i].c ? ' ' + o.cols[i].c : ''}">${x}</div>`).join('')}${o.more ? `<div class="c end">${ib('more', `کارهای ${esc(o.name(r))}`, o.more, { v: id })}</div>` : ''}</li>${o.under?.(r) ?? ''}` }
    let g = null
    const body = o.rows.map((r) => { const k = o.group?.(r); const t = k !== undefined && k !== g ? `<li class="gh">${g = k}</li>` : ''; return t + row(r) }).join('')
    return `<div class="split${open ? ' is-open' : ''}${o.sel ? ' has-pick' : ''}${o.more ? ' has-more' : ''}"><section class="pane list" aria-label="فهرست">${o.head}${o.bar ?? ''}<div class="scroll" data-scroll="list" style="--c3:${o.w[2]};--c2:${o.w[1]};--c1:${o.w[0]}">${o.rows.length ? `${o.nohead ? '' : `<div class="lh row" aria-hidden="true">${o.sel ? '<span></span>' : ''}${o.cols.map((c, i) => `<span class="${i ? `p${c.p} ${c.c ?? ''}` : ''}">${c.t}</span>`).join('')}${o.more ? '<span></span>' : ''}</div>`}<ul class="rows">${body}</ul>${o.after ?? ''}` : o.empty}</div>${o.foot ?? ''}</section>${open ? `<aside class="pane detail" aria-label="جزئیات" data-scroll="detail">${o.detail}</aside>` : ''}</div>`
  }
  const dhead = (title, base, acts = '', sub = '') => { const n = S.nav, i = n ? n.ids.indexOf(String(n.open)) : -1; return `<header class="dh"><div class="dbar"><a class="ib" href="#${base}" aria-label="بستن جزئیات" title="بستن (Esc)">${icon('x')}</a>${ib('up', 'مورد پیشین', 'row-prev', { off: i <= 0 })}${ib('down', 'مورد پسین', 'row-next', { off: !n || i < 0 || i >= n.ids.length - 1 })}<span class="gap"></span>${acts}</div><h2>${title}</h2>${sub}</header>` }
  const step = (d) => { const n = S.nav; if (!n) return; if (n.open) { const i = n.ids.indexOf(n.open) + d; if (n.ids[i] !== undefined) go(`${n.base}/${encodeURIComponent(n.ids[i])}`) } else { const l = $$('.rows .t'), i = l.indexOf(document.activeElement); l[Math.max(0, Math.min(l.length - 1, i + d))]?.focus() } }
  acts['row-prev'] = () => step(-1); acts['row-next'] = () => step(1); acts.close = () => close()
  return { D, S, pages, acts, inputs, $, $$, esc, latin, num, norm, fa, fd, pct, toman, cname, icon, kbd, later, img, sw, dot, state, ostate, STATE, btn, ib, field, fail, clearErr, seg, tabs, sw2, empty, head, toast, layer, modal, drawer, menu, ask, close, stack, focusables, route, render, go, split, dhead, step, page: (n, p) => { pages[n] = p }, on: (n, f) => { acts[n] = f }, input: (n, f) => { inputs[n] = f }, prod: (id) => D.products.find((p) => p.id === Number(id)) }
})()
