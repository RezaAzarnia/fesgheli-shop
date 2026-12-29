// Rail with flyouts, top line, phone bar, quick add, alerts.
{
  const { D, S, $, $$, fa, fd, icon, kbd, ib, menu, drawer, on, go, close, esc, later } = A
  A.live = { low: () => D.products.filter((p) => p.status === 'published' && p.stock > 0 && p.stock <= 8), out: () => D.products.filter((p) => p.status === 'published' && p.stock === 0), by: (s) => D.orders.filter((o) => o.status === s), drafts: () => D.products.filter((p) => p.status === 'draft') }
  // [route, name, letter after g, later phase?, live number]
  A.groups = [
    { id: 'today', name: 'داشبورد', icon: 'sun', items: [['dashboard', 'داشبورد', 'D']] },
    { id: 'goods', name: 'محصولات', icon: 'shirt', items: [['products', 'محصولات', 'P'], ['images', 'تصاویر', 'I'], null, ['categories', 'دسته‌بندی‌ها', 'C'], ['collections', 'کالکشن‌ها', 'L'], null, ['brands', 'برندها'], ['colors', 'رنگ‌ها'], ['sizes', 'سایزها'], ['size-guide', 'راهنمای سایز'], ['attributes', 'ویژگی‌ها']] },
    { id: 'stock', name: 'انبار', icon: 'box', items: [['stock', 'موجودی', 'S'], ['movements', 'گردش کالا', 'M'], ['stocktaking', 'انبارگردانی', 'T'], ['excel', 'ورود و خروج اکسل', 'X']] },
    { id: 'sale', name: 'سفارش‌ها', icon: 'bag', items: [['orders', 'سفارش‌ها', 'O', 1, () => A.live.by('new').length], ['shipping', 'ارسال', 'H', 1, () => A.live.by('ready').length], ['returns', 'مرجوعی', '', 1]] },
    { id: 'people', name: 'مشتریان', icon: 'users', items: [['customers', 'مشتریان', 'U', 1]] },
    { id: 'offers', name: 'تخفیف‌ها', icon: 'tag', items: [['discounts', 'تخفیف‌ها', '', 1]] },
    { id: 'money', name: 'امور مالی', icon: 'coin', items: [['finance', 'سود و هزینه', 'F', 1], ['purchases', 'خریدها', '', 1], ['suppliers', 'فروشنده‌ها', '', 1], ['expenses', 'هزینه‌ها', '', 1]] },
    { id: 'reports', name: 'گزارش‌ها', icon: 'chart', items: [['sales', 'گزارش‌ها', 'R', 1]] },
    { id: 'manage', name: 'تنظیمات', icon: 'cog', items: [['settings', 'فروشگاه', '', 1], ['users', 'کاربران و دسترسی', '', 1]] },
  ]
  const groupOf = (r) => A.groups.find((g) => g.items.some((i) => i && i[0] === r)) ?? A.groups[0]
  const list = (g, cur) => g.items.map((i) => !i ? '<hr>' : `<a href="#${i[0]}"${i[0] === cur ? ' aria-current="page"' : ''}>${i[1]}${i[4]?.() ? `<b>${fa(i[4]())}</b>` : i[2] ? `<b class="ltr">G ${i[2]}</b>` : ''}</a>`).join('')
  let cur = 'dashboard', openG = null
  const drawFly = (g, float) => { const f = $('#fly'); f.hidden = !g; if (!g) return; f.className = float ? 'float' : ''; f.innerHTML = `<header><h2>${g.name}</h2>${ib('pin', S.pin ? 'جمع کردن منو' : 'ثابت نگه داشتن منو', 'pin', { cls: S.pin ? 'on' : '' })}</header>${list(g, cur)}${g.items.some((i) => i?.[3]) ? `<hr><p class="fl">این بخش در فاز بعد فعال می‌شود؛ اینجا طرح آن را می‌بینید.</p>` : ''}` }
  const sync = () => { $$('.rb[aria-expanded]').forEach((b) => b.setAttribute('aria-expanded', b.dataset.v === openG)) }
  A.closeFly = () => { if (!openG) return false; const g = openG; openG = null; const pg = groupOf(cur); drawFly(S.pin && pg.items.length > 1 ? pg : null); sync(); $(`.rb[data-v="${g}"]`)?.focus(); return true }
  on('group', (el) => { const g = A.groups.find((x) => x.id === el.dataset.v); if (S.pin && innerWidth > 1100) return go(g.items[0][0]); if (openG === g.id) return A.closeFly(); openG = g.id; drawFly(g, true); sync(); $('#fly a')?.focus({ preventScroll: true }) })
  on('pin', () => { S.pin = !S.pin; openG = null; const g = groupOf(cur); drawFly(S.pin && g.items.length > 1 ? g : null); sync(); A.render() })
  document.addEventListener('pointerdown', (e) => { if (openG && !e.target.closest('#fly,#rail')) A.closeFly() })
  A.shell = (key, p, args) => {
    cur = key; const g = groupOf(key), it = g.items.find((i) => i && i[0] === key), wait = A.live.by('new').length
    $('#rail').innerHTML = `<a class="logo" href="#dashboard" aria-label="فسقلی، داشبورد">ف</a>${A.groups.map((x) => `${x.id === 'manage' ? '<span class="sp"></span>' : ''}${x.items.length === 1 ? `<a class="rb ${x === g ? 'on' : ''}" href="#${x.items[0][0]}">${icon(x.icon, 20)}${x.name}</a>` : `<button type="button" class="rb ${x === g ? 'on' : ''}" id="rb-${x.id}" data-do="group" data-v="${x.id}" aria-expanded="false" aria-haspopup="true">${icon(x.icon, 20)}${x.name}</button>`}`).join('')}`
    openG = null; drawFly(S.pin && innerWidth > 1100 && g.items.length > 1 ? g : null)
    const tail = p.crumb?.(args)
    $('#top').innerHTML = `<nav class="crumb" aria-label="مسیر">${g.items.length > 1 ? `<span class="hide-s">${g.name}</span>${icon('fwd', 13)}` : ''}${tail ? `<a href="#${key}">${it?.[1] ?? p.title}</a>${icon('fwd', 13)}<span aria-current="page">${esc(tail)}</span>` : `<span aria-current="page">${it?.[1] ?? p.title}</span>`}</nav><span class="demo">${D.note}</span><span class="gap"></span><button type="button" class="find" id="find" data-do="palette" aria-label="جستجو یا فرمان">${icon('search')}<span>جستجو یا فرمان</span>${kbd('Ctrl K')}</button>${ib('plus', 'ثبت تازه', 'add', { id: 'add' })}${ib('bell', `اعلان‌ها، ${fa(D.alerts.length)} مورد`, 'alerts', { id: 'bell', cls: 'dotted' })}<button type="button" class="me" id="me" data-do="me" aria-label="حساب مالک فروشگاه">م</button>`
    const t = [['dashboard', 'داشبورد', 'sun', 'today'], ['products', 'محصولات', 'shirt', 'goods'], ['stock', 'انبار', 'box', 'stock'], ['orders', 'سفارش‌ها', 'bag', 'sale']]
    $('#tabs').innerHTML = t.map(([h, n, i, id]) => `<a href="#${h}" class="${g.id === id ? 'on' : ''}">${icon(i, 21)}${n}</a>`).join('') + `<button type="button" id="all" data-do="all" class="${t.some((x) => x[3] === g.id) ? '' : 'on'}">${icon('menu', 21)}همه</button>`
  }
  on('add', (el) => menu('ثبت تازه', [['محصول تازه', () => go('products/new'), { icon: 'shirt', key: 'C' }], ['سفارش تلفنی', () => A.newOrder(), { icon: 'phone' }], null, ['اصلاح موجودی', () => go('stock'), { icon: 'box' }], ['شمارش انبار', () => go('stocktaking'), { icon: 'check' }], ['ورود از اکسل', () => go('excel'), { icon: 'file' }]], el))
  const goAl = { stock: ['products', 'دیدن کالاها', () => { S.pv = 'out' }], order: ['orders', 'دیدن سفارش‌ها', () => { S.ov = 'new' }], return: ['returns', 'بررسی مرجوعی'], import: ['excel', 'دیدن خطاها'] }
  on('alerts', () => drawer('اعلان‌ها', `<ul class="lines">${D.alerts.map((a, i) => `<li><span class="gr">${fd(a.text)}<br><small>${a.at}</small></span><button type="button" class="lk" data-do="alert-go" data-v="${i}">${goAl[a.kind][1]}</button></li>`).join('')}</ul>`))
  on('alert-go', (el) => { const x = goAl[D.alerts[el.dataset.v].kind]; x[2]?.(); close(); go(x[0]) })
  on('me', (el) => menu('حساب', [['کلیدهای میان‌بر', () => A.keys(), { icon: 'key', key: '?' }], ['کاربران و دسترسی', () => go('users'), { icon: 'users' }], null, ['خروج', () => go('signin'), { icon: 'back' }]], el))
  on('all', () => drawer('همه‌ی بخش‌ها', `<div class="allnav">${A.groups.map((g) => `<section><h3>${icon(g.icon)}${g.name}${g.items[0][3] ? later : ''}</h3><div>${g.items.filter(Boolean).map((i) => `<a href="#${i[0]}" data-do="close-nav"${i[0] === cur ? ' aria-current="page"' : ''}>${i[1]}</a>`).join('')}</div></section>`).join('')}</div>`))
  A.keys = () => A.modal('کلیدهای میان‌بر', `<dl class="keys">${[['جستجو و فرمان', 'Ctrl K'], ['مورد بعدی و قبلی فهرست', 'J / K'], ['باز کردن', 'Enter'], ['بستن', 'Esc'], ['انتخاب ردیف', 'X'], ['ویرایش سریع محصول', 'E'], ['جستجو در همین فهرست', '/'], ['محصول تازه', 'C'], ['رفتن به محصولات', 'G P'], ['رفتن به سفارش‌ها', 'G O'], ['رفتن به موجودی', 'G S'], ['رفتن به داشبورد', 'G D']].map(([t, k]) => `<div><dt>${t}</dt><dd>${kbd(k)}</dd></div>`).join('')}</dl><p class="hint">این کلیدها با صفحه‌کلید فارسی هم کار می‌کنند.</p>`)
}
