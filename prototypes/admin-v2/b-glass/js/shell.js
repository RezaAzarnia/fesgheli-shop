// Floating bar with mega popovers, section bar, phone dock, quick actions, router
(() => {
  const { $, $$, ic, ib, act, pages, D, fa, st } = B
  const GROUPS = {
    products: { title: 'محصولات', icon: 'shirt', cols: [['کالا', ['products', 'products/new', 'products/images']], ['چیدمان و پایه', ['products/categories', 'products/collections', 'products/brands', 'products/colors', 'products/sizes', 'products/guide', 'products/attributes']]] },
    stock: { title: 'انبار', icon: 'box', cols: [['موجودی', ['stock', 'stock/moves']], ['شمارش و اکسل', ['stock/count', 'products/excel']]] },
    orders: { title: 'سفارش‌ها', icon: 'bag', cols: [['سفارش', ['orders']], ['پس از سفارش', ['shipping', 'returns']]] },
    customers: { title: 'مشتریان', icon: 'users', to: 'customers', cols: [['', ['customers']]] },
    discounts: { title: 'تخفیف‌ها', icon: 'percent', to: 'discounts', cols: [['', ['discounts']]] },
    money: { title: 'امور مالی', icon: 'coins', cols: [['حساب', ['finance', 'expenses']], ['خرید', ['purchases', 'suppliers']]] },
    reports: { title: 'گزارش‌ها', icon: 'chart', to: 'reports', cols: [['', ['reports']]] },
    shop: { title: 'تنظیمات', icon: 'gear', cols: [['تنظیم', ['settings', 'staff']], ['حساب', ['login']]] },
  }
  // Pages that stand beside each other in the section bar
  const TABS = { products: ['products', 'products/categories', 'products/collections', 'products/brands', 'products/colors', 'products/sizes', 'products/guide', 'products/attributes', 'products/images'], stock: ['stock', 'stock/moves', 'stock/count', 'products/excel'], orders: ['orders', 'shipping', 'returns'], money: ['finance', 'purchases', 'expenses', 'suppliers'], shop: ['settings', 'staff'] }
  const smile = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="#9b513d"/><circle cx="32" cy="32" r="17.500" fill="none" stroke="#fff" stroke-width="3"/><path d="M25 34.500a7 7 0 0 0 14 0" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/><circle cx="26.500" cy="27.500" r="2.300" fill="#fff"/><circle cx="37.500" cy="27.500" r="2.300" fill="#fff"/></svg>'
  const count = (r) => ({ products: D.products.length, orders: D.orders.length, stock: '', customers: D.customers.length })[r]
  const LATER = new Set(['suppliers', 'purchases', 'orders', 'shipping', 'returns', 'customers', 'discounts', 'finance', 'reports', 'expenses', 'settings', 'staff'])
  let here = 'dashboard'
  const bar = () => {
    const g = pages[here]?.group
    $('#top').innerHTML = `<div class="bar glass"><a class="logo" href="#dashboard" aria-label="فسقلی، داشبورد">${smile}<span>فسقلی</span></a>
      <nav class="nav" aria-label="منوی اصلی"><a href="#dashboard" class="${here === 'dashboard' ? 'on' : ''}" ${here === 'dashboard' ? 'aria-current="page"' : ''}>داشبورد</a>${Object.entries(GROUPS).map(([k, x]) => x.to ? `<a href="#${x.to}" class="${g === k ? 'on' : ''}" ${g === k ? 'aria-current="page"' : ''}>${x.title}</a>` : `<button type="button" class="${g === k ? 'on' : ''}" aria-haspopup="true" aria-expanded="false" data-do="mega:${k}">${x.title}</button>`).join('')}</nav><span class="demo">${D.note}</span>
      <button type="button" class="find" data-do="search" aria-label="جست‌وجو، Ctrl K">${ic('search')}<span>جست‌وجو</span><kbd>Ctrl K</kbd></button>
      ${ib('کار تازه', 'plus', 'quickmenu', 'aria-haspopup="true" aria-expanded="false"')}<button type="button" class="ib" aria-label="اعلان‌ها، ${fa(D.alerts.length)} تازه" aria-haspopup="true" aria-expanded="false" data-do="alerts">${ic('bell')}<em>${fa(D.alerts.length)}</em></button><button type="button" class="me" aria-label="حساب من" aria-haspopup="true" aria-expanded="false" data-do="account">م</button></div>`
    const on = (r) => here === r || (r === 'orders' && here.startsWith('order')) ? 'class="on" aria-current="page"' : ''
    $('#dock').className = 'glass'
    $('#dock').innerHTML = `<a href="#dashboard" ${on('dashboard')}>${ic('home', 21)}داشبورد</a><a href="#orders" ${g === 'orders' ? 'class="on"' : ''}>${ic('bag', 21)}سفارش‌ها</a><button type="button" class="plus" aria-label="کار تازه" aria-haspopup="true" aria-expanded="false" data-do="quickmenu">${ic('plus', 22)}</button><a href="#products" ${g === 'products' ? 'class="on"' : ''}>${ic('shirt', 21)}محصولات</a><button type="button" ${g && !['orders', 'products'].includes(g) ? 'class="on"' : ''} data-do="more" aria-haspopup="dialog">${ic('grid', 21)}بیشتر</button>`
  }
  const allLater = (l) => l.every((r) => LATER.has(r)), mark = '<span class="later">فاز بعد</span>'
  const item = (r, _, l) => `<a href="#${r}" data-do="jump:${r}" class="${r === here ? 'on' : ''}">${ic(pages[r].icon ?? 'next')}<span>${pages[r].title}</span>${LATER.has(r) ? (Array.isArray(l) && allLater(l) ? '' : '<span class="later end">فاز بعد</span>') : count(r) ? `<em>${fa(count(r))}</em>` : ''}</a>`
  const SIDE = {
    stock: () => `<h3>رو به اتمام</h3>${D.low.slice(0, 3).map((p) => `<button type="button" class="row sm" data-do="jump:stock">${B.img(p, 34)}<span class="cut grow">${p.name}</span><b class="n">${fa(p.stock)}</b></button>`).join('')}`,
    orders: () => `<h3>امروز</h3>${['new', 'packing', 'ready'].map((k) => `<button type="button" class="row sp" data-do="ordertab:${k}">${st(k)}<b class="n">${fa(D.queue[k])}</b></button>`).join('')}`,
    money: () => { const m = D.range(0, 5); return `<h3>دی تا امروز</h3><div class="row sp"><span>فروش</span><b>${B.mil(m.revenue)} میلیون</b></div><div class="row sp"><span>سود</span><b>${B.mil(m.profit)} میلیون</b></div>` },
    shop: () => `<h3>همکاران</h3>${D.staff.slice(0, 4).map((s) => `<span class="sm">${s.name}</span>`).join('')}`,
  }
  SIDE.products = () => `<h3>پیش‌نویس‌ها</h3>${D.products.filter((p) => p.status === 'draft').slice(0, 3).map((p) => `<button type="button" class="row sm" data-do="jump:products/edit/${p.id}">${B.img(p, 34)}<span class="cut grow">${p.name}</span></button>`).join('')}`
  act.mega = (k, el) => B.pop(el, `<div class="cols">${GROUPS[k].cols.map(([t, l]) => `<div><h3>${t} ${allLater(l) ? mark : ''}</h3>${l.map(item).join('')}</div>`).join('')}<div class="side">${SIDE[k]()}</div></div>`, { cls: 'mega', name: GROUPS[k].title })
  act.jump = (r) => { B.close(true); B.go(r) }
  act.more = () => B.drawer('همه‌ی بخش‌ها', Object.values(GROUPS).map((g) => `<section class="card more"><h3 class="row">${ic(g.icon)}${g.title}${allLater(g.cols.flatMap(([, l]) => l)) ? mark : ''}</h3><div>${g.cols.flatMap(([, l]) => l).map(item).join('')}</div></section>`).join(''))
  act.quickmenu = (_, el) => B.menu(el, [['محصول تازه', 'shirt', 'go:products/new'], ['سفارش تازه', 'bag', 'neworder'], ['اصلاح موجودی', 'swap', 'pickstock'], ['ورود اکسل', 'upload', 'go:products/excel']], { name: 'کار تازه' })
  const GO = { stock: ['box', 'stockout'], order: ['clock', 'ordertab:new'], return: ['back', 'jump:returns'], import: ['sheet', 'jump:products/excel'] }
  B.alertList = () => D.alerts.map((a) => `<li><button type="button" class="alert" data-do="${GO[a.kind][1]}"><span class="ai ${a.kind}">${ic(GO[a.kind][0])}</span><span class="grow">${B.dg(a.text)}<small class="mu">${a.at}</small></span>${ic('next', 15)}</button></li>`).join('')
  act.alerts = (_, el) => B.pop(el, `<h3 style="padding:8px 12px">اعلان‌ها</h3><ul class="alerts">${B.alertList()}</ul>`, { cls: 'wide', name: 'اعلان‌ها' })
  act.account = (_, el) => B.menu(el, [['تنظیمات فروشگاه', 'gear', 'go:settings'], ['کاربران و دسترسی', 'users', 'go:staff'], ['خروج', 'out', 'go:login']], { name: 'حساب من' })
  // Head of a page: section bar, h1, actions
  B.head = (title, acts = '', o = {}) => { const p = pages[here], t = TABS[p.group]; return `${t ? `<div class="sect"><nav class="crumb" aria-label="مسیر"><a href="#dashboard">داشبورد</a>${ic('next', 13)}<a href="#${t[0]}">${GROUPS[p.group].title}</a>${o.up ? `${ic('next', 13)}<span>${o.up}</span>` : ''}</nav><nav class="tabs" aria-label="صفحه‌های ${GROUPS[p.group].title}">${t.map((r) => `<a href="#${r}" ${r === here ? 'class="on" aria-current="page"' : ''}>${pages[r].tab ?? pages[r].title}</a>`).join('')}</nav></div>` : ''}<div class="head"><h1>${title}</h1>${LATER.has(here) || p.later ? '<span class="later">فاز بعد</span>' : ''}${acts ? `<div class="acts">${acts}</div>` : ''}${o.text ? `<p>${o.text}</p>` : ''}</div>` }
  B.redraw = () => { const y = scrollY; B.render(true); scrollTo(0, y) }
  let last = ''
  B.render = (same) => {
    const raw = decodeURI(location.hash.slice(1)) || 'dashboard', key = pages[raw] ? raw : Object.keys(pages).find((k) => k.endsWith('/*') && raw.startsWith(k.slice(0, -1))) ?? 'dashboard', p = pages[key], arg = key.endsWith('/*') ? raw.slice(key.length - 1) : ''
    here = key; if (!same) B.close(true); B.chart.hide(); $('#bulk').innerHTML = ''
    document.body.classList.toggle('bare', !!p.bare); if (last !== key || !same) bar(); last = key
    const v = $('#view'); v.innerHTML = `<div class="page ${p.cls ?? ''}" ${same ? 'style="animation:none"' : ''}>${p.html(arg)}</div>`; p.mount?.(arg); document.title = `${$('h1', v)?.textContent ?? ''}، فسقلی`
    if (!same) { scrollTo(0, 0); const t = $('.tabs .on', v); if (t) t.parentElement.scrollLeft = t.offsetLeft - t.parentElement.clientWidth / 2 + t.offsetWidth / 2; if (!p.bare) v.focus({ preventScroll: true }) }
  }
  addEventListener('hashchange', () => B.render())
})()
