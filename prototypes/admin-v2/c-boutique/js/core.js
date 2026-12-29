// Helpers, in-memory state, layers (modal, drawer, menu), router. Everything the pages share.
const D = window.DEMO, fa = D.fa, fd = D.faDigits, IMG = '../../../front/public/assets/images/'
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)]
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const en = (t) => String(t).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
const toNum = (t) => { const v = en(t).replace(/[^\d-]/g, ''); return v === '' || v === '-' ? NaN : Number(v) }
const norm = (t) => en(String(t)).replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\u200c\s]+/g, ' ').trim().toLowerCase()
const money = (n) => `<span class="num">${fa(Math.round(n))}</span> <small class="muted">تومان</small>`
const mil = (n) => fd((n / 1e6).toFixed(n >= 1e8 ? 0 : 1).replace('.', '٫').replace(/٫0$/, ''))
const pct = (n) => fa(Math.round(n * 100)) + '٪'
const sumOf = (l, f) => l.reduce((a, x) => a + f(x), 0)
// The demo file shares one SKU between several colours; here every colour gets its own code, and colour names lose their English twin.
const CODES = { 'کاراملی': 'CAR', 'کرم شیری': 'CRM', 'شیری عاجی': 'MLK', 'تراکوتا': 'TER', 'ماسه گرم': 'SND', 'نخودی ملایم': 'OAT', 'صورتی کالباسی خاکی': 'RSE', 'بژ لاته': 'LAT', 'صورتی ملایم': 'PNK', 'زیتونی': 'OLV', 'سبز مریم‌گلی': 'SGE', 'کرم استخوانی': 'BON', 'فندقی': 'HZL', 'عسلی': 'HNY', 'چرم عسلی': 'HNL', 'چوب طبیعی': 'WOD' }
const clean = (n) => n.replace(/\s*\([^)]*\)/, ''), P = D.products, byId = (id) => P.find((p) => p.id === Number(id))
const skuOf = (id, color, k) => `FES-${id}-${CODES[color] || 'CLR'}-${k + 1}`
for (const p of P) { p.colors = p.colors.map((c) => ({ ...c, name: clean(c.name) })); for (const v of p.variants) { v.color = clean(v.color); v.sku = skuOf(p.id, v.color, p.sizeOptions.indexOf(v.size)); v.key = `${p.id}|${v.color}|${v.size}` } p.photos = [p.image] }
for (const o of D.orders) for (const i of o.items) { i.color = clean(i.color); i.sku = skuOf(i.id, i.color, byId(i.id).sizeOptions.indexOf(i.size)) }
byId(113).photos.push(...['back', 'lifestyle', 'texture'].map((k) => `${IMG}products/mellow-bear-romper-${k}.jpg`))
const restock = (p) => { p.stock = sumOf(p.variants, (v) => v.stock) }, variant = (key) => { const p = byId(key.split('|')[0]); return { p, v: p.variants.find((x) => x.key === key) } }
const LOW = 8, isOut = (p) => p.stock === 0, isLow = (p) => p.stock > 0 && p.stock <= LOW
const PUB = { published: ['منتشرشده', 'sage'], draft: ['پیش‌نویس', 'plum'], archived: ['بایگانی', 'grey'] }
const OST = { new: 'honey', packing: 'plum', ready: 'sage', shipped: 'grey', delivered: 'grey', cancelled: 'rose' }

const S = { moves: [] }, pages = {}, act = {}, live = {}, charts = {}   // state, page functions, click actions, input actions, chart painters
let route = '', param = ''
const go = (r) => { location.hash = r }
function render(keep) {
  const a = document.activeElement, id = keep && a?.id, sel = id && a.selectionStart !== undefined && a.type !== 'checkbox' ? a.selectionStart : null, y = scrollY, key = keep && a?.dataset?.k
  const page = pages[route] || pages.missing, view = $('#view')
  document.body.dataset.room = roomOf(route); view.innerHTML = page.html(param); page.after?.(view, param); paint(view)
  if (!keep) { shell(); scrollTo(0, 0) } else { scrollTo(0, y); const b = id ? document.getElementById(id) : key && $(`[data-k="${CSS.escape(key)}"]`); if (b) { b.focus({ preventScroll: true }); if (sel !== null) try { b.setSelectionRange(sel, sel) } catch { /* not a text field */ } } }
}
function routeNow() {
  closeAll(); const parts = decodeURIComponent(location.hash.slice(1) || 'dashboard').split('/'), whole = parts.join('/')
  if (pages[whole]) { route = whole; param = '' } else { route = parts.slice(0, -1).join('/') + '/*'; param = parts.at(-1) } if (!pages[route]) route = pages[whole] ? whole : 'missing'
  document.body.classList.toggle('bare', route === 'login'); render(); document.title = `${$('#view h1')?.firstChild?.textContent || ''} | فسقلی`
}
const paint = (root) => $$('[data-chart]', root).forEach((el) => { const w = el.clientWidth; if (w) charts[el.dataset.chart](el, w) })

/* layers: focus goes in, Tab stays in, Escape closes the top one, focus goes back */
const stack = []
function open(kind, html, after) {
  closeMenu(); const from = document.activeElement, wrap = document.createElement('div'); wrap.dataset.room = document.body.dataset.room
  wrap.innerHTML = `<div class="shade" data-do="close"></div><div class="layer ${kind}" role="dialog" aria-modal="true" tabindex="-1">${html}</div>`
  document.body.append(wrap); document.body.style.overflow = 'hidden'; const box = wrap.lastElementChild, h = $('h2', box); if (h) { h.id = 'lt' + stack.length; box.setAttribute('aria-labelledby', h.id) } else box.setAttribute('aria-label', 'پنجره')
  stack.push({ wrap, box, from, k: from?.dataset?.k, id: from?.id }); after?.(box); paint(box); ($('[autofocus]', box) || box).focus(); return box
}
function close() { const l = stack.pop(); if (!l) return; l.wrap.remove(); if (!stack.length) document.body.style.overflow = ''; const b = l.from?.isConnected ? l.from : l.id ? document.getElementById(l.id) : l.k && $(`[data-k="${CSS.escape(l.k)}"]`); (b || $('#view')).focus({ preventScroll: true }) }
const closeAll = () => { closeMenu(); while (stack.length) close() }
const layer = (title, body, foot = '') => `<header><h2>${title}</h2><button class="icb" data-do="close" aria-label="بستن">${ic('x')}</button></header><div class="body">${body}</div>${foot && `<footer>${foot}</footer>`}`
let menuFrom = null
function closeMenu(back) { const m = $('.menu'); if (!m) return; m.remove(); if (back) menuFrom?.focus?.(); }
function menu(el, items, at) {
  closeMenu(); menuFrom = el; const m = document.createElement('div'); m.className = 'menu'; m.setAttribute('role', 'menu'); m.dataset.room = document.body.dataset.room
  m.innerHTML = items.map((i) => i ? `<button role="menuitem" data-do="${i[2]}" data-v="${esc(i[3] ?? '')}">${ic(i[0], 's')}${i[1]}</button>` : '<hr>').join(''); document.body.append(m)
  const r = el.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight, x = at ? at.x - w : r.left, y = at ? at.y : r.bottom + 5
  m.style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + 'px'; m.style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + 'px'; $('button', m).focus()
}
function toast(t) { $('.toast')?.remove(); const e = document.createElement('div'); e.className = 'toast'; e.setAttribute('role', 'status'); e.innerHTML = ic('check') + `<span>${t}</span>`; document.body.append(e); clearTimeout(toast.t); toast.t = setTimeout(() => e.remove(), 3200) }
const ask = (title, text, yes, name, v = '') => open('modal', layer(title, `<p>${text}</p>`, `<button class="btn primary" data-do="${name}" data-v="${esc(v)}" autofocus>${yes}</button><button class="btn quiet" data-do="close">انصراف</button>`))
act.close = close

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-do]'); if (!e.target.closest('.menu') || t) { const m = $('.menu'); if (m && !(t && m.contains(t) === false && t.getAttribute('aria-haspopup'))) closeMenu(m.contains(e.target)) }
  if (!t || t.disabled) return; if (t.tagName === 'A') e.preventDefault(); act[t.dataset.do]?.(t, t.dataset.v, e)
})
document.addEventListener('input', (e) => { const n = e.target.dataset?.on; if (n) live[n]?.(e.target, e.target.value) })
document.addEventListener('submit', (e) => { e.preventDefault(); const n = e.target.dataset.submit; if (n) act[n]?.(e.target, new FormData(e.target)) })
document.addEventListener('keydown', (e) => {
  const m = $('.menu')
  if (e.key === 'Escape') { if (m) closeMenu(true); else close(); return }
  if (m && /Arrow(Up|Down)/.test(e.key)) { e.preventDefault(); const b = $$('button', m), i = b.indexOf(document.activeElement); b[(i + (e.key === 'ArrowDown' ? 1 : b.length - 1)) % b.length].focus(); return }
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') { e.preventDefault(); act.palette(); return }
  if (e.key === 'Tab' && stack.length) { const f = $$('button:not([disabled]),a[href],input,select,textarea', stack.at(-1).box).filter((x) => x.offsetParent), a = f[0], z = f.at(-1); if (!f.length) return; if (e.shiftKey && (document.activeElement === a || document.activeElement === stack.at(-1).box)) { e.preventDefault(); z.focus() } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() } }
})
let rs; addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(() => paint(document), 120) }); addEventListener('hashchange', routeNow)
