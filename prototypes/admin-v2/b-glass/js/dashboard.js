// Dashboard: first what needs a hand, then how it goes, then details
(() => {
  const { D, ic, btn, fa, dg, mil, money, img, st, act, chart } = B
  let span = 30
  const month = () => D.range(0, 5), azar = () => D.range(30, 35)
  const STAGE = [['new', 'در انتظار پردازش', 'شروع بسته‌بندی'], ['packing', 'در حال بسته‌بندی', 'آماده شد'], ['ready', 'آماده ارسال', 'تحویل به پست']]
  const pipe = () => STAGE.map(([k, t, go]) => {
    const l = D.orders.filter((o) => o.status === k), first = l.at(-1)
    return `<li class="stage ${k}"><button type="button" class="top" data-do="ordertab:${k}"><b>${fa(l.length)}</b><span>${t}</span></button>${first ? `<button type="button" class="first" data-do="peek:${first.no}" aria-label="باز کردن سفارش ${dg(first.no)}">${img(first.items[0], 40)}<span class="cut"><b>${first.customer}</b><small class="mu">${dg(first.label)}، ${dg(first.time)}</small></span></button><button type="button" class="btn s ${k === 'new' ? 'p' : 'soft'}" data-do="advance:${first.no}">${go}</button>` : '<p class="mu sm">سفارشی در این مرحله نیست.</p>'}</li>`
  }).join('')
  const trend = () => {
    const rows = D.daily.slice(-span), prev = span === 60 ? null : D.daily.slice(-2 * span, -span)
    chart.draw('#trend', chart.area, { rows, prev }); const l = B.$('#tl'); if (l) l.innerHTML = chart.legend([['#b2583f', `${fa(span)} روز گذشته`, 1], ...(prev ? [['#c9bcbf', `${fa(span)} روز پیش از آن`, 1]] : [])])
  }
  const weeks = () => Array.from({ length: 6 }, (_, i) => { const from = (5 - i) * 7, r = D.range(from, from + 6), a = D.daily[59 - from - 6], b = D.daily[59 - from]; return { label: b.back ? dg(b.label) : 'امروز', title: dg(`${a.label} تا ${b.label}`), a: r.revenue, b: r.cost + r.expense } })
  B.page('dashboard', {
    title: 'داشبورد', icon: 'home', cls: 'dash', words: 'خانه فروش سود',
    html: () => {
      const t = D.range(0, 0), y = D.range(1, 1), m = month(), a = azar(), g = m.revenue / a.revenue - 1, best = D.best.slice(0, 6)
      return `<section class="hero">
        <div class="now"><h1>امروز، ${dg(D.today)}</h1><p class="big">${fa(t.revenue)}<small>تومان فروش</small></p><p class="mu">${fa(t.orders)} سفارش تا این ساعت. دیروز در تمام روز ${mil(y.revenue)} میلیون تومان بود.</p><div class="row wrap">${btn('محصول تازه', 'go:products/new', { k: 'p', i: 'plus' })}${btn('سفارش تازه', 'neworder', { i: 'bag' })}</div></div>
        <div class="card flat pipe"><h2 class="sr">سفارش‌هایی که منتظر شما هستند</h2><ol>${pipe()}</ol></div>
      </section>
      <div class="bento">
        <section class="card b-trend"><div class="figs"><div class="main"><h2>فروش دی تا امروز</h2><p>${fa(m.revenue)}<small>تومان</small></p><span class="delta ${g >= 0 ? 'up' : 'dn'}">${ic(g >= 0 ? 'up' : 'fall', 14)}${B.pct(Math.abs(g))} ${g >= 0 ? 'بیشتر' : 'کمتر'} از شش روز اول آذر</span></div><dl><div><dt>سفارش</dt><dd>${fa(m.orders)}</dd></div><div><dt>مشتری</dt><dd>${fa(m.customers)}</dd></div><div><dt>میانگین هر سفارش</dt><dd>${fa(m.average)}<small>تومان</small></dd></div></dl></div>
          <div class="row sp wrap"><div id="tl"></div><div class="seg" role="group" aria-label="بازه‌ی نمودار">${[7, 30, 60].map((n) => `<button type="button" class="${n === span ? 'on' : ''}" aria-pressed="${n === span}" data-do="span:${n}">${fa(n)} روز</button>`).join('')}</div></div><div id="trend" class="plot"></div><p class="axis">میلیون تومان؛ زمان از راست به چپ می‌رود</p></section>
        <section class="card b-ring"><h2>سود دی تا امروز</h2>${chart.ring(m.margin, { size: 224, w: 19, name: `حاشیه سود ${B.pct(m.margin)}`, inner: `<b>${B.pct(m.margin)}</b><span>حاشیه سود</span>` })}<p class="net">${money(m.profit)}</p><div class="split"><span><i style="background:#c98412"></i>خرید کالا<b>${mil(m.cost)}</b></span><span><i style="background:#e0b25f"></i>هزینه‌ها<b>${mil(m.expense)}</b></span></div><small class="mu">میلیون تومان، کم‌شده از فروش</small></section>
        <section class="b-best"><div class="ct"><h2>پرفروش‌های دو ماه گذشته</h2><a class="link end" href="#reports">گزارش فروش</a></div><ol class="strip">${best.map((p) => `<li><button type="button" data-do="quick:${p.id}" aria-label="${p.name}، ${fa(p.sold)} فروش"><img src="${p.image}" alt=""><span class="cap glass"><b>${fa(p.sold)}</b> فروش${p.stock === 0 ? '<em class="bad">ناموجود</em>' : p.stock <= 8 ? `<em class="wait">${fa(p.stock)} مانده</em>` : ''}</span><span class="nm">${p.name}</span></button></li>`).join('')}</ol></section>
        <section class="card b-need"><div class="ct"><h2>کالاهایی که باید برسد</h2></div><div class="two"><button type="button" class="bad" data-do="stockout"><b>${fa(D.out.length)}</b>ناموجود</button><button type="button" class="wait" data-do="stocklow"><b>${fa(D.low.length)}</b>رو به اتمام</button></div><ul class="mini">${[...D.out, ...D.low].slice(0, 5).map((p) => `<li><button type="button" data-do="fix:${p.id}">${img(p, 38)}<span class="cut grow">${p.name}</span><b class="n ${p.stock ? 'c-wait' : 'c-bad'}">${p.stock ? fa(p.stock) : 'تمام'}</b></button></li>`).join('')}</ul></section>
        <section class="card b-money"><div class="ct"><h2>درآمد و هزینه، هفته به هفته</h2></div>${chart.legend([['#0a9a8c', 'درآمد'], ['#c98412', 'خرید کالا و هزینه']])}<div id="weeks" class="plot low"></div><p class="axis">میلیون تومان؛ زمان از راست به چپ می‌رود</p></section>
        <section class="card b-cat"><div class="ct"><h2>دسته‌ها در ۳۰ روز</h2></div>${chart.rank(D.byCategory.slice(0, 6).map((c) => ({ name: c.name, v: c.revenue, text: mil(c.revenue) })))}<small class="mu">میلیون تومان فروش کالا</small></section>
        <section class="b-alert"><h2>اعلان‌ها</h2><ul class="alerts">${B.alertList()}</ul></section>
        <section class="card flat b-last"><div class="ct pad"><h2>آخرین سفارش‌ها</h2><a class="link end" href="#orders">همه‌ی سفارش‌ها</a></div><table class="tb li"><thead><tr><th>سفارش</th><th>مشتری</th><th>کالا</th><th>زمان</th><th>مبلغ</th><th>وضعیت</th></tr></thead><tbody>${D.orders.slice(0, 6).map((o) => `<tr><td><button type="button" class="link n" data-do="peek:${o.no}">${dg(o.no)}</button></td><td class="f">${o.customer} <small class="mu">${o.city}</small></td><td class="hide"><span class="stack">${o.items.map((i) => img(i, 32)).join('')}</span></td><td class="mu n hide">${dg(o.time)}</td><td>${money(o.total)}</td><td class="end">${st(o.status)}</td></tr>`).join('')}</tbody></table></section>
      </div>`
    },
    mount: () => { trend(); chart.draw('#weeks', chart.pairs, { sets: weeks(), names: ['درآمد', 'خرید و هزینه'] }) },
  })
  act.span = (n) => { span = +n; B.$$('[data-do^="span:"]').forEach((b) => { const on = b.dataset.do === 'span:' + n; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on) }); trend() }
})()
