/* Fesgholi admin prototype. Sample data only: no network, nothing is stored. */
const $ = (s, r = document) => r.querySelector(s)
const $$ = (s, r = document) => [...r.querySelectorAll(s)]
const fa = (v) => String(v).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d])
const en = (v) => String(v).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
const money = (n) => fa(Math.round(n).toLocaleString('en-US')).replace(/,/g, '٬')
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const IMG = '../../front/public'
const P = window.PRODUCTS

const ICON = {
  face: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM9 11h.01M15 11h.01M9 14.5c1.5 1.8 4.5 1.8 6 0',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM20 20l-4-4', plus: 'M12 5v14M5 12h14', bell: 'M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20h4', menu: 'M4 7h16M4 12h16M4 17h16',
  home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z', box: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8', grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', tag: 'M4 4h8l8 8-8 8-8-8zM8 8h.01', stack: 'M12 4 4 8l8 4 8-4zM4 12l8 4 8-4M4 16l8 4 8-4',
  ruler: 'M3 15 15 3l6 6L9 21zM7 11l2 2M10 8l3 3M13 5l2 2', cart: 'M3 5h3l2 10h10l2-7H7M9 19h.01M17 19h.01', coin: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM12 8v8M9.500 10h4a1.500 1.500 0 0 1 0 3h-3', pos: 'M5 4h14v7H5zM4 11h16v9H4zM8 15h3',
  bag: 'M6 8h12l1 12H5zM9 8a3 3 0 0 1 6 0', users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM3 20c0-4 3-6 6-6s6 2 6 6M16 4a3.5 3.5 0 0 1 0 7M18 14c2 1 3 3 3 6', card: 'M3 6h18v12H3zM3 10h18M7 15h3', percent: 'M6 18 18 6M8 9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM16 18a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z',
  truck: 'M3 6h11v10H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z', back: 'M9 7 4 12l5 5M4 12h11a5 5 0 0 1 5 5', page: 'M6 3h8l4 4v14H6zM9 11h6M9 15h6', star: 'm12 4 2.4 5 5.6.8-4 3.9.9 5.5L12 16.600l-4.900 2.600.9-5.500-4-3.900 5.600-.8z', send: 'M4 12 20 4l-5 16-3-7z',
  chart: 'M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6', key: 'M8 15a4 4 0 1 1 3.500-6H21v3h-2v3h-3v-3h-4.500A4 4 0 0 1 8 15Z', shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z', gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M18.400 5.600l-2.100 2.100M7.700 16.300l-2.100 2.100', close: 'M6 6l12 12M18 6 6 18', warn: 'M12 4 3 20h18zM12 10v4M12 17h.01',
}
const ic = (n, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON[n]}"/></svg>`

/* 18 modules of the brief, plus size guides, purchasing, profit and the in-store till. Third value: icon, fourth: later release. */
const NAV = [
  ['', [['dashboard', 'داشبورد', 'home']]],
  ['فروش', [['orders', 'سفارش‌ها', 'bag'], ['shipping', 'ارسال و تحویل', 'truck'], ['returns', 'مرجوعی و تعویض', 'back'], ['customers', 'مشتریان', 'users'], ['pos', 'فروش حضوری', 'pos', '۲']]],
  ['کالا', [['products', 'محصولات', 'box'], ['variants', 'تنوع رنگ و سایز', 'grid'], ['categories', 'دسته و کالکشن', 'stack'], ['basics', 'برند، رنگ و سایز', 'star'], ['sizes', 'راهنمای سایز', 'ruler'], ['inventory', 'موجودی انبار', 'tag'], ['stocktake', 'انبارگردانی', 'page'], ['purchases', 'خرید و تأمین', 'cart']]],
  ['مالی', [['payments', 'پرداخت و مالی', 'card'], ['finance', 'سود و هزینه', 'coin'], ['reports', 'گزارش‌ها', 'chart']]],
  ['سایت و بازاریابی', [['content', 'محتوای سایت', 'page'], ['coupons', 'تخفیف و جشنواره', 'percent'], ['reviews', 'نظرات', 'star'], ['marketing', 'پیام و اعلان', 'send']]],
  ['مدیریت', [['staff', 'کاربران و نقش‌ها', 'key'], ['security', 'امنیت و رخدادها', 'shield'], ['settings', 'تنظیمات فروشگاه', 'gear']]],
]
const MOD = Object.fromEntries(NAV.flatMap(([, l]) => l.map((m) => [m[0], m])))
MOD.account = ['account', 'حساب من', 'key']; MOD.login = ['login', 'ورود', 'key']

const ST = {
  wait: ['در انتظار پرداخت', 'wait'], paid: ['پرداخت‌شده', 'paid'], work: ['در حال آماده‌سازی', 'work'], packed: ['بسته‌بندی‌شده', 'work'], ship: ['ارسال‌شده', 'ship'], done: ['تحویل‌شده', 'done'], review: ['بررسی پرداخت', 'bad'], cancel: ['لغوشده', 'wait'],
}
const NEXT = { paid: ['work', 'شروع آماده‌سازی'], work: ['packed', 'ثبت بسته‌بندی'], packed: ['ship', 'ثبت ارسال و کد رهگیری'], ship: ['done', 'ثبت تحویل'] }
const NAMES = ['مشتری نمونه ۱', 'مشتری نمونه ۲', 'مشتری نمونه ۳', 'مشتری نمونه ۴', 'مشتری نمونه ۵', 'مشتری نمونه ۶', 'مشتری نمونه ۷']
const CITY = ['تهران', 'اصفهان', 'شیراز', 'مشهد', 'کرج', 'رشت', 'یزد']
const SEQ = ['paid', 'work', 'review', 'packed', 'paid', 'wait', 'ship', 'work', 'done', 'ship', 'paid', 'done', 'packed', 'cancel', 'done', 'work', 'ship', 'done', 'wait', 'done', 'done', 'ship', 'done', 'done', 'work', 'done']
const ORDERS = SEQ.map((s, i) => {
  const items = [P[i % P.length], ...(i % 3 ? [P[(i * 5 + 3) % P.length]] : [])].map((p, k) => ({ p, qty: k ? 1 : 1 + (i % 4 === 1), size: p.sizeOptions[(i + k) % p.sizeOptions.length], color: p.colors[0].name }))
  const sub = items.reduce((t, x) => t + x.p.price * x.qty, 0)
  const ship = sub >= 800000 ? 0 : 42000
  const mins = [12, 47, 65, 130, 190, 8, 1500, 320, 4300, 1700, 410, 5200, 560, 900, 6100, 1650, 2100, 7300, 14, 7900, 8600, 2500, 9100, 9800, 1980, 11000][i]
  return { id: 'FES-' + (100286 - i), s, items, sub, ship, total: sub + ship, name: NAMES[i % 7], city: CITY[(i * 3) % 7], mins }
})
const ago = (m) => (m < 60 ? `${fa(m)} دقیقه پیش` : m < 1440 ? `${fa(Math.round(m / 60))} ساعت پیش` : `${fa(Math.round(m / 1440))} روز پیش`)
const badge = (s) => `<span class="st ${ST[s][1]}">${ST[s][0]}</span>`
const toast = (t) => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600) }

/* ── chrome ── */
function chrome(cur) {
  const n = { orders: ORDERS.filter((o) => ['paid', 'work', 'packed', 'review'].includes(o.s)).length, returns: RET.filter((r) => r.st !== 'بسته شد').length, reviews: REV.filter((r) => r[3] === 'منتظر').length }
  $('#side').innerHTML = `<div class="brand"><i>${ic('face', 20)}</i><div><b>فسقلی</b><small>پنل مدیریت</small></div></div><nav>` +
    NAV.map(([h, l]) => (h ? `<h3>${h}</h3>` : '') + l.map((m) => `<a href="#${m[0]}" title="${m[1]}" ${m[0] === cur ? 'aria-current="page"' : ''}><span data-i>${ic(m[2])}</span><span>${m[1]}</span>${n[m[0]] ? `<em>${fa(n[m[0]])}</em>` : m[3] ? `<small class="later">نسخه ${m[3]}</small>` : ''}</a>`).join('')).join('') + '</nav>'
}
$$('[data-i]').forEach((e) => (e.innerHTML = ic(e.dataset.i)))
$('#burger').innerHTML = ic('menu')
$('#quickPop').innerHTML = [['محصول تازه', '#products/new'], ['ورود محصولات از اکسل', '#products/import'], ['کد تخفیف', '#coupons'], ['ویرایش صفحه‌ی اصلی', '#content']].map(([t, h]) => `<a href="${h}">${t}</a>`).join('')
$('#bellPop').innerHTML = [['یک پرداخت نیاز به بررسی دارد', 'پاسخ درگاه نامشخص است، ۶۵ دقیقه پیش', '#orders'], ['موجودی «سرهمی بافت ملو» رو به پایان است', 'سایز ۳ تا ۶ ماه، ۲ عدد باقی مانده', '#variants'], ['۲ درخواست مرجوعی تازه', 'در انتظار بررسی', '#returns']].map(([a, b, h]) => `<a href="${h}">${a}<small>${b}</small></a>`).join('')
const pops = [['#quick', '#quickPop'], ['#bell', '#bellPop']]
const closePops = () => pops.forEach(([b, p]) => { $(p).hidden = true; $(b).setAttribute('aria-expanded', 'false') })
pops.forEach(([b, p]) => $(b).addEventListener('click', (e) => { e.stopPropagation(); const open = $(p).hidden; closePops(); $(p).hidden = !open; $(b).setAttribute('aria-expanded', String(open)) }))
document.addEventListener('click', (e) => { closePops(); const t = e.target.closest('[data-toast]'); if (t) toast(t.dataset.toast) })
const small = () => innerWidth <= 860
const setNav = (o) => { document.body.classList.toggle('nav-open', o); $('#scrim').hidden = !o }
$('#burger').onclick = () => { if (small()) setNav(!document.body.classList.contains('nav-open')); else { const m = document.body.classList.toggle('mini'); $('#burger').setAttribute('aria-expanded', String(!m)) } }
$('#scrim').onclick = () => setNav(false)

/* ── dashboard ── */
let range = 7
const RANGE = { 1: 'امروز', 7: '۷ روز', 30: '۳۰ روز' }
const series = (n, seed) => Array.from({ length: n }, (_, i) => Math.round((6.2 + 2.4 * Math.sin(i * 0.9 + seed) + 1.5 * Math.sin(i * 2.3 + seed * 2) + (i / n) * 1.6) * 1e6))
function dashData() {
  const n = range === 1 ? 12 : range
  const k = range === 1 ? 0.11 : 1
  const cur = series(n, 1).map((v) => Math.round(v * k)), prev = series(n, 2.2).map((v) => Math.round(v * k * 0.9))
  const lab = range === 1 ? cur.map((_, i) => `ساعت ${fa(i * 2)}`) : cur.map((_, i) => new Intl.DateTimeFormat('fa-IR-u-ca-persian', { day: 'numeric', month: 'long' }).format(new Date(2026, 11, 26 - (n - 1 - i))))
  const sum = (a) => a.reduce((x, y) => x + y, 0)
  return { cur, prev, lab, total: sum(cur), ptotal: sum(prev) }
}
const delta = (a, b) => { const d = Math.round(((a - b) / b) * 100); return `<span class="delta ${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '▲' : '▼'} ${fa(Math.abs(d))}٪ <em>نسبت به دوره‌ی قبل</em></span>` }
function lineChart({ cur, prev, lab }, W) {
  const H = 210, L = 44, B = 24, T = 10, max = Math.max(...cur, ...prev) * 1.1
  const step = [0.25, 0.5, 1, 2, 5].map((s) => s * 1e6).find((s) => max / s <= 5) || 5e6
  const x = (i) => L + 8 + (i * (W - L - 24)) / (cur.length - 1), y = (v) => T + (H - T - B) * (1 - v / max)
  const path = (a) => a.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')
  let g = ''
  for (let v = 0; v <= max; v += step) g += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="#F0EBE4"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${fa(v / 1e6).replace('.', '٫')}</text>`
  const every = Math.ceil(cur.length / Math.max(3, Math.floor(W / 95)))
  g += lab.map((t, i) => (i % every ? '' : `<text x="${x(i)}" y="${H - 4}" text-anchor="middle" class="d">${t}</text>`)).join('')
  const last = cur.length - 1
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="نمودار فروش، جدول داده در دسترس است" data-chart>${g}<path d="${path(prev)}" fill="none" stroke="#A99C93" stroke-width="1.500" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/><path d="${path(cur)}" fill="none" stroke="#9B513D" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/><circle cx="${x(last)}" cy="${y(cur[last])}" r="4" fill="#9B513D" stroke="#fff" stroke-width="2"/><g data-x hidden><line y1="${T}" y2="${H - B}" stroke="#786B63"/><circle r="4.500" fill="#9B513D" stroke="#fff" stroke-width="2"/></g></svg>`
}
function wireChart(d) {
  const host = $('#chart'), W = Math.max(280, host.clientWidth)
  host.innerHTML = lineChart(d, W)
  const svg = $('[data-chart]'), tip = $('#tip'), gx = $('[data-x]', svg), L = 44, max = Math.max(...d.cur, ...d.prev) * 1.1
  svg.onpointermove = (e) => {
    const r = svg.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W
    const i = Math.max(0, Math.min(d.cur.length - 1, Math.round(((px - L - 8) / (W - L - 24)) * (d.cur.length - 1))))
    const cx = L + 8 + (i * (W - L - 24)) / (d.cur.length - 1), cy = 10 + 176 * (1 - d.cur[i] / max)
    gx.removeAttribute('hidden'); const [l, c] = gx.children; l.setAttribute('x1', cx); l.setAttribute('x2', cx); c.setAttribute('cx', cx); c.setAttribute('cy', cy)
    tip.hidden = false; tip.innerHTML = `${d.lab[i]}<br>این دوره: <b>${money(d.cur[i])}</b> تومان<br>دوره‌ی قبل: ${money(d.prev[i])} تومان`
    tip.style.top = r.top + 8 + 'px'; const tx = r.left + (cx / W) * r.width; tip.style.left = Math.max(6, tx > innerWidth / 2 ? tx - tip.offsetWidth - 12 : tx + 12) + 'px'
  }
  svg.onpointerleave = () => { tip.hidden = true; gx.setAttribute('hidden', '') }
}
let asTable = false
function dashboard() {
  const mode = $('#state').value, v = $('#view')
  const head = `<div class="head"><div><h1>داشبورد</h1><p>شنبه ۵ دی ۱۴۰۵</p></div><div class="seg" role="group" aria-label="بازه‌ی زمانی">${Object.entries(RANGE).map(([k, t]) => `<button data-r="${k}" aria-pressed="${+k === range}">${t}</button>`).join('')}</div></div>`
  if (mode === 'loading') { v.innerHTML = head + `<div aria-busy="true" aria-label="در حال بارگذاری"><div class="sk" style="height:84px;margin-bottom:14px"></div><div class="grid g-main"><div class="sk" style="height:330px"></div><div class="sk" style="height:330px"></div></div><div class="sk" style="height:240px"></div></div>`; return }
  if (mode === 'error') { v.innerHTML = head + `<div class="card blank"><b>آمار داشبورد دریافت نشد</b><p>ارتباط با سرور برقرار نشد. سفارش‌ها و موجودی دست نخورده‌اند و از منو در دسترس هستند. کد پیگیری: <span class="ltr">req_7F2A91</span></p><button class="btn primary" id="retry">تلاش دوباره</button></div>`; $('#retry').onclick = () => { $('#state').value = 'ok'; route() }; return }
  if (mode === 'empty') { v.innerHTML = head + `<div class="card blank"><b>هنوز سفارشی ثبت نشده است</b><p>برای شروع فروش، این سه کار را به ترتیب انجام دهید: محصول و موجودی را وارد کنید، تعرفه‌ی ارسال را تنظیم کنید و درگاه پرداخت را متصل کنید.</p><a class="btn primary" href="#products">افزودن اولین محصول</a></div>`; return }
  const d = dashData(), cnt = Math.round(d.total / 742000), pc = Math.round(d.ptotal / 731000)
  const q = (s) => ORDERS.filter((o) => o.s === s)
  const old = (s) => Math.max(0, ...q(s).map((o) => o.mins))
  const flow = [['wait', 'منتظر پرداخت', 'رزرو ۱۵ دقیقه‌ای'], ['paid', 'آماده‌ی شروع'], ['work', 'در حال آماده‌سازی'], ['packed', 'منتظر تحویل به پست'], ['ship', 'در راه']]
  const low = [[P[12], '۳ تا ۶ ماه', 2], [P[9], '۰ تا ۳ ماه', 1], [P[0], '۶ تا ۹ ماه', 3]]
  const top = [[P[12], 38], [P[4], 31], [P[9], 27], [P[5], 19], [P[6], 14]]
  v.innerHTML = head +
    `<section class="card flow" aria-label="صف کار سفارش‌ها">${flow.map(([s, t, note]) => { const late = s !== 'wait' && s !== 'ship' && old(s) > 1440; return `<button data-go="${s}"><span>${t}</span><b class="num">${fa(q(s).length)}</b><small class="${late ? 'late' : ''}">${note || (late ? `دیرکرد: قدیمی‌ترین ${ago(old(s))}` : `قدیمی‌ترین ${ago(old(s))}`)}</small></button>` }).join('')}</section>
    <div class="grid g-main"><section class="card"><header><h2>فروش</h2></header><div class="kpis">
      <div><span>فروش خالص</span><b class="num">${money(Math.round(d.total / 1000) * 1000)} <small>تومان</small></b>${delta(d.total, d.ptotal)}</div>
      <div><span>سفارش پرداخت‌شده</span><b class="num">${fa(cnt)}</b>${delta(cnt, pc)}</div>
      <div><span>میانگین هر سفارش</span><b class="num">${money(Math.round(d.total / cnt / 1000) * 1000)} <small>تومان</small></b>${delta(d.total / cnt, d.ptotal / pc)}</div>
      <div><span>مشتری تازه</span><b class="num">${fa(Math.max(1, Math.round(cnt * 0.38)))}</b>${delta(38, 41)}</div></div>
      <div class="chart"><div class="legend"><span><i></i>این دوره</span><span><i class="prev"></i>دوره‌ی قبل</span><span style="color:var(--muted)">میلیون تومان</span><button id="tbl">${asTable ? 'نمایش نمودار' : 'نمایش جدول'}</button></div>
      ${asTable ? `<div class="tw" style="max-height:210px;overflow:auto"><table><thead><tr><th>زمان</th><th>این دوره</th><th>دوره‌ی قبل</th></tr></thead><tbody>${d.lab.map((l, i) => `<tr><td>${l}</td><td class="num">${money(d.cur[i])}</td><td class="num">${money(d.prev[i])}</td></tr>`).join('')}</tbody></table></div>` : '<div id="chart" style="height:210px"></div>'}</div></section>
    <section class="card todo"><header><h2>نیاز به رسیدگی</h2></header><ul>
      <li><a href="#orders" data-open="${ORDERS[2].id}"><span class="sev red">${ic('warn', 15)}</span><span><b>پرداخت نامشخص در سفارش ${fa(ORDERS[2].id.slice(4))}</b><small>درگاه پاسخ قطعی نداده است. کالا تا روشن شدن نتیجه نگه داشته شده.</small></span></a></li>
      <li><a href="#orders"><span class="sev red">${ic('truck', 15)}</span><span><b>${fa(q('work').filter((o) => o.mins > 1440).length)} سفارش بیش از یک روز معطل مانده</b><small>هنوز بسته‌بندی نشده‌اند.</small></span></a></li>
      ${low.map(([p, s, n]) => `<li><a href="#variants"><span class="sev amber">${ic('tag', 15)}</span><span><b>${esc(p.name)}</b><small>سایز ${s}، فقط ${fa(n)} عدد مانده</small></span></a></li>`).join('')}
      <li><a href="#returns"><span class="sev sage">${ic('back', 15)}</span><span><b>۲ درخواست مرجوعی</b><small>در انتظار تأیید</small></span></a></li></ul></section></div>
    <div class="grid g-main"><section class="card"><header><h2>سفارش‌های تازه</h2><a href="#orders">همه‌ی سفارش‌ها</a></header><div class="tw recent">${orderTable(ORDERS.slice(0, 6), {})}</div></section>
    <section class="card"><header><h2>پرفروش‌ترین‌ها</h2><a href="#reports">گزارش کامل</a></header><ul class="rank">${top.map(([p, n]) => `<li><span class="prod"><img src="${IMG + p.image}" alt=""><span>${esc(p.name)}</span></span><b class="num">${fa(n)} عدد</b><span class="bar"><i style="width:${(n / top[0][1]) * 100}%"></i></span></li>`).join('')}</ul></section></div>`
  $$('[data-r]').forEach((b) => (b.onclick = () => { range = +b.dataset.r; dashboard() }))
  $$('[data-go]').forEach((b) => (b.onclick = () => { of.s = b.dataset.go; of.page = 0; location.hash = 'orders' }))
  $('#tbl').onclick = () => { asTable = !asTable; dashboard() }
  if (!asTable) wireChart(d)
  wireRows()
}

/* ── orders ── */
const of = { s: 'all', q: '', city: '', sort: 'mins', dir: 1, page: 0, sel: new Set(), cols: { city: true, items: true } }
function orderTable(list, { select, sort }) {
  const h = (k, t) => (sort ? `<th aria-sort="${of.sort === k ? (of.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button data-sort="${k}">${t}${of.sort === k ? (of.dir > 0 ? ' ▲' : ' ▼') : ''}</button></th>` : `<th>${t}</th>`)
  const c = select ? of.cols : { items: true }
  return `<table><thead><tr>${select ? `<th><input type="checkbox" data-all aria-label="انتخاب همه‌ی این صفحه" ${list.length && list.every((o) => of.sel.has(o.id)) ? 'checked' : ''}></th>` : ''}<th>شماره</th>${h('name', 'مشتری')}${c.city ? '<th>شهر</th>' : ''}${c.items ? '<th>کالاها</th>' : ''}${h('total', 'مبلغ (تومان)')}<th>وضعیت</th>${h('mins', 'زمان ثبت')}</tr></thead><tbody>` +
    list.map((o) => `<tr class="click ${of.sel.has(o.id) && select ? 'sel' : ''}" data-o="${o.id}">${select ? `<td><input type="checkbox" data-c="${o.id}" aria-label="انتخاب ${o.id}" ${of.sel.has(o.id) ? 'checked' : ''}></td>` : ''}<td><button class="link ltr num">${fa(o.id.slice(4))}</button></td><td>${o.name}</td>${c.city ? `<td>${o.city}</td>` : ''}${c.items ? `<td>${fa(o.items.reduce((n, i) => n + i.qty, 0))} عدد</td>` : ''}<td class="num">${money(o.total)}</td><td>${badge(o.s)}</td><td>${ago(o.mins)}</td></tr>`).join('') + '</tbody></table>'
}
function wireRows() { $$('[data-o]').forEach((r) => (r.onclick = (e) => { if (e.target.type !== 'checkbox') openOrder(r.dataset.o) })); $$('[data-open]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); openOrder(a.dataset.open) })) }
function orders() {
  const count = (s) => ORDERS.filter((o) => s === 'all' || o.s === s).length
  const qn = en(of.q).trim()
  let list = ORDERS.filter((o) => (of.s === 'all' || o.s === of.s) && (!of.city || o.city === of.city) && (!qn || en(o.id + ' ' + o.name).toLowerCase().includes(qn.toLowerCase())))
  list = [...list].sort((a, b) => (a[of.sort] > b[of.sort] ? 1 : a[of.sort] < b[of.sort] ? -1 : 0) * of.dir)
  const PS = 10, pages = Math.max(1, Math.ceil(list.length / PS)); of.page = Math.min(of.page, pages - 1)
  const rows = list.slice(of.page * PS, of.page * PS + PS)
  const focus = document.activeElement?.id === 'oq' ? document.activeElement.selectionStart : null
  $('#view').innerHTML = `<div class="head"><h1>سفارش‌ها</h1><button class="btn" data-toast="خروجی اکسل در نمونه ساخته نمی‌شود.">خروجی اکسل</button></div><section class="card">
    <div class="tabs" role="tablist">${[['all', 'همه'], ...Object.entries(ST).map(([k, x]) => [k, x[0]])].map(([k, t]) => `<button role="tab" aria-selected="${of.s === k}" data-s="${k}">${t}<small>${fa(count(k))}</small></button>`).join('')}</div>
    <div class="tools"><input class="field" id="oq" placeholder="شماره سفارش یا نام مشتری" aria-label="جستجو در سفارش‌ها" value="${esc(of.q)}"><select class="field" id="oc" aria-label="شهر"><option value="">همه‌ی شهرها</option>${CITY.map((c) => `<option ${c === of.city ? 'selected' : ''}>${c}</option>`).join('')}</select><span class="sp"></span><div class="pop-wrap"><button class="btn" id="cols" aria-haspopup="true">ستون‌ها</button><div class="pop" id="colsPop" hidden>${[['city', 'شهر'], ['items', 'تعداد کالا']].map(([k, t]) => `<label style="display:block;padding:5px 10px"><input type="checkbox" data-col="${k}" ${of.cols[k] ? 'checked' : ''}> ${t}</label>`).join('')}</div></div></div>
    ${of.sel.size ? `<div class="bulk"><b>${fa(of.sel.size)} سفارش انتخاب شده</b><button class="btn sm" data-toast="چاپ برگه‌ی ارسال در نمونه ساخته نشده است.">چاپ برگه‌ی ارسال</button><button class="btn sm" id="clr">لغو انتخاب</button></div>` : ''}
    ${rows.length ? `<div class="tw">${orderTable(rows, { select: true, sort: true })}</div>` : `<div class="blank"><b>سفارشی با این شرایط پیدا نشد</b><p>عبارت جستجو یا وضعیت انتخاب‌شده را تغییر دهید.</p><button class="btn" id="reset">پاک کردن فیلترها</button></div>`}
    <div class="pager"><span>${fa(list.length)} سفارش</span><div><button class="btn sm" id="pp" ${of.page ? '' : 'disabled'}>قبلی</button><span style="padding:3px 8px">${fa(of.page + 1)} از ${fa(pages)}</span><button class="btn sm" id="np" ${of.page < pages - 1 ? '' : 'disabled'}>بعدی</button></div></div></section>`
  $$('[data-s]').forEach((b) => (b.onclick = () => { of.s = b.dataset.s; of.page = 0; orders() }))
  $('#oq').oninput = (e) => { of.q = e.target.value; of.page = 0; orders() }
  if (focus !== null) { $('#oq').focus(); $('#oq').setSelectionRange(focus, focus) }
  $('#oc').onchange = (e) => { of.city = e.target.value; of.page = 0; orders() }
  $('#cols').onclick = (e) => { e.stopPropagation(); $('#colsPop').hidden = !$('#colsPop').hidden }
  $('#colsPop').onclick = (e) => e.stopPropagation()
  $$('[data-col]').forEach((c) => (c.onchange = () => { of.cols[c.dataset.col] = c.checked; orders() }))
  $$('[data-sort]').forEach((b) => (b.onclick = () => { of.dir = of.sort === b.dataset.sort ? -of.dir : 1; of.sort = b.dataset.sort; orders() }))
  $$('[data-c]').forEach((c) => (c.onchange = () => { c.checked ? of.sel.add(c.dataset.c) : of.sel.delete(c.dataset.c); orders() }))
  const all = $('[data-all]'); if (all) all.onchange = () => { rows.forEach((o) => (all.checked ? of.sel.add(o.id) : of.sel.delete(o.id))); orders() }
  $('#pp').onclick = () => { of.page--; orders() }; $('#np').onclick = () => { of.page++; orders() }
  if ($('#clr')) $('#clr').onclick = () => { of.sel.clear(); orders() }
  if ($('#reset')) $('#reset').onclick = () => { Object.assign(of, { s: 'all', q: '', city: '' }); orders() }
  wireRows()
}

/* ── order drawer ── */
let back
function openOrder(id) {
  const o = ORDERS.find((x) => x.id === id), nx = NEXT[o.s]
  back = back || document.activeElement
  const steps = ['wait', 'paid', 'work', 'packed', 'ship', 'done'], at = steps.indexOf(o.s)
  const tl = o.s === 'review' ? [['سفارش ثبت و موجودی رزرو شد', ago(o.mins)], ['بازگشت از درگاه، تأیید نامشخص', 'سیستم هر ۵ دقیقه دوباره استعلام می‌گیرد']] : o.s === 'cancel' ? [['سفارش ثبت شد', ago(o.mins)], ['لغو شد و موجودی آزاد شد', '']] : ['سفارش ثبت و موجودی رزرو شد', 'پرداخت در سرور تأیید شد', 'آماده‌سازی شروع شد', 'بسته‌بندی شد', 'به پست تحویل شد', 'تحویل مشتری شد'].slice(0, at + 1).map((t, i) => [t, i ? 'سیستم یا همکار انبار' : ago(o.mins)])
  $('#drawer').innerHTML = `<header><div><h2 id="dTitle">سفارش <span class="ltr num">${fa(o.id.slice(4))}</span></h2>${badge(o.s)}</div><button class="icon" id="dx" aria-label="بستن">${ic('close')}</button></header><div class="body">
    ${o.s === 'review' ? `<p style="background:var(--red-tint);color:var(--red);border-radius:6px;padding:8px 12px;margin-top:12px">نتیجه‌ی پرداخت از درگاه قطعی نیست. تا روشن شدن آن، سفارش را ارسال نکنید. تأیید دستی پرداخت در این پنل ممکن نیست.</p>` : ''}
    <h3>کالاها</h3>${o.items.map((i) => `<div class="prod" style="padding:5px 0"><img src="${IMG + i.p.image}" alt=""><span style="flex:1">${esc(i.p.name)}<small style="display:block;color:var(--muted)">${i.color}، ${i.size}، ${fa(i.qty)} عدد</small></span><b class="num">${money(i.p.price * i.qty)}</b></div>`).join('')}
    <dl class="sum"><dt>جمع کالاها</dt><dd class="num">${money(o.sub)}</dd><dt>هزینه‌ی ارسال</dt><dd class="num">${o.ship ? money(o.ship) : 'رایگان'}</dd><dt class="tot">مبلغ نهایی</dt><dd class="tot num">${money(o.total)} تومان</dd></dl>
    <h3>گیرنده</h3><dl><dt>نام</dt><dd>${o.name}</dd><dt>شهر</dt><dd>${o.city}</dd><dt>موبایل</dt><dd class="ltr">۰۹•• ••• ••${fa(o.id.slice(-2))}</dd></dl><button class="btn sm" style="margin-top:6px" data-toast="نمایش شماره‌ی کامل، با مجوز جدا و ثبت در تاریخچه انجام می‌شود.">نمایش شماره و نشانی کامل</button>
    <h3>تاریخچه</h3><ul class="tl">${tl.reverse().map(([a, b]) => `<li>${a}<small>${b}</small></li>`).join('')}</ul></div>
    <footer>${nx ? `<button class="btn primary" id="adv" style="flex:1">${nx[1]}</button>` : o.s === 'review' ? `<button class="btn primary" style="flex:1" data-toast="در نسخه‌ی واقعی، سرور دوباره از درگاه استعلام می‌گیرد.">استعلام دوباره از درگاه</button>` : ''}<button class="btn" data-toast="چاپ در نمونه ساخته نشده است.">چاپ</button></footer>`
  $('#drawer').hidden = $('#dScrim').hidden = false; $('#dx').focus(); $('#dx').onclick = closeDrawer
  if (nx) $('#adv').onclick = () => { o.s = nx[0]; toast(`وضعیت سفارش به «${ST[o.s][0]}» تغییر کرد.`); openOrder(id); route(true) }
}
function closeDrawer() { $('#drawer').hidden = $('#dScrim').hidden = true; back?.focus?.(); back = null }
$('#dScrim').onclick = closeDrawer

/* ── variant matrix ── */
const V = P[12], SKU = ['CRM', 'OAT', 'ROS']
const stock0 = V.colors.map((_, c) => V.sizeOptions.map((_, s) => [[9, 2, 11, 6], [4, 7, 0, 5], [12, 8, 3, 1]][c % 3][s]))
let vs = null
function variants() {
  vs = vs || V.colors.map((_, c) => V.sizeOptions.map((_, s) => ({ s: stock0[c][s], p: V.price, on: true })))
  const dirty = (c, s) => vs[c][s].s !== stock0[c][s] || vs[c][s].p !== V.price || !vs[c][s].on
  const n = vs.flatMap((r, c) => r.filter((_, s) => dirty(c, s))).length
  $('#view').innerHTML = `<div class="head"><div class="prod"><img src="${IMG + V.image}" alt="" style="width:46px;height:46px"><div><h1>${esc(V.name)}</h1><p>${fa(V.colors.length)} رنگ در ${fa(V.sizeOptions.length)} سایز، ${fa(vs.flat().reduce((t, x) => t + x.s, 0))} عدد موجود. تغییر موجودی، در صفحه‌ی موجودی انبار</p></div></div><button class="btn" id="bulkp">افزایش ۵ درصدی همه‌ی قیمت‌ها</button></div>
  <section class="card"><div class="tw"><table class="matrix"><thead><tr><th>رنگ</th>${V.sizeOptions.map((s) => `<th>${s}</th>`).join('')}</tr></thead><tbody>${V.colors.map((c, ci) => `<tr><td><b><i class="sw" style="background:${c.swatch}"></i>${c.name.replace(/\s*\(.*\)/, '')}</b></td>${V.sizeOptions.map((s, si) => { const x = vs[ci][si]; return `<td class="${dirty(ci, si) ? 'dirty' : ''} ${x.s ? '' : 'zero'}"><div class="cell"><label for="s${ci}${si}">موجودی</label><input id="s${ci}${si}" readonly title="موجودی فقط از صفحه‌ی موجودی انبار و با علت تغییر می‌کند" value="${fa(x.s)}"><label for="p${ci}${si}">قیمت</label><input id="p${ci}${si}" data-k="p" data-c="${ci}" data-z="${si}" inputmode="numeric" value="${money(x.p)}"><span class="wide"><span class="ltr">MBR-${SKU[ci % 3]}-${['0003', '0306', '0609', '0912'][si]}</span><label>فعال <input type="checkbox" data-k="on" data-c="${ci}" data-z="${si}" ${x.on ? 'checked' : ''}></label></span></div></td>` }).join('')}</tr>`).join('')}</tbody></table></div></section>
  ${n ? `<div class="savebar"><span style="flex:1">${fa(n)} تنوع تغییر کرده و هنوز ذخیره نشده است</span><button class="btn" id="undo">بازگرداندن</button><button class="btn primary" id="save">ذخیره‌ی تغییرات</button></div>` : ''}`
  $$('[data-k]').forEach((i) => (i.onchange = () => { const x = vs[i.dataset.c][i.dataset.z]; if (i.dataset.k === 'on') x.on = i.checked; else { const val = parseInt(en(i.value).replace(/\D/g, ''), 10); if (Number.isNaN(val) || (i.dataset.k === 'p' && !val)) toast('یک عدد معتبر وارد کنید.'); else x[i.dataset.k] = val } variants() }))
  $('#bulkp').onclick = () => { vs.flat().forEach((x) => (x.p = Math.round((x.p * 1.05) / 1000) * 1000)); variants() }
  if (n) { $('#undo').onclick = () => { vs = null; variants() }; $('#save').onclick = () => { toast('در نسخه‌ی واقعی ذخیره و در تاریخچه ثبت می‌شود. این‌جا فقط نمونه است.'); vs = null; variants() } }
}

/* ── global search ── */
const pal = $('#palette')
const openPal = () => { back = document.activeElement; pal.hidden = false; $('#pq').value = ''; find(); $('#pq').focus() }
const closePal = () => { if (!pal.hidden) { pal.hidden = true; back?.focus?.(); back = null } }
// other words staff use for a module
const ALIAS = { coupons: 'کوپن کد تخفیف', content: 'بنر اسلایدر لوگو سئو صفحه‌ها منو', marketing: 'پیامک', inventory: 'انبار', finance: 'هزینه', purchases: 'تأمین‌کننده', staff: 'نقش مجوز همکار', shipping: 'پست پیک', returns: 'تعویض سایز', settings: 'تنظیم درگاه', products: 'اکسل کالا' }
function find() {
  const q = en($('#pq').value).trim()
  const a = ORDERS.filter((o) => !q || en(o.id + ' ' + o.name).toLowerCase().includes(q.toLowerCase())).slice(0, 4).map((o) => `<a href="#orders" data-po="${o.id}"><span>سفارش ${fa(o.id.slice(4))}، ${o.name}</span>${badge(o.s)}</a>`)
  const b = P.filter((p) => q && p.name.includes(q)).slice(0, 4).map((p) => `<a href="#variants"><span>${esc(p.name)}</span><small>${money(p.price)} تومان</small></a>`)
  const c = Object.values(MOD).filter((m) => q && (m[1] + ' ' + (ALIAS[m[0]] || '')).includes(q)).map((m) => `<a href="#${m[0]}"><span>${m[1]}</span><small>بخش</small></a>`)
  $('#pres').innerHTML = [...c, ...a, ...b].join('') || '<p>نتیجه‌ای پیدا نشد. شماره‌ی سفارش یا بخشی از نام کالا را وارد کنید.</p>'
  $$('#pres a').forEach((x) => (x.onclick = (e) => { pal.hidden = true; if (x.dataset.po) { e.preventDefault(); openOrder(x.dataset.po) } }))
}
$('#pq').oninput = find; $('#openSearch').onclick = openPal
pal.onclick = (e) => { if (e.target === pal) closePal() }
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPal() }
  if (e.key === 'Escape') { closePal(); if (!$('#drawer').hidden) closeDrawer(); closePops(); setNav(false) }
  const box = !$('#drawer').hidden ? $('#drawer') : !pal.hidden ? pal : null
  if (e.key === 'Tab' && box) { const f = $$('button,a,input,select', box); if (!f.length) return; const first = f[0], last = f[f.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() } }
})

Object.assign(SCREENS, { dashboard, orders, variants })
function route(keep) {
  const [id0, ...rest] = location.hash.slice(1).split('/'), id = SCREENS[id0] ? id0 : 'dashboard'
  $('#tip').hidden = true; chrome(id); setNav(false); document.title = `${MOD[id][1]} | پنل فسقلی (نمونه)`
  SCREENS[id](rest.join('/')); if (['products', 'sizes'].includes(id)) watchForm()
  if (keep !== true) scrollTo(0, 0)
}
addEventListener('hashchange', () => { if (!$('#drawer').hidden) closeDrawer(); route() })
let rw = innerWidth; addEventListener('resize', () => { if (innerWidth !== rw) { rw = innerWidth; if ($('#chart')) route(true) } })
$('#state').onchange = () => { location.hash = 'dashboard'; route() }
addEventListener('DOMContentLoaded', () => route())
