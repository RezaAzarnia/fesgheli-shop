// Money: financial report, sales report, expenses (design level, later phase)
(() => {
  const { D, ic, btn, fa, dg, num, mil, money, act, e, $, chart, img } = B
  const R = { month: ['دی تا امروز', 0, 5], azar: ['آذر', 6, 35], d30: ['۳۰ روز گذشته', 0, 29], d60: ['۶۰ روز گذشته', 0, 59] }
  let r = 'd30'
  const bar = () => `<div class="seg" role="group" aria-label="بازه">${Object.entries(R).map(([k, [t]]) => `<button type="button" class="${k === r ? 'on' : ''}" aria-pressed="${k === r}" data-do="range:${k}">${t}</button>`).join('')}</div>`
  act.range = (k) => { r = k; B.redraw(); $(`[data-do="range:${k}"]`)?.focus({ preventScroll: true }) }
  const now = () => D.range(R[r][1], R[r][2])
  const daysOf = () => D.daily.filter((d) => d.back >= R[r][1] && d.back <= R[r][2])
  B.page('finance', {
    title: 'گزارش مالی', icon: 'coins', group: 'money', words: 'سود زیان هزینه',
    html: () => {
      const m = now(), w = (v) => v / m.revenue * 100, gross = m.revenue - m.cost
      return `${B.head('گزارش مالی', bar())}<div class="fin"><section class="card fall"><h2>از فروش تا سود، ${R[r][0]}</h2><ol>${[['فروش', m.revenue, 0, 'a'], ['خرید کالا', m.cost, 0, 'b', 1], ['سود ناخالص', gross, w(m.cost), 'a'], ['هزینه‌ها', m.expense, w(m.cost), 'c', 1], ['سود خالص', m.profit, w(m.cost) + w(m.expense), 'd']].map(([t, v, from, c, minus]) => `<li><span>${t}</span><div><i class="${c}" style="margin-inline-start:${from}%;width:${Math.max(.6, w(v))}%"></i></div><b class="${minus ? 'mu' : ''}">${minus ? '− ' : ''}${fa(v)}</b></li>`).join('')}</ol><p class="axis">تومان، پیش از مالیات</p></section>
      <section class="card b-ring" style="grid-column:auto"><h2>حاشیه سود</h2>${chart.ring(m.margin, { size: 186, w: 16, inner: `<b>${B.pct(m.margin)}</b><span>از هر فروش</span>`, name: `حاشیه سود ${B.pct(m.margin)}` })}<p class="net">${money(m.profit)}</p><small class="mu">آذر: ${B.pct(D.range(6, 35).margin)}</small></section></div>
      <section class="card" style="margin-top:16px"><div class="ct"><h2 class="grow">درآمد، خرید و هزینه‌ی هر هفته</h2>${chart.legend([['#0a9a8c', 'درآمد'], ['#c98412', 'خرید کالا و هزینه']])}</div><div id="fw" class="plot"></div><p class="axis">میلیون تومان، هشت هفته‌ی گذشته؛ زمان از راست به چپ می‌رود</p></section>`
    },
    mount: () => chart.draw('#fw', chart.pairs, { names: ['درآمد', 'خرید و هزینه'], sets: Array.from({ length: 8 }, (_, i) => { const f = (7 - i) * 7, x = D.range(f, f + 6), a = D.daily[59 - f - 6], b = D.daily[59 - f]; return { label: b.back ? dg(b.label) : 'امروز', title: dg(`${a.label} تا ${b.label}`), a: x.revenue, b: x.cost + x.expense } }) }),
  })
  const orders = () => D.orders.filter((o) => o.back >= R[r][1] && o.back <= R[r][2] && o.status !== 'cancelled')
  const group = (key, val) => { const m = {}; orders().forEach((o) => o.items.forEach((i) => { const k = key(o, i); m[k] = (m[k] ?? 0) + val(o, i) })); return Object.entries(m).sort((a, b) => b[1] - a[1]) }
  B.page('reports', {
    title: 'گزارش فروش', icon: 'chart', group: 'reports', words: 'پرفروش شهر دسته',
    html: () => {
      const m = now(), top = group((o, i) => i.id, (o, i) => i.qty).slice(0, 8), rev = Object.fromEntries(group((o, i) => i.id, (o, i) => i.price * i.qty)), sz = group((o, i) => i.size, (o, i) => i.qty).slice(0, 6), city = group((o) => o.city, (o, i) => i.price * i.qty).slice(0, 6), cat = group((o, i) => B.prod(i.id).category, (o, i) => i.price * i.qty)
      return `${B.head('گزارش فروش', bar())}<section class="card b-trend" style="margin-bottom:16px"><div class="figs"><div class="main"><h2>فروش، ${R[r][0]}</h2><p>${fa(m.revenue)}<small>تومان</small></p></div><dl><div><dt>سفارش</dt><dd>${fa(m.orders)}</dd></div><div><dt>مشتری</dt><dd>${fa(m.customers)}</dd></div><div><dt>میانگین</dt><dd>${fa(m.average)}</dd></div></dl></div><div id="rt" class="plot"></div><p class="axis">میلیون تومان؛ زمان از راست به چپ می‌رود</p></section>
      <div class="rep"><section class="card flat tall"><div class="ct pad"><h2>محصول‌های پرفروش</h2></div><table class="tb li"><thead><tr><th>محصول</th><th>تعداد</th><th>فروش</th></tr></thead><tbody>${top.map(([id, n]) => { const p = B.prod(id); return `<tr><td class="f w"><button type="button" class="row" data-do="quick:${id}">${img(p, 40)}<span class="cut">${e(p.name)}</span></button></td><td data-l="تعداد"><b>${fa(n)}</b></td><td>${money(rev[id])}</td></tr>` }).join('')}</tbody></table></section>
      <section class="card"><h2 style="margin-bottom:10px">دسته‌ها</h2>${chart.rank(cat.map(([name, v]) => ({ name, v, text: mil(v) })))}<small class="mu">میلیون تومان</small></section><section class="card"><h2 style="margin-bottom:10px">سایزهای پرفروش</h2>${chart.rank(sz.map(([name, v]) => ({ name, v, text: fa(v) })), { color: '#c98412' })}<small class="mu">تعداد فروخته‌شده</small></section><section class="card"><h2 style="margin-bottom:10px">شهرها</h2>${chart.rank(city.map(([name, v]) => ({ name, v, text: mil(v) })), { color: '#0a9a8c' })}<small class="mu">میلیون تومان</small></section></div>`
    },
    mount: () => chart.draw('#rt', chart.area, { rows: daysOf() }),
  })
  const added = []
  B.page('expenses', {
    title: 'هزینه‌ها', icon: 'receipt', group: 'money', words: 'خرج پرداخت',
    html: () => {
      const d = D.daily.slice(-30), sum = d.reduce((a, x) => a + x.expense, 0) + added.reduce((a, x) => a + x.v, 0)
      return `${B.head('هزینه‌ها', btn('هزینه‌ی تازه', 'enew', { k: 'p', i: 'plus' }))}<div class="duo"><div class="col" style="gap:16px"><section class="card"><div class="ct"><h2 class="grow">هزینه‌ی هر روز</h2><span class="mu">۳۰ روز گذشته</span></div><div id="ex" class="plot low"></div><p class="axis">میلیون تومان؛ زمان از راست به چپ می‌رود</p></section><section class="card flat"><table class="tb"><thead><tr><th>روز</th><th>شرح</th><th>مبلغ</th></tr></thead><tbody>${added.map((x) => `<tr><td>امروز</td><td>${x.t}</td><td>${money(x.v)}</td></tr>`).join('')}${[...d].reverse().slice(0, 12).map((x) => `<tr><td>${x.back ? dg(x.label) : 'امروز'}</td><td class="mu">هزینه‌های روز</td><td>${money(x.expense)}</td></tr>`).join('')}</tbody></table></section></div><aside class="card stick"><h2>۳۰ روز گذشته</h2><p class="net" style="margin:6px 0">${money(sum)}</p><p class="mu">${B.pct(sum / D.range(0, 29).revenue)} فروش همین مدت. خرید کالا در این عدد نیست.</p></aside></div>`
    },
    mount: () => chart.draw('#ex', chart.pairs, { single: true, names: ['هزینه'], colors: ['#c98412'], sets: D.daily.slice(-30).map((x) => ({ label: x.back ? dg(x.label) : 'امروز', a: x.expense })) }),
  })
  act.enew = () => B.form('هزینه‌ی تازه', `<label class="fld"><span>بابت</span><select class="inp" id="x1"><option>بسته‌بندی</option><option>ارسال</option><option>تبلیغ</option><option>اجاره</option><option>متفرقه</option></select></label>${B.inp('مبلغ (تومان)', 'x2', '', 'inputmode="numeric"')}`, 'esave')
  act.esave = () => { const v = num($('#x2').value); if (!v || v < 1) return B.bad('مبلغ را به تومان بنویسید.', '#x2'); added.unshift({ t: $('#x1').value, v }); B.close(); B.redraw(); B.toast('هزینه ثبت شد') }
})()
