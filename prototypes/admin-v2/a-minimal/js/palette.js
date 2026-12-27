// Ctrl K: pages, products, orders, customers and commands in one line.
{
  const { D, S, $, $$, fa, fd, icon, kbd, layer, close, go, on, norm, esc, cname } = A
  const cmds = () => [['محصول تازه', 'plus', () => go('products/new')], ['سفارش تلفنی تازه', 'phone', () => A.newOrder()], ['دیدن کالاهای ناموجود', 'filter', () => { S.pv = 'out'; go('products') }], ['دیدن کالاهای رو به اتمام', 'filter', () => { S.pv = 'low'; go('products') }], ['دیدن سفارش‌های در انتظار', 'bag', () => { S.ov = 'new'; go('orders') }], ['شروع شمارش انبار', 'check', () => go('stocktaking')], ['ورود محصولات از اکسل', 'file', () => go('excel')], ['خروجی اکسل', 'file', () => go('excel/export')], ['کلیدهای میان‌بر', 'key', () => A.keys()]]
  let hits = [], at = 0
  const find = (q) => {
    const k = norm(q), has = (t) => norm(t).includes(k), out = []
    const add = (g, l, n) => l.slice(0, n).forEach((x) => out.push({ g, ...x }))
    const c = cmds().map(([t, i, f]) => ({ t, i, f })), pg = A.groups.flatMap((g) => g.items.filter(Boolean).map((i) => ({ t: i[1], i: g.icon, m: g.name === i[1] ? '' : g.name, k: i[2] && `G ${i[2]}`, f: () => go(i[0]) })))
    if (!k) { add('کارها', c, 5); add('رفتن به', pg.filter((x) => x.k), 7); return out }
    add('محصولات', D.products.filter((p) => has(p.name) || p.variants.some((v) => norm(v.sku).includes(k))).map((p) => ({ t: p.name, img: p.image, m: p.stock ? `${fa(p.stock)} عدد` : 'ناموجود', f: () => go(`products/${p.id}`) })), 6)
    if (/\d/.test(k)) add('سفارش‌ها', D.orders.filter((o) => String(o.no).includes(k)).map((o) => ({ t: `سفارش ${fd(o.no)}، ${o.customer}`, i: 'bag', m: D.STATUS[o.status], f: () => go(`orders/${o.no}`) })), 5)
    add('رفتن به', pg.filter((x) => has(x.t)), 6); add('کارها', c.filter((x) => has(x.t)), 5)
    add('مشتریان', D.customers.filter((c) => has(c.name)).map((c) => ({ t: c.name, i: 'users', m: `${fa(c.orders)} سفارش`, f: () => go(`customers/${c.name}`) })), 4)
    return out
  }
  const draw = (box) => { const r = $('.res', box); let g = ''; r.innerHTML = hits.length ? hits.map((x, i) => `${x.g !== g ? `<h3>${g = x.g}</h3>` : ''}<div class="it${i === at ? ' on' : ''}" role="option" id="p-${i}" data-i="${i}" aria-selected="${i === at}">${x.img ? `<img class="th" src="${x.img}" alt="">` : icon(x.i)}<span>${esc(x.t)}</span>${x.m ? `<em>${x.m}</em>` : ''}${x.k ? kbd(x.k) : ''}</div>`).join('') : '<p class="none">چیزی با این نام پیدا نشد. نام محصول، شماره‌ی سفارش یا نام صفحه را بنویسید.</p>'; $('input', box).setAttribute('aria-activedescendant', `p-${at}`); $('.on', r)?.scrollIntoView({ block: 'nearest' }) }
  A.palette = () => {
    if (A.stack.some((l) => l.el.classList.contains('palette'))) return
    const run = (i) => { const f = hits[i]?.f; if (f) { close(true); f() } }
    layer({ kind: 'palette', label: 'جستجو یا فرمان', html: `<div class="q">${icon('search')}<input autofocus type="text" id="pal" role="combobox" aria-expanded="true" aria-controls="pal-r" aria-label="جستجو یا فرمان" placeholder="نام محصول، شماره‌ی سفارش، صفحه یا کار" autocomplete="off"></div><div class="res" id="pal-r" role="listbox" aria-label="نتیجه‌ها"></div><div class="ft"><span>${kbd('↑↓')} جابه‌جایی</span><span>${kbd('Enter')} باز کردن</span><span>${kbd('Esc')} بستن</span></div>`, onmount: (b) => {
      hits = find(''); at = 0; draw(b)
      $('input', b).oninput = (e) => { hits = find(e.target.value); at = 0; draw(b) }
      b.onkeydown = (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % (hits.length || 1); draw(b) } if (e.key === 'Enter') { e.preventDefault(); run(at) } }
      $('.res', b).onclick = (e) => { const it = e.target.closest('.it'); if (it) run(+it.dataset.i) }
    } })
  }
  on('palette', () => A.palette())
}
