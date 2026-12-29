// "Today": one sentence, the work that waits, one chart whose switch is the month's figures, then quiet tables.
{
  const { D, S, $, fa, fd, pct, toman, icon, btn, img, on, go, render, toast, page, ostate, seg, cname, live } = A
  S.dm ??= 'revenue'; S.dr ??= 30
  const M = { revenue: ['فروش', (d) => d.revenue, (v) => `${fa(v)} تومان`], profit: ['سود', (d) => d.revenue - d.cost - d.expense, (v) => `${fa(v)} تومان`], orders: ['سفارش', (d) => d.orders, (v) => `${fa(v)} سفارش`], average: ['میانگین سفارش', (d) => d.orders ? Math.round(d.revenue / d.orders) : 0, (v) => `${fa(v)} تومان`] }
  const work = () => { const n = live.by('new'), r = live.by('ready'), out = live.out(), low = live.low(), dr = live.drafts(); return [
    { id: 'new', n: n.length, t: 'سفارش در انتظار پردازش', s: n.length ? 'قدیمی‌ترین بیش از ۳ ساعت مانده است' : '', hot: 1, rows: n.map((o) => ord(o, 'شروع بسته‌بندی')) },
    { id: 'ready', n: r.length, t: 'بسته‌ی آماده‌ی ارسال', s: `${fa(new Set(r.map((o) => o.city)).size)} شهر`, rows: r.map((o) => ord(o, 'تحویل به پست')) },
    { id: 'out', n: out.length, t: 'کالای ناموجود در فروشگاه', s: 'خریدار آن را می‌بیند ولی نمی‌تواند بخرد', rows: out.map(pr) },
    { id: 'low', n: low.length, t: 'کالای رو به اتمام', s: '۸ عدد یا کمتر مانده است', rows: low.map(pr) },
    { id: 'ret', n: S.retDone ? 0 : 1, t: 'درخواست مرجوعی', s: 'سفارش ۱۰۶۰۲', to: 'returns' },
    { id: 'imp', n: S.xlDone ? 0 : 3, t: 'سطر خطادار در ورود اکسل', s: 'دیروز', to: 'excel' },
    { id: 'draft', n: dr.length, t: 'پیش‌نویس محصول', s: 'هنوز منتشر نشده است', rows: dr.map(pr) },
  ].filter((w) => w.n) }
  const ord = (o, a) => `<li><a class="gr" href="#orders/${o.no}"><b>${fd(o.no)}</b> ${o.customer}<small>${o.city}، ${fa(o.items.length)} قلم، ${fa(o.total)} تومان</small></a><button type="button" class="btn sm" data-do="d-adv" data-v="${o.no}">${a}</button></li>`
  const pr = (p) => `<li>${img(p, 32)}<a class="gr" href="#products/${p.id}">${p.name}<small>${p.stock ? `${fa(p.stock)} عدد مانده` : 'موجودی ندارد'}، ${fa(p.sold)} فروش در ۶۰ روز</small></a><a class="btn sm" href="#${p.status === 'draft' ? `products/${p.id}/edit` : `stock/${p.id}`}">${p.status === 'draft' ? 'تکمیل' : 'اصلاح موجودی'}</a></li>`
  const drawWork = () => { const w = work(); return `<ul class="work">${w.map((x) => `<li class="${x.hot ? 'hot' : ''}">${x.to ? `<a class="w" href="#${x.to}">` : `<button type="button" class="w" id="w-${x.id}" data-do="d-open" data-v="${x.id}" aria-expanded="${S.dw === x.id}">`}<b>${fa(x.n)}</b><span>${x.t}<small>${x.s}</small></span>${icon(x.to ? 'fwd' : 'down', 15)}${x.to ? '</a>' : '</button>'}${S.dw === x.id && x.rows ? `<ul class="in">${x.rows.slice(0, 5).join('')}${x.rows.length > 5 ? `<li><button type="button" class="lk" data-do="d-all" data-v="${x.id}">دیدن هر ${fa(x.n)} مورد</button></li>` : ''}</ul>` : ''}</li>`).join('')}</ul>` }
  const chart = () => { const el = $('#dchart'); if (!el) return; const d = D.daily.slice(-S.dr), m = M[S.dm]; A.line(el, { labels: d.map((x) => x.label), series: [{ name: m[0], values: d.map(m[1]), from: d.findIndex((x) => x.back === 5) }], fmt: m[2], label: `نمودار ${m[0]} در ${fa(S.dr)} روز`, h: innerWidth < 700 ? 210 : 264, extra: (i) => S.dm === 'orders' ? '' : `${fa(d[i].orders)} سفارش` }) }
  page('dashboard', { title: 'داشبورد', mount: chart, render: () => {
    const t = D.range(0, 0), y = D.range(1, 1), m = D.range(0, 5), pv = D.range(6, 11), n = live.by('new').length, r = live.by('ready').length, best = D.best[0], diff = (a, b) => { const x = (a - b) / b; return Math.abs(x) < .01 ? 'برابر با ۶ روز پیش از آن' : `<span class="${x >= 0 ? 'pos' : 'neg'}">${pct(Math.abs(x))} ${x >= 0 ? 'بیشتر' : 'کمتر'}</span>` }
    const fig = [['revenue', 'فروش دی', toman(m.revenue), diff(m.revenue, pv.revenue)], ['profit', 'سود دی', toman(m.profit), `حاشیه‌ی سود ${pct(m.margin)}`], ['orders', 'سفارش', fa(m.orders), `از ${fa(m.customers)} مشتری`], ['average', 'میانگین سفارش', toman(m.average), diff(m.average, pv.average)]]
    return `<div class="day">
      <section class="lead"><p class="date">یکشنبه ${D.today}</p><h1>امروز <a href="#orders">${fa(t.orders)} سفارش</a> رسیده و <a href="#sales">${fa(t.revenue)} تومان</a> فروخته‌اید. ${n ? `<a href="#orders" data-do="d-new">${fa(n)} سفارش</a> هنوز شروع نشده` : 'همه‌ی سفارش‌ها شروع شده'} و <a href="#shipping">${fa(r)} بسته</a> آماده‌ی ارسال است.${best.stock <= 8 ? ` از پرفروش‌ترین کالا <a href="#products/${best.id}">${best.stock ? `فقط ${fa(best.stock)} عدد` : 'هیچ'}</a> مانده.` : ''}</h1>
      <p class="acts2">${btn('محصول تازه', 'd-prod', { cls: 'pri', icon: 'plus', key: '' })}${btn('سفارش تلفنی', 'd-ord', { icon: 'phone' })}<span class="dim">سود امروز ${fa(t.profit)} تومان، حاشیه ${pct(t.margin)}. دیروز کامل ${fa(y.revenue)} تومان فروش داشت.</span></p></section>
      <div class="two"><section class="wait"><h2>منتظر شما</h2>${drawWork()}</section>
      <section class="how"><div class="figs" role="group" aria-label="شاخصی که نمودار نشان می‌دهد">${fig.map(([k, l, v, s]) => `<button type="button" data-do="d-m" data-v="${k}" aria-pressed="${S.dm === k}"><span>${l}</span><strong>${v}</strong><em>${s}</em></button>`).join('')}</div>
        <div id="dchart" class="chart"></div><div class="cf"><p class="dim"><i class="ln"></i>این ماه <i class="ln g"></i>پیش از آن. زمان از راست به چپ می‌گذرد. درصدها نسبت به ۶ روز پیش از این ماه است.</p>${seg('بازه', [[14, '۱۴ روز'], [30, '۳۰ روز'], [60, '۶۰ روز']], S.dr, 'd-r')}</div></section></div>
      <div class="two b"><section><div class="sech"><h2>پرفروش‌ها</h2><a class="lk" href="#sales/products">گزارش محصولات</a></div><ol class="best">${D.best.slice(0, 5).map((p) => `<li>${img(p, 44)}<a href="#products/${p.id}">${p.name}</a><span class="num"><b>${fa(p.sold)}</b> فروش<small class="${p.stock === 0 ? 'zero' : p.stock <= 8 ? 'few' : ''}">${p.stock ? `${fa(p.stock)} مانده` : 'ناموجود'}</small></span></li>`).join('')}</ol></section>
      <section><div class="sech"><h2>آخرین سفارش‌ها</h2><a class="lk" href="#orders">همه‌ی سفارش‌ها</a></div><table class="tb lo"><thead><tr><th>شماره</th><th>مشتری</th><th class="hs">شهر</th><th>وضعیت</th><th class="num">مبلغ (تومان)</th></tr></thead><tbody>${D.orders.slice(0, 5).map((o) => `<tr><td><a class="lk" href="#orders/${o.no}">${fd(o.no)}</a></td><td>${o.customer}</td><td class="hs dim">${o.city}</td><td>${ostate(o)}</td><td class="num">${fa(o.total)}</td></tr>`).join('')}</tbody></table></section></div></div>` } })
  on('d-m', (el) => { S.dm = el.dataset.v; render() }); on('d-r', (el) => { S.dr = +el.dataset.v; render() })
  on('d-open', (el) => { S.dw = S.dw === el.dataset.v ? null : el.dataset.v; render() })
  on('d-new', () => { S.ov = 'new' }); on('d-prod', () => go('products/new')); on('d-ord', () => A.newOrder())
  on('d-all', (el) => { const v = el.dataset.v; if (v === 'new' || v === 'ready') { S.ov = v; go('orders') } else { S.pv = v; go('products') } })
  on('d-adv', (el) => A.advance(+el.dataset.v))
}
