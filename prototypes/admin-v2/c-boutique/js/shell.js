// The nine sections of the panel. A page belongs to one section; the sidebar opens only the section you are in.
const ROOMS = [
  { id: 'front', name: 'داشبورد', pages: [['dashboard', 'داشبورد']] },
  { id: 'wardrobe', name: 'محصولات', pages: [['products', 'محصولات'], ['categories', 'دسته‌بندی‌ها'], ['collections', 'کالکشن‌ها'], ['brands', 'برند و ویژگی', ['attributes']], ['colors', 'رنگ و سایز', ['sizes', 'size-guide']], ['images', 'تصویرها']] },
  { id: 'store', name: 'انبار', pages: [['stock', 'موجودی'], ['movements', 'گردش کالا'], ['stocktake', 'انبارگردانی'], ['excel', 'ورود و خروج اکسل']] },
  { id: 'counter', name: 'سفارش‌ها', pages: [['orders', 'سفارش‌ها'], ['shipping', 'ارسال'], ['returns', 'مرجوعی']] },
  { id: 'people', name: 'مشتریان', pages: [['customers', 'مشتریان']] },
  { id: 'offers', name: 'تخفیف‌ها', pages: [['discounts', 'تخفیف‌ها']] },
  { id: 'money', name: 'امور مالی', pages: [['finance', 'سود و هزینه'], ['purchases', 'خرید', ['suppliers']], ['expenses', 'هزینه‌ها']] },
  { id: 'reports', name: 'گزارش‌ها', pages: [['reports/sales', 'گزارش فروش']] },
  { id: 'office', name: 'تنظیمات', pages: [['settings', 'فروشگاه'], ['users', 'کاربران و دسترسی']] },
]
const baseOf = (r) => r.replace(/\/\*$/, '').replace(/\/new$/, '')
const pageOf = (r) => { const b = baseOf(r); for (const m of ROOMS) for (const p of m.pages) if (p[0] === b || p[2]?.includes(b)) return [m, p]; return [ROOMS[0], ROOMS[0].pages[0]] }
const roomOf = (r) => pageOf(r)[0].id, waiting = () => D.orders.filter((o) => o.status === 'new').length
const MARK = '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 13v-1.500c0-1.500 3-2 3-4.500a3 3 0 0 0-6 0"/><path d="M16 13 4.500 21c-1.500 1.200-.8 3 1 3h21c1.800 0 2.500-1.800 1-3z"/></svg>'
function shell() {
  const [room, page] = pageOf(route), b = baseOf(route), h1 = $('#view h1')?.firstChild?.textContent.trim() || page[1], deep = b !== page[0] || route !== b
  $('#side').innerHTML = `<a class="brand" href="#dashboard" aria-label="فسقلی، برو به داشبورد">${MARK}<span>فسقلی<small>پنل مدیریت</small></span></a>
  <nav class="rooms" aria-label="بخش‌های پنل">${ROOMS.map((r) => `<div class="room ${r === room ? 'on' : ''}" data-room="${r.id}"><a class="room-b" href="#${r.pages[0][0]}" title="${r.name}" aria-label="${r.name}">${ic(r.id)}<span>${r.name}</span>${r.id === 'counter' && waiting() ? `<b class="n" title="سفارش در انتظار">${fa(waiting())}</b>` : ''}</a>${r === room && r.pages.length > 1 ? `<div class="pages">${r.pages.map((p) => `<a href="#${p[0]}" ${p === page ? 'aria-current="page"' : ''}>${p[1]}</a>`).join('')}</div>` : ''}</div>`).join('')}</nav>
  <div class="side-end"><button class="room-b fold-b" data-do="fold" aria-label="جمع و باز کردن منو">${ic('fold')}<span class="muted small">جمع کردن منو</span></button><button class="me" data-do="meMenu" aria-haspopup="menu" aria-label="حساب من"><b class="mono">م</b><span class="grow"><b>مالک فروشگاه</b></span></button></div>`
  $('#top').innerHTML = `<nav class="crumb" aria-label="مسیر">${room.pages.length > 1 || deep ? `<a href="#${room.pages[0][0]}">${room.name}</a>${ic('next', 's')}` : ''}${deep && page !== room.pages[0] ? `<a href="#${page[0]}">${page[1]}</a>${ic('next', 's')}` : ''}<b class="cut">${deep ? h1 : page[1]}</b></nav>
  <button class="find" data-do="palette" aria-label="جست‌وجو در همه‌جا" id="find">${ic('search')}<span>جست‌وجو در همه‌جا</span><kbd>Ctrl K</kbd></button><span class="demo" title="همه‌ی عددها ساختگی است">${D.note}</span>
  <button class="icb" data-do="bell" aria-label="اعلان‌ها، ${fa(D.alerts.length)} مورد" id="bell">${ic('bell')}<i class="dot"></i></button><button class="icb line" data-do="quick" aria-haspopup="menu" aria-label="ثبت تازه" id="quick">${ic('plus')}</button>`
  $('#sub').innerHTML = room.pages.length < 2 ? '' : room.pages.map((p) => `<a href="#${p[0]}" ${p === page ? 'aria-current="page"' : ''}>${p[1]}</a>`).join('')
  $('#dock').innerHTML = ROOMS.slice(0, 4).map((r) => `<a href="#${r.pages[0][0]}" data-room="${r.id}" ${r === room ? 'aria-current="true"' : ''}>${ic(r.id)}${r.name}</a>`).join('') + `<button data-do="more" aria-haspopup="menu" ${ROOMS.indexOf(room) > 3 ? 'aria-current="true"' : ''}>${ic('grid')}بیشتر</button>`
  $('#sub [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
}
act.more = (el) => menu(el, ROOMS.slice(4).map((r) => [r.id, r.name, 'to', r.pages[0][0]]))
act.fold = () => { document.body.classList.toggle('fold'); paint(document) }
act.quick = (el) => menu(el, [['tag', 'ثبت محصول', 'to', 'products/new'], ['counter', 'ثبت سفارش', 'newOrder'], ['box', 'اصلاح موجودی', 'to', 'stock'], ['scan', 'شروع شمارش انبار', 'to', 'stocktake']])
act.meMenu = (el) => menu(el, [['user', 'کاربران و دسترسی', 'to', 'users'], ['office', 'تنظیمات فروشگاه', 'to', 'settings'], null, ['lock', 'خروج از پنل', 'to', 'login']])
act.to = (el, v) => { closeAll(); go(v) }
const ALERT = { stock: ['box', 'stock', 'rose'], order: ['counter', 'orders', 'honey'], return: ['back', 'returns', 'plum'], import: ['sheet', 'excel', 'sage'] }
// the demo alert names an order; name one that really exists in the same data
const alertList = () => D.alerts.map((a) => `<a class="li al" href="#${ALERT[a.kind][1]}"><span class="ico ${ALERT[a.kind][2]}">${ic(ALERT[a.kind][0], 's')}</span><span class="grow"><b>${a.text}</b><small class="muted">${a.at}</small></span>${ic('next', 's')}</a>`).join('')
act.bell = () => open('drawer', layer('اعلان‌ها', `<div>${alertList()}</div>`))

/* global search: pages, products, orders and things to do in one list */
const DOS = [['plus', 'ثبت محصول تازه', () => go('products/new')], ['plus', 'ثبت سفارش تازه', () => act.newOrder()], ['scan', 'شروع شمارش انبار', () => go('stocktake')], ['sheet', 'ورود محصول از اکسل', () => go('excel')], ['alert', 'دیدن کالاهای ناموجود', () => { S.view = 'out'; go('products') }]]
let hits = [], cur = 0
function find(q) {
  const n = norm(q), has = (t) => !n || norm(t).includes(n), g = []
  const pg = ROOMS.flatMap((r) => r.pages.map((p) => [r, p])).concat([[ROOMS[1], ['sizes', 'سایزها']], [ROOMS[1], ['size-guide', 'راهنمای سایز']], [ROOMS[1], ['attributes', 'ویژگی‌ها']]]).filter(([r, p]) => n && has(`${p[1]} ${r.name}`)).slice(0, 5)
  g.push(['کارها', DOS.filter((d) => has(d[1])).map((d) => ({ i: ic(d[0]), t: d[1], f: d[2] }))])
  g.push(['صفحه‌ها', pg.map(([r, p]) => ({ i: ic(r.id), t: p[1], s: r.name, f: () => go(p[0]) }))])
  g.push([n ? 'محصول‌ها' : 'پرفروش‌ها', (n ? P : D.best.slice(0, 3)).filter((p) => has(p.name) || p.variants.some((v) => has(v.sku))).slice(0, 5).map((p) => ({ i: `<img src="${p.image}" alt="">`, t: p.name, s: `${fa(p.stock)} عدد`, f: () => go('products/' + p.id) }))])
  g.push(['سفارش‌ها', n ? D.orders.filter((o) => String(o.no).includes(n) || has(o.customer)).slice(0, 4).map((o) => ({ i: ic('counter'), t: `سفارش ${fd(o.no)}، ${o.customer}`, s: o.statusLabel, f: () => go('orders/' + o.no) })) : []])
  hits = g.flatMap((x) => x[1]); cur = 0; let k = 0
  return hits.length ? g.filter((x) => x[1].length).map(([t, l]) => `<li class="g" role="presentation">${t}</li>${l.map((h) => `<li role="option" id="op${k}" aria-selected="${k === 0}" data-do="hit" data-v="${k++}">${h.i}<span class="grow cut">${h.t}</span><small class="muted">${h.s || ''}</small></li>`).join('')}`).join('') : '<li class="g">چیزی پیدا نشد. نام محصول، کد کالا، شماره‌ی سفارش یا نام مشتری را بنویسید.</li>'
}
act.palette = () => { if ($('.pal')) return; open('pal', `<div class="q">${ic('search')}<input data-on="find" role="combobox" aria-expanded="true" aria-controls="hits" aria-activedescendant="op0" aria-label="جست‌وجو در صفحه‌ها، محصول‌ها و سفارش‌ها" placeholder="محصول، سفارش، صفحه یا کار…" autofocus autocomplete="off"></div><ul id="hits" role="listbox" aria-label="نتیجه‌ها">${find('')}</ul>`, (b) => b.setAttribute('aria-label', 'جست‌وجوی سراسری')) }
live.find = (el, v) => { $('#hits').innerHTML = find(v) }
act.hit = (el, v) => { const h = hits[v]; closeAll(); h?.f() }
document.addEventListener('keydown', (e) => { if (!$('.pal')) return; if (/Arrow(Up|Down)/.test(e.key) && hits.length) { e.preventDefault(); $('#op' + cur)?.setAttribute('aria-selected', false); cur = (cur + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length; const o = $('#op' + cur); o.setAttribute('aria-selected', true); o.scrollIntoView({ block: 'nearest' }); $('.pal input').setAttribute('aria-activedescendant', 'op' + cur) } if (e.key === 'Enter' && hits.length) { e.preventDefault(); act.hit(null, cur) } })
pages.missing = { html: () => head('این صفحه پیدا نشد') + empty('نشانی درست نیست', 'از منو ادامه دهید یا با Ctrl K دنبال آن بگردید.', '<a class="btn primary" href="#dashboard">برو به داشبورد</a>') }
