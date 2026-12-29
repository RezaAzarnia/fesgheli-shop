// Today in the shop: photos lead, the counter's queue stands next to them, figures and charts follow.
const fig = (label, value, sub, cls = '') => `<div class="fig ${cls}"><dt>${label}</dt><dd><b>${value}</b><small>${sub}</small></dd></div>`
const pics = (l) => { const u = l.flatMap((o) => o.items).slice(0, 4); return `<span class="pile">${u.map((i) => photo(i.image, 'xs')).join('')}</span>` }
const lane = (st, t, verb) => { const l = D.orders.filter((o) => o.status === st); return `<a class="lane" href="#orders" data-do="lane" data-v="${st}"><b class="big">${fa(l.length)}</b><span class="grow"><b>${t}</b><small>${verb}</small></span>${pics(l)}</a>` }
pages.dashboard = {
  html: () => {
    const t = D.range(0, 0), m = D.range(0, 5), az = D.range(6, 35), y = D.range(1, 1), thin = P.filter((p) => p.status === 'published' && (isLow(p) || isOut(p))).sort((a, b) => a.stock - b.stock || b.sold - a.sold)
    return `${head('داشبورد', `${D.today}؛ آمار امروز تا همین ساعت`, `<button class="btn" data-do="newOrder">${ic('counter', 's')}ثبت سفارش</button><a class="btn primary" href="#products/new">${ic('plus', 's')}ثبت محصول</a>`)}
    <dl class="figs">${fig('فروش امروز', money(t.revenue), `دیروز تا پایان روز ${fa(y.revenue)}`, 'lead')}${fig('سفارش امروز', fa(t.orders), `${fa(m.orders)} سفارش در دی`)}${fig('فروش دی', `${mil(m.revenue)} <small class="muted">میلیون</small>`, `همه‌ی آذر ${mil(az.revenue)} میلیون`)}${fig('سود دی', `${mil(m.profit)} <small class="muted">میلیون</small>`, `حاشیه‌ی سود ${pct(m.margin)}`)}${fig('میانگین سفارش', money(m.average), `در آذر ${fa(az.average)}`)}${fig('مشتری دی', fa(m.customers), `${fa(D.customers.length)} نفر در ۶۰ روز`)}</dl>
    <div class="shopf">
      <section class="hero"><div class="ph-h"><h2>پرفروش‌ها</h2><a class="link small" href="#products" data-do="best">همه‌ی محصولات به ترتیب فروش</a></div>${rail(D.best.slice(0, 5))}</section>
      <section class="desk" data-room="counter"><div class="ph-h"><h2>کارهای منتظر</h2><a class="link small" href="#orders">همه‌ی سفارش‌ها</a></div>${lane('new', 'در انتظار پردازش', 'بررسی و تأیید کنید')}${lane('packing', 'در حال بسته‌بندی', 'روی میز بسته‌بندی')}${lane('ready', 'آماده ارسال', 'تحویل پیک یا پست')}<div class="seam"></div>
        <a class="al1" href="#returns">${ic('back', 's')}<span>${D.alerts[2].text.replace(/ برای.*/, '')}</span><small class="muted">${D.alerts[2].at}</small></a><a class="al1" href="#excel">${ic('sheet', 's')}<span>${D.alerts[3].text.split('؛')[1].trim()} در ورود اکسل</span><small class="muted">${D.alerts[3].at}</small></a></section>
    </div>
    <section class="thin" data-room="store"><div class="ph-h"><h2>رو به اتمام و ناموجود</h2><span class="muted small">${fa(D.out.length)} ناموجود، ${fa(D.low.length)} رو به اتمام</span><a class="link small" href="#stock">رفتن به انبار</a></div><div class="thins">${thin.slice(0, 4).map((p) => `<article><a href="#products/${p.id}" class="tp" tabindex="-1" aria-label="${esc(p.name)}">${photo(p.image, 'sq' + (isOut(p) ? ' dim' : ''))}</a><div class="grow"><a href="#products/${p.id}" class="two nm">${p.name}</a><b class="${isOut(p) ? 'rose' : 'honey'}">${isOut(p) ? 'تمام شده' : `فقط ${fa(p.stock)} عدد`}</b><small class="muted">${fa(p.sold)} فروش در ۶۰ روز</small></div></article>`).join('')}</div></section>
    <div class="duo"><section><div class="ph-h"><h2>روند فروش</h2><div class="key"><span><i class="ln"></i>این دوره</span><span><i class="ln st"></i>دوره‌ی پیش</span></div><div class="seg" role="group" aria-label="بازه">${[[7, '۷ روز'], [30, '۳۰ روز']].map(([v, l]) => `<button data-do="span" data-v="${v}" data-k="sp${v}" aria-pressed="${(S.span || 30) === v}">${l}</button>`).join('')}</div></div><div class="ch" data-chart="trend"></div><p class="axis">میلیون تومان؛ زمان از راست به چپ جلو می‌رود</p></section>
    <section data-room="counter"><div class="ph-h"><h2>آخرین سفارش‌ها</h2><a class="link small" href="#orders">همه</a></div>${D.orders.slice(0, 5).map((o) => `<a class="li" href="#orders/${o.no}">${photo(o.items[0].image, 'xs')}<span class="grow"><b class="cut">${o.customer}</b><small class="muted cut">${fd(o.no)}، ساعت ${fd(o.time)}</small></span><span class="ends"><span class="num">${fa(o.total)}</span>${lbl(o.statusLabel, OST[o.status])}</span></a>`).join('')}</section></div>`
  },
}
act.span = (el, v) => { S.span = +v; render(true) }
act.lane = (el, v) => { S.oview = 'board'; S.lane = v; go('orders') }
act.best = () => { S.view = 'all'; S.sort = 'sold'; go('products') }
act.viewCat = (el, v) => { S.view = 'all'; S.f = { cat: [v] }; go('products') }
