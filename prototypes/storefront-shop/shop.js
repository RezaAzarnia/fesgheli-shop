/* Fesgheli shopping-path prototype: list, product, cart, one-page checkout, account. Demo data, no network, no payment. */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)]
const fa = (v) => String(v).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]), en = (v) => String(v).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
const money = (n) => fa(Math.round(n).toLocaleString('en-US'))
const IMG = '../../front/public', P = window.PRODUCTS, by = (s) => P.find((p) => p.slug === s)
const svg = (d, s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`
const I = { heart: 'M12 20S4 15 4 9a4 4 0 0 1 8-1.500A4 4 0 0 1 20 9c0 6-8 11-8 11Z', bag: 'M6 8h12l1 12H5zM9 8a3 3 0 0 1 6 0', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 20c0-4 4-6 8-6s8 2 8 6', menu: 'M4 7h16M4 12h16M4 17h16', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM20 20l-4-4', face: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM9 11h.01M15 11h.01M9 14.500c1.500 1.800 4.500 1.800 6 0', x: 'M6 6l12 12M18 6 6 18' }
$('.logo i').innerHTML = svg(I.face); $('#menu').innerHTML = svg(I.menu); $('.i-search').innerHTML = svg(I.search, 18); $('#iu').innerHTML = svg(I.user); $('#iw').insertAdjacentHTML('afterbegin', svg(I.heart)); $('#ib').insertAdjacentHTML('afterbegin', svg(I.bag))
const name = (c) => c.name.replace(/\s*\(.*\)/, ''), off = (p) => (p.compareAt ? Math.round((1 - p.price / p.compareAt) * 100) : 0)
const stock = (p, s) => { const i = p.sizeOptions.indexOf(s); return [6, 2, 9, 0, 4, 1][(P.indexOf(p) + i * 2) % 6] }
const cats = [['سرهمی و رامپر', /^(سرهمی|رامپر|بیلر)/], ['بادی', /^بادی/], ['پیراهن و سارافون', /^(پیراهن|سارافون)/], ['بافت و ژاکت', /^ژاکت/], ['ست', /^ست/], ['پتو و قنداق', /^(قنداق|پتو)/]], catOf = (p) => cats.find((c) => c[1].test(p.name))?.[0]
const AGES = [['0-3', '۰ تا ۳ ماه'], ['3-6', '۳ تا ۶ ماه'], ['6-12', '۶ تا ۱۲ ماه'], ['12-18', '۱۲ تا ۱۸ ماه'], ['18-24', '۱۸ تا ۲۴ ماه'], ['2-3y', '۲ تا ۳ سال']]
const wish = new Set(), cart = [{ p: by('wooden-button-waffle-romper'), s: '۳ تا ۶ ماه', q: 1 }, { p: by('brick-cotton-bodysuit'), s: '۰ تا ۳ ماه', q: 2 }]
cart.forEach((l) => { if (!stock(l.p, l.s)) l.s = l.p.sizeOptions.find((s) => stock(l.p, s)) })
const toast = (t) => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600) }
const badge = () => { const n = cart.reduce((t, l) => t + l.q, 0); $('#cc').hidden = !n; $('#cc').textContent = fa(n); $('#wc').hidden = !wish.size; $('#wc').textContent = fa(wish.size) }
const add = (p, s) => { const l = cart.find((x) => x.p === p && x.s === s), left = stock(p, s) - (l?.q || 0); if (left < 1) return toast('همه‌ی موجودی این سایز در سبد شماست.'); l ? l.q++ : cart.push({ p, s, q: 1 }); badge(); toast(`${p.name}، ${s} به سبد اضافه شد.`) }
const priceOf = (p) => `<b>${money(p.price)}</b><small>تومان</small>${p.compareAt ? `<s>${money(p.compareAt)}</s>` : ''}`
const cardOf = (p) => `<article class="pc" data-p="${p.slug}"><div class="im"><a href="#product/${p.slug}" tabindex="-1" aria-hidden="true"><img src="${IMG + p.image}" alt="" loading="lazy"></a>${off(p) ? `<span class="off">${fa(off(p))}٪</span>` : p.isNew ? '<span class="off nw">جدید</span>' : ''}<button class="wish" aria-label="افزودن ${p.name} به علاقه‌مندی‌ها" aria-pressed="${wish.has(p.slug)}">${svg(I.heart, 18)}</button></div><h3><a href="#product/${p.slug}">${p.name}</a></h3><div class="meta"><span>${p.colors.map((c) => `<i style="background:${c.swatch}" title="${name(c)}"></i>`).join('')}</span><span>${p.colors.length > 1 ? fa(p.colors.length) + ' رنگ' : name(p.colors[0])}</span></div><div class="pr">${priceOf(p)}</div><div class="buy"><button class="add">انتخاب سایز</button></div></article>`

/* side sheet on desktop, bottom sheet on phones */
let opener
function sheet(title, body, foot = '') { opener = opener || document.activeElement; $('#sheet').innerHTML = `<div role="dialog" aria-modal="true" aria-label="${title}"><header><h2>${title}</h2><button class="ib" aria-label="بستن" data-x>${svg(I.x)}</button></header>${body}${foot ? `<footer>${foot}</footer>` : ''}</div>`; $('#sheet').hidden = false; document.body.style.overflow = 'hidden'; $('[data-x]').focus() }
const shut = () => { if ($('#sheet').hidden) return; $('#sheet').hidden = true; document.body.style.overflow = ''; opener?.focus?.(); opener = null }
$('#sheet').onclick = (e) => { if (e.target.id === 'sheet' || e.target.closest('[data-x]')) shut() }
addEventListener('keydown', (e) => { if (e.key === 'Escape') shut(); if (e.key === 'Tab' && !$('#sheet').hidden) { const f = $$('button,a,input,select', $('#sheet')), a = f[0], z = f.at(-1); if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() } } })

/* ── list ── */
const F = { age: '', cat: new Set(), col: '', max: 0, sale: false, inst: true, sort: 'تازه‌ترین', q: '' }
const TONE = [['شیری و کرم', /کرم|شیری|عاجی|بژ/, '#FAF5EC'], ['خاکی و ماسه‌ای', /ماسه|نخودی|کاراملی/, '#D8BD97'], ['آجری', /تراکوتا/, '#A5533B'], ['سبز', /سبز|زیتون/, '#A3B18A'], ['صورتی', /صورتی/, '#C9A0A0']]
const hit = (p, f = F) => (!f.age || p.ages.includes(f.age)) && (!f.cat.size || f.cat.has(catOf(p))) && (!f.col || p.colors.some((c) => TONE.find((t) => t[0] === f.col)[1].test(c.name))) && (!f.max || p.price <= f.max) && (!f.sale || p.compareAt) && (!f.inst || p.sizeOptions.some((s) => stock(p, s))) && (!f.q || p.name.includes(f.q))
const list = () => { const l = P.filter((p) => hit(p)); return F.sort === 'ارزان‌ترین' ? l.sort((a, b) => a.price - b.price) : F.sort === 'گران‌ترین' ? l.sort((a, b) => b.price - a.price) : F.sort === 'بیشترین تخفیف' ? l.sort((a, b) => off(b) - off(a)) : l }
const filters = () => `<section><h3>سن کودک</h3><div class="chips">${AGES.map(([k, t]) => `<button class="chip" data-f="age:${k}" aria-pressed="${F.age === k}">${t}</button>`).join('')}</div></section>
  <section><h3>دسته</h3>${cats.map(([c]) => { const n = P.filter((p) => catOf(p) === c && hit(p, { ...F, cat: new Set() })).length; return `<label class="ck"><input type="checkbox" data-c="${c}" ${F.cat.has(c) ? 'checked' : ''} ${n || F.cat.has(c) ? '' : 'disabled'}>${c}<em>${fa(n)}</em></label>` }).join('')}</section>
  <section><h3>رنگ</h3><div class="chips">${TONE.map(([t, , h]) => `<button class="chip" data-f="col:${t}" aria-pressed="${F.col === t}"><i style="background:${h}"></i>${t}</button>`).join('')}</div></section>
  <section><h3>قیمت</h3><div class="chips">${[300000, 400000, 500000].map((n) => `<button class="chip" data-f="max:${n}" aria-pressed="${F.max === n}">تا ${fa(n / 1000)} هزار</button>`).join('')}</div></section>
  <section><label class="ck"><input type="checkbox" data-b="sale" ${F.sale ? 'checked' : ''}>فقط تخفیف‌دار</label><label class="ck"><input type="checkbox" data-b="inst" ${F.inst ? 'checked' : ''}>فقط موجود</label></section>`
function wireF(root, again) {
  $$('[data-f]', root).forEach((b) => (b.onclick = () => { const [k, v] = b.dataset.f.split(':'), x = k === 'max' ? +v : v; F[k] = F[k] === x ? (k === 'max' ? 0 : '') : x; again(b.dataset.f) }))
  $$('[data-c]', root).forEach((b) => (b.onchange = () => { b.checked ? F.cat.add(b.dataset.c) : F.cat.delete(b.dataset.c); again() })); $$('[data-b]', root).forEach((b) => (b.onchange = () => { F[b.dataset.b] = b.checked; again() }))
}
const reset = () => Object.assign(F, { age: '', cat: new Set(), col: '', max: 0, sale: false, q: '' })
function shop() {
  const l = list(), A = [F.q && [`«${F.q}»`, () => (F.q = '')], F.age && [AGES.find((a) => a[0] === F.age)[1], () => (F.age = '')], ...[...F.cat].map((c) => [c, () => F.cat.delete(c)]), F.col && [F.col, () => (F.col = '')], F.max && [`تا ${fa(F.max / 1000)} هزار تومان`, () => (F.max = 0)], F.sale && ['تخفیف‌دار', () => (F.sale = false)]].filter(Boolean)
  $('#content').innerHTML = `<div class="wrap page"><p class="bc"><a href="../storefront-home/index.html">خانه</a> / فروشگاه</p><h1>${F.q ? `نتیجه‌ی جستجوی «${F.q}»` : 'فروشگاه فسقلی'}</h1><div class="shop"><aside class="flt" aria-label="فیلترها">${filters()}</aside><div>
    <div class="bar"><span aria-live="polite"><b>${fa(l.length)}</b> کالا</span><span class="sp"></span><button class="b2 only-t" id="fo" style="height:40px;padding:0 16px">فیلترها${A.length ? ` (${fa(A.length)})` : ''}</button><select class="fldx" id="so" aria-label="مرتب‌سازی">${['تازه‌ترین', 'ارزان‌ترین', 'گران‌ترین', 'بیشترین تخفیف'].map((o) => `<option ${o === F.sort ? 'selected' : ''}>${o}</option>`).join('')}</select></div>
    ${A.length ? `<div class="act">${A.map((a, i) => `<button data-i="${i}" aria-label="حذف فیلتر ${a[0]}">${a[0]}</button>`).join('')}<button class="clr" id="cl">پاک کردن همه</button></div>` : ''}
    ${l.length ? `<div class="grid3">${l.map(cardOf).join('')}</div>` : `<div class="none"><b>کالایی با این شرایط پیدا نشد</b><p>یکی از فیلترها را بردارید یا کالاهای نزدیک را ببینید.</p><br><button class="b2" id="cl2">پاک کردن فیلترها</button></div>`}</div></div></div>`
  wireF($('.flt'), (k) => { shop(); if (k) $(`.flt [data-f="${k}"]`)?.focus() })
  $('#so').onchange = (e) => { F.sort = e.target.value; shop() }; $$('[data-i]').forEach((b) => (b.onclick = () => { A[b.dataset.i][1](); shop() })); ['#cl', '#cl2'].forEach((x) => $(x) && ($(x).onclick = () => { reset(); shop() }))
  const fs = () => { sheet('فیلترها', `<div class="flt" style="display:block">${filters()}</div>`, `<button class="b1 w" data-x>دیدن ${fa(list().length)} کالا</button>`); wireF($('#sheet'), () => { const y = $('#sheet>div').scrollTop; shop(); fs(); $('#sheet>div').scrollTop = y }) }
  $('#fo').onclick = fs
}

/* ── product ── */
const CM = { '۰ تا ۳ ماه': ['۵۰ تا ۶۰', '۳ تا ۶'], '۳ تا ۶ ماه': ['۶۰ تا ۶۸', '۶ تا ۸'], '۶ تا ۹ ماه': ['۶۸ تا ۷۴', '۸ تا ۹'], '۹ تا ۱۲ ماه': ['۷۴ تا ۸۰', '۹ تا ۱۰'], '۶ تا ۱۲ ماه': ['۶۸ تا ۸۰', '۸ تا ۱۰'], '۱۲ تا ۱۸ ماه': ['۸۰ تا ۸۶', '۱۰ تا ۱۱'], '۱۸ تا ۲۴ ماه': ['۸۶ تا ۹۲', '۱۱ تا ۱۳'], '۲ تا ۳ سال': ['۹۲ تا ۹۸', '۱۳ تا ۱۵'] }
let sel = {}
function product(slug) {
  const p = by(slug) || by('mellow-bear-romper'); if (sel.p !== p) sel = { p, c: 0, s: p.sizeOptions.length === 1 ? p.sizeOptions[0] : '', i: 0, e: '' }
  const G = p.slug === 'mellow-bear-romper' ? ['front', 'back', 'lifestyle', 'texture'].map((x) => `/assets/images/products/mellow-bear-romper-${x}.jpg`) : [p.image]
  $('#content').innerHTML = `<div class="wrap page"><p class="bc"><a href="#shop">فروشگاه</a> / ${catOf(p) || 'اکسسوری'}</p><div class="pd"><div class="gal">${G.length > 1 ? `<div class="th">${G.map((g, i) => `<button data-g="${i}" aria-label="تصویر ${fa(i + 1)}" aria-current="${i === sel.i}"><img src="${IMG + g}" alt=""></button>`).join('')}</div>` : '<div class="th"></div>'}<img src="${IMG + G[sel.i]}" alt="${p.name}"></div>
  <div><h1>${p.name}</h1><div class="price"><b>${money(p.price)}</b><span>تومان</span>${p.compareAt ? `<s>${money(p.compareAt)}</s><span class="save">${money(p.compareAt - p.price)} تومان ارزان‌تر</span>` : ''}</div>
  ${p.colors.length > 1 ? `<div class="opt"><div><span>رنگ: <b>${name(p.colors[sel.c])}</b></span></div><div class="sws" role="radiogroup" aria-label="رنگ">${p.colors.map((c, i) => `<button role="radio" data-c0="${i}" aria-checked="${i === sel.c}" aria-label="${name(c)}"><i style="background:${c.swatch}"></i></button>`).join('')}</div></div>` : ''}
  <div class="opt" id="szo"><div><span>سایز: <b>${sel.s || 'انتخاب نشده'}</b></span><button class="lk" id="sg">راهنمای سایز</button></div><div class="sz" role="radiogroup" aria-label="سایز">${p.sizeOptions.map((s) => { const n = stock(p, s); return `<button role="radio" data-s="${s}" aria-checked="${s === sel.s}" ${n ? '' : 'disabled'}>${s}<small class="${n && n < 3 ? 'few' : ''}">${!n ? 'ناموجود' : n < 3 ? `فقط ${fa(n)} عدد` : CM[s] ? `قد ${CM[s][0]}` : ''}</small></button>` }).join('')}</div><p class="err" role="alert">${sel.e}</p></div>
  <div class="buyr"><button class="b1 w" data-add>افزودن به سبد خرید</button><button class="hb" aria-label="علاقه‌مندی" aria-pressed="${wish.has(p.slug)}">${svg(I.heart)}</button></div>
  <ul class="prom"><li><b>ارسال به تهران</b><span>فردا تا ۲ روز کاری</span></li><li><b>ارسال به شهرهای دیگر</b><span>۲ تا ۵ روز کاری</span></li><li><b>سایز اندازه نبود؟</b><span>تا ۷ روز عوض کنید</span></li></ul>
  <details open><summary>جنس و نگهداری</summary><ul><li>جنس دقیق را فروشگاه وارد می‌کند و فقط اطلاعات تأییدشده نمایش داده می‌شود.</li><li>شستشو با آب سرد، دور ملایم</li></ul></details><details><summary>توضیحات</summary><p>متن معرفی کالا از پنل مدیریت می‌آید.</p></details><details><summary>نظر خریداران</summary><p>هنوز نظری ثبت نشده است. فقط خریداران همین کالا می‌توانند نظر بدهند.</p></details></div></div>
  <section class="sec"><div class="sh"><h2>با این بپوشانید</h2></div><div class="grid4">${P.filter((x) => x !== p && x.ages.some((a) => p.ages.includes(a)) && catOf(x) !== catOf(p)).slice(0, 4).map(cardOf).join('')}</div></section></div>
  <div class="stick"><div><b>${money(p.price)}</b><small>${sel.s || 'سایز را انتخاب کنید'}</small></div><button class="b1" data-add>${sel.s ? 'افزودن به سبد' : 'انتخاب سایز'}</button></div>`
  const again = (q) => { product(p.slug); if (q) $(q)?.focus() }
  $$('[data-g]').forEach((b) => (b.onclick = () => { sel.i = +b.dataset.g; again(`[data-g="${sel.i}"]`) })); $$('[data-c0]').forEach((b) => (b.onclick = () => { sel.c = +b.dataset.c0; again(`[data-c0="${sel.c}"]`) }))
  $$('[data-s]').forEach((b) => (b.onclick = () => { sel.s = b.dataset.s; sel.e = ''; again(`[data-s="${sel.s}"]`) }))
  $$('[data-add]').forEach((b) => (b.onclick = () => { if (sel.s) return add(p, sel.s); sel.e = 'اول سایز را انتخاب کنید.'; again('.sz button:not(:disabled)'); $('#szo').scrollIntoView({ block: 'center' }) }))
  $('.hb').onclick = () => { wish.has(p.slug) ? wish.delete(p.slug) : wish.add(p.slug); badge(); again('.hb') }
  $('#sg').onclick = () => sheet('راهنمای سایز', `<p class="sub">قد مهم‌تر از سن است. بین دو سایز، بزرگ‌تر را بگیرید.</p><table><thead><tr><th>سایز</th><th>قد (سانتی‌متر)</th><th>وزن (کیلو)</th></tr></thead><tbody>${p.sizeOptions.map((s) => `<tr class="${s === sel.s ? 'on' : ''}"><td><b>${s}</b></td><td>${CM[s]?.[0] || 'یکسان'}</td><td>${CM[s]?.[1] || 'یکسان'}</td></tr>`).join('')}</tbody></table><p class="sub">عددها نمونه‌اند و جدول واقعی را فروشگاه وارد می‌کند.</p>`)
}

/* ── cart ── */
let code = '', shipK = 'post'
const sums = () => { const g = cart.reduce((t, l) => t + (l.p.compareAt || l.p.price) * l.q, 0), s = cart.reduce((t, l) => t + l.p.price * l.q, 0), c = code ? Math.min(s * 0.1, 50000) : 0, sh = s - c >= 800000 ? 0 : shipK === 'post' ? 42000 : 65000; return { g, s, c, sh, t: s - c + sh } }
const summary = (x, btn) => `<div class="panel"><h2>خلاصه‌ی خرید</h2><dl class="sm"><dt>قیمت کالاها</dt><dd>${money(x.g)}</dd>${x.g > x.s ? `<dt>تخفیف کالاها</dt><dd class="g">${money(x.g - x.s)} کمتر</dd>` : ''}${x.c ? `<dt>کد تخفیف</dt><dd class="g">${money(x.c)} کمتر</dd>` : ''}<dt>ارسال</dt><dd>${x.sh ? money(x.sh) : '<span class="g">رایگان</span>'}</dd><dt class="t">قابل پرداخت</dt><dd class="t">${money(x.t)} تومان</dd></dl><br>${btn}</div>`
function cartPage() {
  if (!cart.length) return void ($('#content').innerHTML = `<div class="wrap none"><b>سبد خرید خالی است</b><p>از سن کودک شروع کنید.</p><br><a class="b1" href="#shop">رفتن به فروشگاه</a></div>`)
  const x = sums(), left = 800000 - x.s
  $('#content').innerHTML = `<div class="wrap page"><h1>سبد خرید</h1><div class="co"><div><div class="free">${left > 0 ? `${money(left)} تومان تا ارسال رایگان` : 'ارسال این خرید رایگان است'}<i><u style="width:${Math.min(100, (x.s / 800000) * 100)}%"></u></i></div>${cart.map((l, i) => { const n = stock(l.p, l.s); return `<div class="ln"><img src="${IMG + l.p.image}" alt=""><div><h3><a href="#product/${l.p.slug}">${l.p.name}</a></h3><span class="sub">${name(l.p.colors[0])}</span></div><div class="r"><b>${money(l.p.price * l.q)}</b>${l.p.compareAt ? `<s>${money(l.p.compareAt * l.q)}</s>` : ''}</div><div class="ctl"><select class="fldx" style="width:auto;height:42px" data-z="${i}" aria-label="سایز ${l.p.name}">${l.p.sizeOptions.map((s) => `<option value="${s}" ${s === l.s ? 'selected' : ''} ${stock(l.p, s) ? '' : 'disabled'}>${s}${stock(l.p, s) ? '' : ' (ناموجود)'}</option>`).join('')}</select><span class="q"><button data-m="${i}" aria-label="کم کردن">−</button><span>${fa(l.q)}</span><button data-a="${i}" aria-label="زیاد کردن" ${l.q >= n ? 'disabled' : ''}>+</button></span><button class="lk" data-r="${i}">حذف</button>${l.q >= n ? `<small class="sub">بیشتر از ${fa(n)} عدد موجود نیست</small>` : ''}</div></div>` }).join('')}</div>
  <aside class="cart-sum">${summary(x, `<a class="b1 w" href="#checkout">ادامه و پرداخت</a>`)}<div class="panel"><details ${code ? 'open' : ''} style="border:0"><summary style="padding:0">کد تخفیف دارید؟</summary><form id="cp" style="display:flex;gap:8px;margin-top:10px"><input class="fldx" dir="ltr" aria-label="کد تخفیف" value="${code}"><button class="b2" style="border-radius:10px;height:44px">ثبت</button></form><p class="err" role="alert"></p></details></div></aside></div></div><div class="stick"><div><b>${money(x.t)}</b><small>قابل پرداخت</small></div><a class="b1" href="#checkout">ادامه و پرداخت</a></div>`
  const go = () => { badge(); cartPage(); document.body.classList.toggle('hs', !!$('.stick')) }
  $$('[data-a]').forEach((b) => (b.onclick = () => { cart[b.dataset.a].q++; go() })); $$('[data-m]').forEach((b) => (b.onclick = () => { if (!--cart[b.dataset.m].q) cart.splice(b.dataset.m, 1); go() })); $$('[data-r]').forEach((b) => (b.onclick = () => { cart.splice(b.dataset.r, 1); go() }))
  $$('[data-z]').forEach((b) => (b.onchange = () => { const l = cart[b.dataset.z]; l.s = b.value; l.q = Math.min(l.q, stock(l.p, l.s)); go() }))
  $('#cp').onsubmit = (e) => { e.preventDefault(); const v = $('#cp input').value.trim().toUpperCase(); if (v === 'WELCOME10') { code = v; go(); toast('کد ثبت شد.') } else { code = ''; $('.panel .err').textContent = 'این کد معتبر نیست. در نمونه WELCOME10 کار می‌کند.' } }
}

/* ── one-page checkout: phone, address, delivery, then the gateway ── */
let ck = 1, sent = false
function checkout() {
  if (!cart.length) return cartPage()
  const x = sums(), P1 = ck > 1 ? '<p>شماره تأیید شد.</p>' : sent ? `<form id="f1" class="g22"><label class="fl2">کد پیامک‌شده<input class="fldx" name="c" inputmode="numeric" maxlength="6" autocomplete="one-time-code" dir="ltr"><small>کد ۲ دقیقه اعتبار دارد. در نمونه هر ۶ رقم پذیرفته می‌شود.</small><small class="er" role="alert"></small></label><div style="align-self:start;padding-top:24px"><button class="b1" style="border-radius:10px;height:44px">تأیید</button></div></form>` : `<form id="f1" class="g22"><label class="fl2">شماره موبایل<input class="fldx" name="m" inputmode="tel" autocomplete="tel" dir="ltr" placeholder="۰۹۱۲ ۰۰۰ ۰۰۰۰"><small>ثبت‌نام جدا لازم نیست.</small><small class="er" role="alert"></small></label><div style="align-self:start;padding-top:24px"><button class="b1" style="border-radius:10px;height:44px">دریافت کد</button></div></form>`
  const P2 = ck > 2 ? '<p>خانه: تهران، خیابان نمونه، پلاک ۱۰</p>' : `<form id="f2"><label class="rad"><input type="radio" name="ad" checked><span><b>خانه</b><small>تهران، خیابان نمونه، پلاک ۱۰، گیرنده: مشتری نمونه</small></span></label><label class="rad"><input type="radio" name="ad" value="new"><span><b>نشانی تازه</b><small>با جستجو روی نقشه‌ی نشان یا نوشتن نشانی</small></span></label><div id="na" class="g22" hidden style="margin-top:12px"><label class="fl2">نام گیرنده<input class="fldx" autocomplete="name"></label><label class="fl2">کد پستی<input class="fldx" inputmode="numeric" dir="ltr" maxlength="10"></label><label class="fl2 full">نشانی کامل<input class="fldx" autocomplete="street-address"></label></div><br><button class="b1" style="border-radius:10px;height:44px">همین نشانی</button></form>`
  const P3 = `<div>${[['post', 'پست پیشتاز', '۲ تا ۵ روز کاری', 42000], ['courier', 'پیک تهران', 'فردا، ۹ تا ۱۸', 65000]].map(([k, t, d, n]) => `<label class="rad"><input type="radio" name="sh" value="${k}" ${shipK === k ? 'checked' : ''}><span><b>${t}</b><small>${d}</small></span><b>${x.s - x.c >= 800000 ? 'رایگان' : money(n)}</b></label>`).join('')}</div>`
  const stepOf = (n, t, body, edit) => `<section class="panel ${ck < n ? 'off0' : ck > n ? 'done' : ''}"><div class="st0"><i>${ck > n ? '✓' : fa(n)}</i><h2 style="margin:0">${t}</h2>${ck > n ? `<button class="lk" data-ed="${n}">${edit}</button>` : ''}</div><div style="padding-top:10px">${body}</div></section>`
  const pay = `<button class="b1 w" data-pay ${ck < 3 ? 'disabled' : ''}>رفتن به درگاه پرداخت</button><p class="sub" style="font-size:12.5px;margin-top:8px">${ck < 3 ? 'پس از تکمیل نشانی فعال می‌شود.' : 'با پرداخت، قوانین خرید را می‌پذیرید. کالاها تا ۱۵ دقیقه برای شما نگه داشته می‌شوند.'}</p>`
  $('#content').innerHTML = `<div class="wrap page"><p class="bc"><a href="#cart">سبد خرید</a> / پرداخت</p><h1>تکمیل خرید</h1><div class="co"><div>${stepOf(1, 'شماره موبایل', P1, 'تغییر')}${stepOf(2, 'نشانی', P2, 'تغییر')}${stepOf(3, 'روش ارسال', P3, '')}</div><aside>${summary(x, pay)}</aside></div></div>`
  $$('[data-ed]').forEach((b) => (b.onclick = () => { ck = +b.dataset.ed; if (ck === 1) sent = false; checkout() }))
  if ($('#f1')) $('#f1').onsubmit = (e) => { e.preventDefault(); const i = $('#f1 input'), v = en(i.value).replace(/\s/g, ''); if (!sent && !/^09\d{9}$/.test(v)) return void ($('#f1 .er').textContent = 'شماره باید ۱۱ رقم باشد و با ۰۹ شروع شود.'); if (sent && !/^\d{6}$/.test(v)) return void ($('#f1 .er').textContent = 'کد ۶ رقم است.'); sent ? (ck = 2) : (sent = true); checkout(); $('#content form input')?.focus() }
  if ($('#f2')) { $$('[name=ad]').forEach((r) => (r.onchange = () => ($('#na').hidden = r.value !== 'new'))); $('#f2').onsubmit = (e) => { e.preventDefault(); ck = 3; checkout() } }
  $$('[name=sh]').forEach((r) => (r.onchange = () => { shipK = r.value; checkout(); $(`[name=sh][value=${shipK}]`).focus() }))
  $('[data-pay]').onclick = () => toast('در نسخه‌ی واقعی به درگاه می‌روید. نتیجه را فقط سرور تأیید می‌کند.')
}

/* ── account ── */
function account() {
  const it = (l) => `<div class="oi">${l.map((s) => `<img src="${IMG + by(s).image}" alt="${by(s).name}">`).join('')}</div>`
  $('#content').innerHTML = `<div class="wrap page acc"><nav aria-label="حساب کاربری"><a href="#account" aria-current="page">سفارش‌ها</a>${['علاقه‌مندی‌ها', 'نشانی‌ها', 'مشخصات من', 'خروج'].map((t) => `<a href="#account" data-t0="${t}">${t}</a>`).join('')}</nav><div><h1>سفارش‌های من</h1>
  <section class="panel"><div class="oh"><div><b>سفارش ۱۰۰۲۸۳</b><br><span class="sub">۴ دی، ۷۲۲٬۰۰۰ تومان</span></div><div style="text-align:end"><b>در راه است</b><br><span class="sub">تحویل: ۷ تا ۹ دی</span></div></div><ol class="trk" style="list-style:none;padding:0"><li class="ok">پرداخت شد</li><li class="ok">آماده شد</li><li class="ok now">تحویل پست</li><li>به دست شما</li></ol>${it(['silky-zip-sleepsuit', 'linen-blouse-bloomer-set'])}<div class="row"><button class="b1" data-t0="کد رهگیری کپی شد.">کپی کد رهگیری</button><button class="b2" data-t0="جزئیات سفارش">جزئیات</button></div></section>
  <section class="panel"><div class="oh"><div><b>سفارش ۱۰۰۲۴۱</b><br><span class="sub">۲۸ آذر، ۳۹۸٬۰۰۰ تومان</span></div><div style="text-align:end"><b>تحویل شد</b><br><span class="sub">تا ۷ دی می‌توانید تعویض کنید</span></div></div>${it(['mellow-bear-romper'])}<div class="row"><button class="b2" data-t0="انتخاب سایز تازه و دلیل، در همان صفحه">تعویض سایز</button><button class="b2" data-t0="ثبت نظر">ثبت نظر</button><button class="b2" data-t0="کالاهای موجود دوباره به سبد اضافه می‌شوند.">خرید دوباره</button></div></section></div></div>`
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href="#"]'); if (a) { e.preventDefault(); toast('این پیوند در نمونه فعال نیست.') }
  const t = e.target.closest('[data-t0]'); if (t) { e.preventDefault(); toast(t.dataset.t0) }
  const pc = e.target.closest('.pc'); if (!pc) return
  const p = by(pc.dataset.p)
  if (e.target.closest('.wish')) { wish.has(p.slug) ? wish.delete(p.slug) : wish.add(p.slug); badge(); $('.wish', pc).setAttribute('aria-pressed', wish.has(p.slug)) }
  if (e.target.closest('.add')) { $('.buy', pc).innerHTML = `<div class="szs" role="group" aria-label="سایز ${p.name}">${p.sizeOptions.map((s) => `<button data-z0="${s}" ${stock(p, s) ? '' : 'disabled style="opacity:.45;text-decoration:line-through"'}>${s}</button>`).join('')}</div>`; $('.buy button:not(:disabled)', pc)?.focus() }
  const z = e.target.closest('[data-z0]'); if (z) { add(p, z.dataset.z0); $('.buy', pc).innerHTML = '<button class="add">انتخاب سایز</button>'; $('.add', pc).focus() }
})
const theme = (t) => { document.documentElement.dataset.theme = t; $$('.themes [data-t]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.t === t)) }
$$('.themes [data-t]').forEach((b) => (b.onclick = () => theme(b.dataset.t))); theme('white')
$('#menu').onclick = () => $('#menu').setAttribute('aria-expanded', $('#nav').classList.toggle('open'))
$('.search').onsubmit = (e) => { e.preventDefault(); reset(); F.q = $('.search input').value.trim(); location.hash === '#shop' ? shop() : (location.hash = 'shop') }
function route() {
  const [r, x] = location.hash.slice(1).split('/'); shut(); $('#nav').classList.remove('open')
  ;({ product, cart: cartPage, checkout, account }[r] || shop)(x); document.body.classList.toggle('hs', !!$('.stick')); badge(); scrollTo({ top: 0, behavior: 'instant' })
}
addEventListener('hashchange', route); route()
