/* Fesgholi homepage prototype: existing demo products, no network, nothing stored. */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)]
const fa = (v) => String(v).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d])
const money = (n) => fa(n.toLocaleString('en-US'))
const IMG = '../../front/public', P = window.PRODUCTS, by = (s) => P.find((p) => p.slug === s)
const svg = (d, s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`
const I = { heart: 'M12 20S4 15 4 9a4 4 0 0 1 8-1.500A4 4 0 0 1 20 9c0 6-8 11-8 11Z', bag: 'M6 8h12l1 12H5zM9 8a3 3 0 0 1 6 0', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 20c0-4 4-6 8-6s8 2 8 6', menu: 'M4 7h16M4 12h16M4 17h16', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM20 20l-4-4', face: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM9 11h.01M15 11h.01M9 14.500c1.500 1.800 4.500 1.800 6 0' }
$('.logo i').innerHTML = svg(I.face); $('#menu').innerHTML = svg(I.menu); $('.i-search').innerHTML = svg(I.search, 18)
$('#iu').innerHTML = svg(I.user); $('#iw').insertAdjacentHTML('afterbegin', svg(I.heart)); $('#ib').insertAdjacentHTML('afterbegin', svg(I.bag))

const wish = new Set(); let cart = 0
const count = (id, n) => { const e = $(id); e.hidden = !n; e.textContent = fa(n) }
const toast = (t) => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600) }
const range = (p) => (p.sizeOptions.length < 2 || !/ماه|سال/.test(p.sizeOptions[0]) ? p.sizeOptions[0] : ((a, z) => { const u = (s) => s.split(' ').at(-1); return `${a.split(' تا ')[0]}${u(a) === u(z) ? '' : ' ' + u(a)} تا ${z.split(' تا ')[1]}` })(p.sizeOptions[0], p.sizeOptions.at(-1)))
const card = (p) => `<article class="pc" data-p="${p.slug}"><div class="im"><a href="#" tabindex="-1" aria-hidden="true"><img src="${IMG + p.image}" alt="" loading="lazy"></a>${p.discount ? `<span class="off">${fa(p.discount)}٪</span>` : p.isNew ? '<span class="off nw">جدید</span>' : ''}<button class="wish" aria-label="افزودن ${p.name} به علاقه‌مندی‌ها" aria-pressed="${wish.has(p.slug)}">${svg(I.heart, 18)}</button></div><h3><a href="#">${p.name}</a></h3><div class="meta"><span>${p.colors.map((c) => `<i style="background:${c.swatch}" title="${c.name}"></i>`).join('')}</span><span>${range(p)}</span></div><div class="pr"><b>${money(p.price)}</b><small>تومان</small>${p.compareAt ? `<s>${money(p.compareAt)}</s>` : ''}</div><div class="buy"><button class="add">انتخاب سایز</button></div></article>`

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href="#"]'); if (a) e.preventDefault()
  const pc = e.target.closest('.pc'); if (!pc) return
  const p = by(pc.dataset.p)
  if (e.target.closest('.wish')) { wish.has(p.slug) ? wish.delete(p.slug) : wish.add(p.slug); count('#wc', wish.size); $$(`[data-p="${p.slug}"] .wish`).forEach((b) => b.setAttribute('aria-pressed', wish.has(p.slug))) }
  if (e.target.closest('.add')) { $('.buy', pc).innerHTML = `<div class="szs" role="group" aria-label="سایز ${p.name}">${p.sizeOptions.map((s) => `<button data-z>${s}</button>`).join('')}</div>`; $('.buy button', pc).focus() }
  const z = e.target.closest('[data-z]')
  if (z) { count('#cc', ++cart); toast(`${p.name}، سایز ${z.textContent} به سبد اضافه شد.`); $('.buy', pc).innerHTML = '<button class="add">انتخاب سایز</button>'; $('.add', pc).focus() }
})

/* age tape */
const AGES = [['0-3', '۰ تا ۳', 'ماه'], ['3-6', '۳ تا ۶', 'ماه'], ['6-12', '۶ تا ۱۲', 'ماه'], ['12-18', '۱۲ تا ۱۸', 'ماه'], ['18-24', '۱۸ تا ۲۴', 'ماه'], ['2-3y', '۲ تا ۳', 'سال']]
let age = '3-6'
const NEW = ['caramel-waffle-romper', 'linen-blouse-bloomer-set', 'orange-blossom-pinafore', 'bear-hooded-cardigan'] // shown in their own section, so listed last here
function fit(focus) {
  $('#tape').innerHTML = AGES.map(([id, a, u]) => `<button role="radio" aria-checked="${id === age}" tabindex="${id === age ? 0 : -1}" data-a="${id}"><b>${a}</b><small>${u}</small></button>`).join('')
  const l = P.filter((p) => p.ages.includes(age)).sort((a, b) => NEW.includes(a.slug) - NEW.includes(b.slug)), t = AGES.find((x) => x[0] === age)
  $('#fitn').textContent = `${fa(l.length)} کالا برای ${t[1]} ${t[2]}`
  $('#fitr').innerHTML = l.slice(0, 4).map(card).join(''); $('#fitm').textContent = `دیدن همه‌ی کالاهای ${t[1]} ${t[2]}`
  $$('[data-a]').forEach((b) => (b.onclick = () => { age = b.dataset.a; fit(true) }))
  if (focus) { const b = $('[aria-checked=true]', $('#tape')); b.focus({ preventScroll: true }); const tp = $('#tape'); tp.scrollTo({ left: b.offsetLeft - (tp.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' }) }
}
$('#tape').onkeydown = (e) => { const d = { ArrowLeft: 1, ArrowDown: 1, ArrowRight: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = AGES.findIndex((x) => x[0] === age); age = AGES[(i + d + AGES.length) % AGES.length][0]; fit(true) }
fit()

/* Category photos: the damaged ones (UI baked into the photo) are replaced with clean product photos. */
$('#cats').innerHTML = [['سرهمی و رامپر', 'categories/rompers'], ['دخترانه', 'categories/girls'], ['پسرانه', 'products/sage-tee-shorts-set'], ['ست بیمارستانی', 'categories/hospital-set'], ['بادی و زیردکمه', 'products/brick-cotton-bodysuit'], ['بافت و ژاکت', 'products/sand-hooded-knit-vest'], ['شلوار و لگ', 'categories/pants'], ['اکسسوری و کلاه', 'categories/accessories']].map(([t, f]) => `<a href="#"><img src="${IMG}/assets/images/${f}.jpg" alt="">${t}</a>`).join('')
$('#newg').innerHTML = NEW.map(by).map(card).join('')

const TABS = { 'پرفروش‌ترین‌ها': ['silky-zip-sleepsuit', 'sage-tee-shorts-set', 'brick-cotton-bodysuit', 'wooden-button-waffle-romper'], 'تخفیف‌های ویژه': P.filter((p) => p.discount).sort((a, b) => b.discount - a.discount).slice(0, 4).map((p) => p.slug) }
function tabs(cur) {
  $('#tabs').innerHTML = Object.keys(TABS).map((t) => `<button role="tab" aria-selected="${t === cur}">${t}</button>`).join('')
  $('#best').innerHTML = TABS[cur].map(by).map(card).join('')
  $$('#tabs button').forEach((b) => (b.onclick = () => { tabs(b.textContent); $('#tabs [aria-selected=true]').focus() }))
}
tabs('پرفروش‌ترین‌ها')

const theme = (t) => { document.documentElement.dataset.theme = t; $$('[data-t]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.t === t)) }
$$('[data-t]').forEach((b) => (b.onclick = () => theme(b.dataset.t))); theme('white')
$('#menu').onclick = () => $('#menu').setAttribute('aria-expanded', $('#nav').classList.toggle('open'))
$('.search').onsubmit = (e) => { e.preventDefault(); toast('جستجو در این نمونه فعال نیست.') }
