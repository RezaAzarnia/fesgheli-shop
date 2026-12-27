// Names, figures, icons, the page register and one click listener. Every page adds itself with B.page and its actions with B.act.
window.B = (() => {
  const D = window.DEMO, pages = {}, act = {}
  const e = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const fa = D.fa, dg = D.faDigits
  const latin = (t) => String(t).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٬,\s]/g, '')
  const num = (t) => { const n = Number(latin(t)); return latin(t) === '' || Number.isNaN(n) ? null : n }
  const money = (n) => `<span class="mo">${fa(Math.round(n))}<small>تومان</small></span>`
  const mil = (n) => (n / 1e6).toLocaleString('fa-IR', { maximumFractionDigits: n >= 1e8 ? 0 : 1 })
  const pct = (x) => `٪${Math.round(x * 100).toLocaleString('fa-IR')}`
  const norm = (t) => dg(String(t).replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/‌/g, ' ').toLowerCase())
  const has = (hay, needle) => norm(needle).split(/\s+/).filter(Boolean).every((w) => norm(hay).includes(w))
  const P = {
    home: 'M4 11.2 12 4l8 7.2M6 9.8V19a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V9.8M10 20v-5.5h4V20',
    shirt: 'M8.5 4 4 6.8l1.7 3.9L8 9.8V19a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V9.8l2.3.9L20 6.800 15.5 4a3.500 3.500 0 0 1-7 0Z',
    box: 'M4 8l8-4 8 4v8l-8 4-8-4V8Zm0 0 8 4 8-4M12 12v8', bag: 'M6 8h12l1 11a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1L6 8Zm3 2V7a3 3 0 0 1 6 0v3',
    coins: 'M4 7c0-1.700 2.700-3 6-3s6 1.300 6 3-2.700 3-6 3-6-1.300-6-3Zm0 0v5c0 1.700 2.700 3 6 3M16 7v2M8 15v2.500c0 1.400 2.700 2.500 6 2.500s6-1.100 6-2.500v-5C20 11.100 17.300 10 14 10s-6 1.100-6 2.500 2.700 2.500 6 2.500 6-1.100 6-2.500',
    gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM12 3v2.500M12 18.500V21M3 12h2.500M18.500 12H21M5.600 5.600l1.800 1.800M16.600 16.600l1.800 1.800M18.400 5.600l-1.800 1.800M7.400 16.600l-1.800 1.800',
    search: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13ZM15.300 15.300 20 20', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', x: 'M6 6l12 12M18 6 6 18', check: 'M5 12.500l4.500 4.500L19 7.500',
    down: 'M6 9.500l6 6 6-6', next: 'M14.500 6l-6 6 6 6', prev: 'M9.500 6l6 6-6 6', dots: 'M5.500 12h.01M12 12h.01M18.500 12h.01', bell: 'M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15L6 16.500ZM10 20.500h4',
    filter: 'M4 6h16M7 12h10M10 18h4', sort: 'M8 5v14m0 0-3-3m3 3 3-3M16 19V5m0 0-3 3m3-3 3 3', edit: 'M4 20l1-4.500L15.500 5a2 2 0 0 1 3 0l.500.500a2 2 0 0 1 0 3L8.500 19 4 20Z', image: 'M5 5h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm-1 11 4.500-4.500 4 4L15 13l5 4M15.500 9h.01',
    sheet: 'M6 4h8l4 4v12H6V4Zm8 0v4h4M9 12h6M9 16h6', upload: 'M12 16V5m0 0L7.500 9.500M12 5l4.500 4.500M5 19h14', download: 'M12 5v11m0 0 4.500-4.500M12 16l-4.500-4.500M5 20h14', archive: 'M4 5h16v4H4V5Zm1.500 4v10h13V9M10 13h4',
    tree: 'M5 5h6v4H5V5Zm8 6h6v4h-6v-4Zm0 6h6v4h-6v-4ZM8 9v10h5M8 13h5', layers: 'M12 4l8 4-8 4-8-4 8-4Zm-8 8 8 4 8-4M4 16l8 4 8-4', tag: 'M4 4h8l8 8-8 8-8-8V4Zm4 4h.01', drop: 'M12 4s6 6.200 6 10a6 6 0 0 1-12 0c0-3.800 6-10 6-10Z', ruler: 'M3 15 15 3l6 6L9 21l-6-6Zm4-4 2 2m1-5 2 2m1-5 2 2',
    list: 'M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01', swap: 'M4 8h14m0 0-3.500-3.500M18 8l-3.500 3.500M20 16H6m0 0 3.500-3.500M6 16l3.500 3.500', count: 'M9 4h6v3H9V4Zm0 1.500H6V20h12V5.500h-3M9 13l2 2 4-4', user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM5 20c.500-3.500 3.500-5.500 7-5.500s6.500 2 7 5.500',
    users: 'M9 5a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7ZM3 19c.500-3 3-4.500 6-4.500s5.500 1.500 6 4.500M16 5.500a3.300 3.300 0 0 1 0 6M18 15c1.700.700 2.700 2 3 4', truck: 'M3 6h11v10H3V6Zm11 4h4l3 3v3h-7v-6ZM7 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm10 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z', back: 'M9 7 5 11l4 4M5 11h9a5 5 0 0 1 0 10h-3', percent: 'M6 18 18 6M7.500 6a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600ZM16.500 14.400a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600Z',
    shop: 'M4 9l1.500-5h13L20 9M5 9v11h14V9M4 9a2.700 2.700 0 0 0 5.300 0 2.700 2.700 0 0 0 5.400 0A2.700 2.700 0 0 0 20 9M10 20v-5h4v5', cart: 'M4 5h2l2 11h10l2-8H7M10 20h.01M17 20h.01', receipt: 'M6 4v16l2-1.500 2 1.500 2-1.500 2 1.500 2-1.500 2 1.500V4H6Zm3 5h6M9 13h6', chart: 'M4 20h16M7 16v-5M12 16V6M17 16v-8', eye: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12ZM12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5Z',
    off: 'M4 4l16 16M9.500 5.900A9.500 9.500 0 0 1 12 5.500c6 0 9.500 6.500 9.500 6.500a16 16 0 0 1-3 3.700M6 7.700A16 16 0 0 0 2.500 12S6 18.500 12 18.500c1.500 0 2.900-.400 4-1', lock: 'M6 11h12v9H6v-9Zm2.500 0V8a3.500 3.500 0 0 1 7 0v3', warn: 'M12 4 2.800 19.500h18.400L12 4Zm0 6v4.500M12 17h.01', up: 'M12 19V5m0 0-5 5m5-5 5 5', fall: 'M12 5v14m0 0 5-5m-5 5-5-5', copy: 'M9 9h11v11H9V9ZM5 15H4V4h11v1', clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm0 4v4.500l3 1.500', grid: 'M5 5h5v5H5V5Zm9 0h5v5h-5V5ZM5 14h5v5H5v-5Zm9 0h5v5h-5v-5Z', out: 'M14 5h5v14h-5M10 8l-4 4 4 4M6 12h9', key: 'M15 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10ZM11.500 12.500 4 20v-3M7 17l2 2M15.500 8.500h.01',
  }
  const ic = (n, s = 18) => `<svg class="ic${n === 'dots' ? ' fat' : ''}" viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true"><path d="${P[n] ?? P.dots}"/></svg>`
  const btn = (label, act, o = {}) => `<button type="button" class="btn ${o.k ?? ''}" ${act ? `data-do="${act}"` : ''} ${o.a ?? ''}>${o.i ? ic(o.i) : ''}<span>${label}</span></button>`
  const ib = (name, icon, act, a = '') => `<button type="button" class="ib" aria-label="${e(name)}" title="${e(name)}" data-do="${act}" ${a}>${ic(icon)}</button>`
  const img = (p, s = 48, c = '') => `<img class="ph ${c}" src="${p.image}" alt="" width="${s}" height="${s}" loading="lazy" style="--s:${s}px">`
  const TONE = { published: ['ok', 'منتشرشده'], draft: ['wait', 'پیش‌نویس'], archived: ['mute', 'بایگانی'], new: ['hot', D.STATUS.new], packing: ['wait', D.STATUS.packing], ready: ['ok', D.STATUS.ready], shipped: ['info', D.STATUS.shipped], delivered: ['mute', D.STATUS.delivered], cancelled: ['bad', D.STATUS.cancelled] }
  const st = (k) => `<span class="st ${TONE[k][0]}"><i></i>${TONE[k][1]}</span>`
  const stockTone = (p) => p.stock === 0 ? 'bad' : p.stock <= 8 ? 'wait' : ''
  const sw = (hex, name = '', s = 16) => `<span class="sw" style="--c:${hex};--w:${s}px" ${name ? `title="${e(name)}"` : ''}></span>`
  const prod = (id) => D.products.find((p) => p.id === Number(id)), order = (no) => D.orders.find((o) => o.no === Number(no))
  const page = (route, def) => { pages[route] = def }
  const go = (r) => { location.hash = r }
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)]
  // data-do="name" or data-do="name:value"; the element is handed over, so an action can read data-* itself
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-do]'); if (!el || el.disabled) return
    const [name, ...rest] = el.dataset.do.split(':'); if (act[name]) { if (el.tagName === 'A') ev.preventDefault(); act[name](rest.join(':'), el, ev) }
  })
  document.addEventListener('input', (ev) => { const el = ev.target.closest('[data-in]'); if (el) act[el.dataset.in]?.(el.value, el, ev) })
  document.addEventListener('change', (ev) => { const el = ev.target.closest('[data-ch]'); if (el) act[el.dataset.ch]?.(el.type === 'checkbox' ? el.checked : el.value, el, ev) })
  act.skip = () => $('#view').focus()
  act.go = (r) => go(r)
  return { D, pages, act, e, fa, dg, num, money, mil, pct, has, ic, btn, ib, img, st, sw, stockTone, prod, order, page, go, $, $$, icons: P }
})()
