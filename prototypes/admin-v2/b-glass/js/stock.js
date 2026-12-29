// Stock: colour by size matrices; every correction is an amount with a reason and leaves a movement that nobody can delete
(() => {
  const { D, ic, btn, fa, dg, num, img, sw, act, e, $, $$, has } = B
  const mine = [] // corrections made in this session
  const s = { view: 'all', q: '', kind: 'all', mq: '', shown: 40 }
  const cls = (v) => v.stock === 0 ? 'z' : v.stock <= 2 ? 'l' : ''
  B.matrix = (p) => `<div class="mxw"><table class="mx"><thead><tr><th>رنگ</th>${p.sizeOptions.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${p.colors.map((c) => `<tr><th scope="row">${sw(c.swatch, '', 16)} ${c.name.replace(/ \(.*\)/, '')}</th>${p.sizeOptions.map((x) => { const v = p.variants.find((y) => y.color === c.name && y.size === x); return `<td>${v ? `<button type="button" class="${cls(v)}" data-do="adjust:${v.sku}" aria-label="${c.name}، ${x}: ${fa(v.stock)} عدد. اصلاح موجودی"><em>${x}</em><b>${fa(v.stock)}</b></button>` : '<span class="mu">ندارد</span>'}</td>` }).join('')}</tr>`).join('')}</tbody></table></div>`
  // Sales become movements; the balance is counted back from the stock of today
  const moves = () => {
    const left = {}; D.products.forEach((p) => p.variants.forEach((v) => { left[v.sku] = v.stock }))
    const l = [...mine]; mine.forEach((m) => { left[m.sku] -= m.n })
    for (const o of D.orders) if (o.status !== 'cancelled') for (const i of o.items) { const p = B.prod(i.id); if (!(i.sku in left)) continue; l.push({ kind: 'sale', id: i.id, name: p.name, image: p.image, sku: i.sku, vr: `${i.color}، ${i.size}`, n: -i.qty, after: left[i.sku], why: `فروش، سفارش ${dg(o.no)}`, no: o.no, at: `${dg(o.label)}، ${dg(o.time)}`, who: 'خودکار' }); left[i.sku] += i.qty }
    return l
  }
  const list = () => D.products.filter((p) => p.status !== 'archived' && (s.view === 'all' || (p.status === 'published' && (s.view === 'out' ? p.stock === 0 : p.stock > 0 && p.stock <= 8))) && (!s.q || has(p.name + ' ' + p.id + ' ' + p.variants.map((v) => v.sku).join(' '), s.q)))
  const n = (k) => D.products.filter((p) => p.status !== 'archived' && (k === 'all' || (p.status === 'published' && (k === 'out' ? p.stock === 0 : p.stock > 0 && p.stock <= 8)))).length
  const cards = () => { const l = list(); return l.length ? `<div class="sgrid">${l.map((p) => `<article class="card sc"><header class="row">${img(p, 46)}<div class="grow cut"><button type="button" class="nm cut" data-do="quick:${p.id}">${e(p.name)}</button><small class="mu">فروش دو ماه: ${fa(p.sold)}</small></div><div class="tot ${p.stock === 0 ? 'c-bad' : p.stock <= 8 ? 'c-wait' : ''}"><b>${fa(p.stock)}</b><small>عدد</small></div></header>${B.matrix(p)}</article>`).join('')}</div>` : `<div class="card empty">${ic('box', 28)}<b>کالایی در این نما نیست</b><span>نمای دیگری را انتخاب کنید یا جست‌وجو را پاک کنید.</span></div>` }
  const live = () => D.products.filter((p) => p.status !== 'archived')
  B.page('stock', {
    title: 'موجودی', icon: 'box', group: 'stock', words: 'انبار کالا تعداد',
    html: () => { const l = live(), sum = l.reduce((a, p) => a + p.stock, 0), val = l.reduce((a, p) => a + p.variants.reduce((x, v) => x + v.stock * v.cost, 0), 0); return `${B.head('موجودی', `${btn('گردش کالا', 'go:stock/moves', { i: 'swap' })}${btn('شروع انبارگردانی', 'go:stock/count', { k: 'p', i: 'count' })}`)}
      <div class="sumline"><span><b>${fa(sum)}</b> عدد کالا در انبار</span><span><b>${B.mil(val)}</b> میلیون تومان به قیمت خرید</span><span class="key"><i class="z"></i>تمام شده</span><span class="key"><i class="l"></i>یک یا دو عدد</span></div>
      <div class="tool glass"><div class="tabs flat" role="group" aria-label="نمای موجودی">${[['all', 'همه'], ['low', 'رو به اتمام'], ['out', 'تمام‌شده']].map(([k, t]) => `<button type="button" class="${s.view === k ? 'on' : ''}" aria-pressed="${s.view === k}" data-do="sview:${k}">${t} <small>${fa(n(k))}</small></button>`).join('')}</div><label class="sbox">${ic('search')}<input class="inp" type="search" data-in="sq" value="${e(s.q)}" placeholder="نام محصول یا SKU" aria-label="جست‌وجو در موجودی"></label></div><div id="slist">${cards()}</div>` },
  })
  act.sview = (k) => { s.view = k; B.redraw() }
  act.sq = (v) => { s.q = v; $('#slist').innerHTML = cards() }
  act.stockout = () => { s.view = 'out'; s.q = ''; B.close(true); location.hash === '#stock' ? B.redraw() : B.go('stock') }
  act.stocklow = () => { s.view = 'low'; s.q = ''; B.close(true); location.hash === '#stock' ? B.redraw() : B.go('stock') }
  // One product with one variant goes straight to the correction
  act.fix = (id) => { const p = B.prod(id); if (p.variants.length === 1) return act.adjust(p.variants[0].sku); B.drawer(e(p.name), `<section class="card">${B.matrix(p)}</section><p class="note">${ic('swap')}<span>خانه‌ای را که می‌خواهید اصلاح کنید انتخاب کنید.</span></p>`, btn('بستن', 'close'), { sub: `${fa(p.stock)} عدد در انبار` }) }
  act.pickstock = () => { B.drawer('کدام کالا؟', `<label class="sbox" style="max-width:none">${ic('search')}<input class="inp" type="search" data-in="pickq" placeholder="نام یا SKU" aria-label="جست‌وجوی کالا"></label><ul class="card mini" id="pickl"></ul>`); act.pickq('') }
  act.pickq = (v) => { $('#pickl').innerHTML = D.products.filter((p) => p.status !== 'archived' && has(p.name + ' ' + p.variants.map((x) => x.sku).join(' '), v)).slice(0, 12).map((p) => `<li><button type="button" data-do="pickfix:${p.id}">${img(p, 40)}<span class="cut grow">${e(p.name)}</span><b>${fa(p.stock)}</b></button></li>`).join('') || '<li class="empty">کالایی پیدا نشد.</li>' }
  act.pickfix = (id) => { B.close(); act.fix(id) }
  const WHY = { in: ['رسیدن کالا', 'برگشت از مشتری', 'پیدا شدن در انبار'], out: ['آسیب‌دیده', 'گم شده', 'مصرف برای عکاسی'] }
  let a
  const find = (sku) => { for (const p of D.products) { const v = p.variants.find((x) => x.sku === sku); if (v) return [p, v] } }
  const calc = () => { const [, v] = find(a.sku), n = a.n * (a.dir === 'in' ? 1 : -1); return [v.stock, n, v.stock + n] }
  const flow = () => { const [x, d, y] = calc(); return `<div><small>حالا</small><b>${fa(x)}</b></div><span class="${d < 0 ? 'dn' : 'up'}">${d ? (d > 0 ? '+' : '−') + fa(Math.abs(d)) : '۰'}</span><div><small>بعد از ثبت</small><b class="${y < 0 ? 'c-bad' : ''}">${y < 0 ? '−' + fa(-y) : fa(y)}</b></div>` }
  const reasons = () => WHY[a.dir].map((w) => `<button type="button" class="chip" aria-pressed="${a.why === w}" data-do="awhy:${w}">${w}</button>`).join('')
  act.adjust = (sku) => {
    const [p, v] = find(sku); a = { sku, dir: v.stock ? 'out' : 'in', n: 1, why: '' }
    B.drawer('اصلاح موجودی', `<section class="card row">${img(p, 60)}<div class="grow"><b>${e(p.name)}</b><div class="mu row sm">${sw(v.swatch, '', 14)}${v.color}، ${v.size}<span class="ltr">${v.sku}</span></div></div></section>
      <section class="card col"><div class="seg big" role="group" aria-label="نوع اصلاح"><button type="button" class="${a.dir === 'in' ? 'on' : ''}" aria-pressed="${a.dir === 'in'}" data-do="adir:in">${ic('plus', 16)}اضافه شد</button><button type="button" class="${a.dir === 'out' ? 'on' : ''}" aria-pressed="${a.dir === 'out'}" data-do="adir:out">${ic('minus', 16)}کم شد</button></div>
      <div class="step"><button type="button" aria-label="یکی کمتر" data-do="astep:-1">${ic('minus', 22)}</button><input id="an" inputmode="numeric" value="${fa(1)}" data-in="anum" aria-label="تعداد"><button type="button" aria-label="یکی بیشتر" data-do="astep:1">${ic('plus', 22)}</button></div><div class="flow" id="aflow" aria-live="polite">${flow()}</div></section>
      <section class="card col"><h3>دلیل</h3><div class="chips" id="awhy">${reasons()}</div><label class="fld"><span>یادداشت (اختیاری)</span><input class="inp" id="anote" placeholder="مثلاً شماره‌ی رسید یا جای کالا"></label><p class="err" id="aerr" role="alert"></p></section>
      <p class="note">${ic('lock')}<span>این اصلاح در گردش کالا می‌ماند و پاک نمی‌شود. اگر اشتباه بود، اصلاح دیگری ثبت کنید.</span></p>`, `${btn('ثبت اصلاح', 'asave', { k: 'p' })}${btn('انصراف', 'close', { k: 't' })}`)
  }
  act.adir = (d) => { a.dir = d; a.why = ''; $$('[data-do^="adir:"]').forEach((b) => { const on = b.dataset.do === 'adir:' + d; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on) }); $('#awhy').innerHTML = reasons(); $('#aflow').innerHTML = flow() }
  act.astep = (d) => { a.n = Math.max(1, a.n + +d); $('#an').value = fa(a.n); $('#aflow').innerHTML = flow() }
  act.anum = (v) => { a.n = Math.max(0, Math.floor(num(v) ?? 0)); $('#aflow').innerHTML = flow() }
  act.awhy = (w) => { a.why = w; $('#awhy').innerHTML = reasons(); $('#aerr').textContent = ''; $(`[data-do="awhy:${w}"]`).focus() }
  B.move = (sku, d, why, note, who = 'شما') => { const [p, v] = find(sku); v.stock += d; p.stock += d; mine.unshift({ kind: 'fix', id: p.id, name: p.name, image: p.image, sku, vr: `${v.color}، ${v.size}`, n: d, after: v.stock, why: why + (note ? `، ${note}` : ''), at: 'همین حالا', who }); ['low', 'out'].forEach((k) => { D[k] = D.products.filter((x) => x.status === 'published' && (k === 'out' ? x.stock === 0 : x.stock > 0 && x.stock <= 8)) }) }
  act.asave = () => {
    const [, d, y] = calc(), er = $('#aerr')
    if (!a.n) return er.textContent = 'تعداد را بنویسید.', $('#an').focus()
    if (!a.why) return er.textContent = 'دلیل را انتخاب کنید؛ بدون دلیل موجودی عوض نمی‌شود.', $('#awhy button').focus()
    if (y < 0) return er.textContent = 'موجودی نمی‌تواند کمتر از صفر شود.', $('#an').focus()
    B.move(a.sku, d, a.why, e($('#anote').value.trim())); B.close(true); B.redraw(); B.toast(`موجودی اصلاح شد: ${fa(y)} عدد`)
  }
  const KIND = { all: 'همه', sale: 'فروش', fix: 'اصلاح و شمارش' }
  const mrows = () => { const l = moves().filter((m) => (s.kind === 'all' || m.kind === s.kind) && (!s.mq || has(`${m.name} ${m.sku} ${m.why}`, s.mq))); return l.length ? `<div class="card flat"><table class="tb li mv"><thead><tr><th>تغییر</th><th>کالا</th><th>دلیل</th><th>مانده</th><th>ثبت‌کننده</th><th>زمان</th></tr></thead><tbody>${l.slice(0, s.shown).map((m) => `<tr><td><span class="df ${m.n < 0 ? 'm' : 'a'}">${m.n < 0 ? '−' : '+'}${fa(Math.abs(m.n))}</span></td><td class="f"><span class="row">${img(m, 38)}<span class="cut"><b class="cut" style="display:block">${e(m.name)}</b><small class="mu">${m.vr}</small></span></span></td><td class="w">${m.no ? `<button type="button" class="link" data-do="peek:${m.no}">${m.why}</button>` : m.why}</td><td data-l="مانده">${fa(m.after)}</td><td class="mu hide">${m.who}</td><td class="mu nw">${m.at}</td></tr>`).join('')}</tbody></table></div><div class="row foot"><span class="mu sm">${fa(Math.min(s.shown, l.length))} از ${fa(l.length)} حرکت</span>${l.length > s.shown ? btn('حرکت‌های قدیمی‌تر', 'mmore', { k: 's' }) : ''}</div>` : `<div class="card empty">${ic('swap', 28)}<b>حرکتی پیدا نشد</b><span>${s.kind === 'fix' ? 'هنوز اصلاحی ثبت نشده است. اصلاح را از صفحه‌ی موجودی شروع کنید.' : 'عبارت دیگری را جست‌وجو کنید.'}</span></div>` }
  B.page('stock/moves', { title: 'گردش کالا', icon: 'swap', group: 'stock', words: 'حرکت سابقه انبار', html: () => `${B.head('گردش کالا', btn('اصلاح موجودی', 'pickstock', { k: 'p', i: 'plus' }), { text: 'هر کم و زیاد شدن کالا، با دلیل و مانده. هیچ سطری پاک یا ویرایش نمی‌شود.' })}<div class="tool glass"><div class="tabs flat" role="group" aria-label="نوع حرکت">${Object.entries(KIND).map(([k, t]) => `<button type="button" class="${s.kind === k ? 'on' : ''}" aria-pressed="${s.kind === k}" data-do="mkind:${k}">${t}</button>`).join('')}</div><label class="sbox">${ic('search')}<input class="inp" type="search" data-in="mq" value="${e(s.mq)}" placeholder="کالا، SKU یا شماره‌ی سفارش" aria-label="جست‌وجو در گردش کالا"></label></div><div id="mlist">${mrows()}</div>` })
  act.mkind = (k) => { s.kind = k; s.shown = 40; B.redraw() }
  act.mq = (v) => { s.mq = v; $('#mlist').innerHTML = mrows() }
  act.mmore = () => { s.shown += 40; B.redraw() }
})()
