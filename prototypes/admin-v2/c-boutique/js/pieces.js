// Shared pieces: photo, label, swatch, size cells, matrix, rail, charts.
const FOCUS = { 'merino-milk-blanket': '28% 60%', 'velvet-bow-party-dress': '52% 78%', 'latte-princess-dress': '52% 40%', 'orange-blossom-pinafore': '46% 40%', 'caramel-waffle-romper': '52% 50%', 'terracotta-knit-booties': '62% 60%', 'sunhat-bib-set': '52% 50%', 'embroidered-muslin-bib': '50% 60%', 'sleeveless-sleeping-bag': '50% 70%', 'olive-cotton-bodysuit': '58% 60%', 'muslin-reversible-bib': '50% 60%' }
const pos = (src) => { const k = Object.keys(FOCUS).find((x) => src.includes(x)); return k ? ` style="object-position:${FOCUS[k]}"` : '' }
// a few source photos carry a white edge or side panels: zoom past them
const ZOOM = ['velvet-bow-party-dress', 'cable-knit-swaddle-blanket', 'merino-milk-blanket']
const photo = (src, c = '', alt = '', extra = '') => `<span class="ph ${c}"><img src="${src}" alt="${esc(alt)}" loading="lazy"${pos(src)}${ZOOM.some((z) => src.includes(z)) ? ' class="zoom"' : ''}>${extra}</span>`
const lbl = (t, c = '') => `<span class="lbl ${c}">${t}</span>`
const sw = (hex, s = 18) => `<span class="sww"><span class="sw" style="--c:${hex};--s:${s}px"></span></span>`
const sws = (p, s = 16) => `<span class="sws">${p.colors.map((c) => sw(c.swatch, s)).join('')}<span class="vh">${p.colors.map((c) => c.name).join('، ')}</span></span>`
const pubLbl = (p) => lbl(...PUB[p.status]), later = '<span class="later">فاز بعد</span>'
const level = (n) => n === 0 ? 'l0' : n <= 2 ? 'l1' : n > 12 ? 'l3' : 'l2'
const cutSize = (s) => { const m = s.match(/^(.*\d|.*[۰-۹]) (ماه|سال|سانتی‌متر)$/); return m ? [m[1].replace(' تا ', '–'), m[2] === 'سانتی‌متر' ? 'سانت' : m[2]] : [s, ''] }
const sizeHead = (s) => { const [a, b] = cutSize(s); return `<span class="sz">${a.replace('–', ' تا ')}${b && `<small>${b}</small>`}</span>` }
const perSize = (p) => p.sizeOptions.map((s) => [s, sumOf(p.variants.filter((v) => v.size === s), (v) => v.stock)])
const cells = (p) => `<span class="cells">${perSize(p).map(([s, n]) => `<span class="${level(n)}" title="${s}: ${fa(n)} عدد"><small>${cutSize(s)[0].replace('–', ' تا ')}</small>${fa(n)}</span>`).join('')}</span>`
// rows are colours, columns are sizes; every cell is one variant and opens its correction
function matrix(p, o = {}) {
  const many = p.sizeOptions.length > 1
  return `<div class="mxw"><table class="mx ${o.full ? 'full' : ''}"><caption class="vh">موجودی ${esc(p.name)} به تفکیک رنگ و سایز</caption><thead><tr><th class="cn" scope="col"><span class="vh">رنگ</span></th>${p.sizeOptions.map((s) => `<th scope="col">${sizeHead(s)}</th>`).join('')}${many ? '<th class="sum" scope="col">جمع</th>' : ''}</tr></thead><tbody>
  ${p.colors.map((c) => { const l = p.variants.filter((v) => v.color === c.name); return `<tr><th scope="row" class="cn"><span>${sw(c.swatch, 22)}${c.name}</span></th>${p.sizeOptions.map((s) => { const v = l.find((x) => x.size === s); return `<td>${v ? `<button class="cell ${level(v.stock)}" data-do="fix" data-v="${v.key}" data-k="c${v.key}" aria-label="${c.name}، ${s}، ${fa(v.stock)} عدد؛ اصلاح موجودی">${fa(v.stock)}</button>` : '<span class="cell off">ندارد</span>'}</td>` }).join('')}${many ? `<td class="sum num">${fa(sumOf(l, (v) => v.stock))}</td>` : ''}</tr>` }).join('')}</tbody></table></div>`
}
const matrixKey = `<div class="key"><span><i style="background:#cfdec4"></i>کافی</span><span><i style="background:#f9e5c6"></i>یک یا دو عدد</span><span><i style="background:repeating-linear-gradient(135deg,#fbeff0 0 4px,#efcfd4 4px 6px)"></i>تمام‌شده</span></div>`
const hanger = `<svg class="hk" viewBox="0 0 118 50" fill="none" stroke="currentColor" stroke-linecap="round" aria-hidden="true"><path d="M59 27v-5c0-2 6-3.500 6-9a6.500 6.500 0 0 0-13-.5" stroke-width="2.4"/><path d="M59 26C50 27 30 31 12 34h94C88 31 68 27 59 26z" stroke-width="2.400" fill="#fff" stroke-linejoin="round"/><path d="M21 34v12M97 34v12" stroke-width="8" stroke-linecap="butt"/></svg>`
const rail = (list) => `<div class="rail"><div class="rod"></div><div class="hung" tabindex="0" role="group" aria-label="ریل پرفروش‌ها">${list.map((p) => `<a class="hang" href="#products/${p.id}"><span class="in-h">${hanger}${photo(p.image, '', '', isOut(p) ? '' : '')}</span><span class="nm two">${p.name}</span><span class="so"><b>${fa(p.sold)}</b> فروش${isOut(p) ? lbl('تمام شد', 'rose end') : isLow(p) ? lbl(`${fa(p.stock)} مانده`, 'honey end') : `<span class="end">${fa(p.stock)} مانده</span>`}</span></a>`).join('')}</div></div>`
const thread = (steps, at) => `<ol class="thread">${steps.map((s, i) => `<li class="${i < at ? 'done' : i === at ? 'now' : ''}" ${i === at ? 'aria-current="step"' : ''}>${s}</li>`).join('')}</ol>`
const head = (h1, sub = '', side = '') => `<header class="head"><div><h1>${h1}</h1>${sub && `<p>${sub}</p>`}</div>${side && `<div class="row wrap">${side}</div>`}</header>`
const empty = (t, s, b = '') => `<div class="empty"><h2>${t}</h2><p>${s}</p>${b}</div>`
const tabs = (l, on, name) => `<div class="tabs">${l.map(([v, t, n]) => name ? `<button data-do="${name}" data-v="${v}" data-k="tab${v}" aria-pressed="${v === on}">${t}${n === undefined ? '' : ` <span class="n">${fa(n)}</span>`}</button>` : `<a href="#${v}" ${v === on ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</div>`

/* charts: time runs from right (old) to left (now), and the axis says so */
function hover(el, w, n, xOf, html) {
  const svg = $('svg', el), tip = document.createElement('div'), ln = $('.cur', el); tip.className = 'tip'; tip.hidden = true; el.append(tip)
  const move = (e) => { const x = e.clientX - svg.getBoundingClientRect().left; let i = 0, best = 1e9; for (let k = 0; k < n; k++) { const d = Math.abs(xOf(k) - x); if (d < best) { best = d; i = k } } tip.hidden = false; tip.innerHTML = html(i); ln?.setAttribute('transform', `translate(${xOf(i)} 0)`); ln?.removeAttribute('opacity'); tip.style.left = Math.max(0, Math.min(w - tip.offsetWidth, xOf(i) - tip.offsetWidth / 2)) + 'px'; tip.style.top = '-6px' }
  svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move); svg.addEventListener('pointerleave', () => { tip.hidden = true; ln?.setAttribute('opacity', 0) })
}
const smooth = (pts) => pts.map((p, i) => { if (!i) return `M${p[0]} ${p[1]}`; const a = pts[i - 1], m = (a[0] + p[0]) / 2; return `C${m} ${a[1]} ${m} ${p[1]} ${p[0]} ${p[1]}` }).join('')
charts.trend = (el, w) => {
  const days = S.span || 30, now = D.daily.slice(-days), was = D.daily.slice(-2 * days, -days), H = 216, L = 40, B = 34, T = 12, top = Math.ceil(Math.max(...now.concat(was).map((d) => d.revenue)) / 5e6) * 5e6
  const x = (i) => w - 8 - i * (w - L - 16) / (days - 1), y = (v) => T + (H - T - B) * (1 - v / top), path = (l) => smooth(l.map((d, i) => [x(i), y(d.revenue)])), step = days > 10 ? (w < 500 ? 10 : 5) : 1
  el.innerHTML = `<svg height="${H}" viewBox="0 0 ${w} ${H}" role="img" aria-label="روند فروش ${fa(days)} روز گذشته در کنار ${fa(days)} روز پیش از آن"><defs><linearGradient id="tg" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#e9bfc4" stop-opacity=".5"/><stop offset="1" stop-color="#e9bfc4" stop-opacity="0"/></linearGradient></defs>
  ${[0, .5, 1].map((k) => `<path d="M${L} ${y(top * k)}H${w}" stroke="#ece4e4"/><text x="${L - 8}" y="${y(top * k) + 4}" text-anchor="end" direction="ltr">${mil(top * k)}</text>`).join('')}
  <path d="${path(now)}L${x(days - 1)} ${y(0)}L${x(0)} ${y(0)}Z" fill="url(#tg)"/><path d="${path(was)}" fill="none" stroke="#b99a9f" stroke-width="2" stroke-dasharray="7 6" stroke-linecap="round"/><path d="${path(now)}" fill="none" stroke="#94475a" stroke-width="2.4" stroke-linecap="round"/><circle cx="${x(days - 1)}" cy="${y(now.at(-1).revenue)}" r="5" fill="#94475a" stroke="#fff" stroke-width="2"/>
  <g class="cur" opacity="0"><path d="M0 ${T}V${H - B}" stroke="#94475a" stroke-dasharray="3 4"/></g>
  ${now.map((d, i) => (days - 1 - i) % step === 0 ? `<text x="${Math.min(w - 16, Math.max(L + 14, x(i)))}" y="${H - 12}" text-anchor="middle">${d.back ? fd(d.label) : 'امروز'}</text>` : '').join('')}</svg>`
  hover(el, w, days, x, (i) => `<b>${now[i].back ? fd(now[i].label) : 'امروز تا این ساعت'}</b><br>${money(now[i].revenue)}<br><span class="muted">${fd(was[i].label)}: ${fa(was[i].revenue)}</span>`)
}
const weeks = () => Array.from({ length: 8 }, (_, k) => { const l = D.daily.slice(4 + k * 7, 11 + k * 7), revenue = sumOf(l, (d) => d.revenue), out = sumOf(l, (d) => d.cost + d.expense); return { from: l[0].label, to: l.at(-1).label, revenue, out, profit: revenue - out } })
charts.money = (el, w) => {
  const l = weeks(), H = 216, L = 40, B = 34, T = 12, top = Math.ceil(Math.max(...l.map((d) => d.revenue)) / 2e7) * 2e7, gap = (w - L) / 8, x = (i) => w - gap * (i + .5), y = (v) => T + (H - T - B) * (1 - v / top), bw = Math.min(20, gap * .3)
  el.innerHTML = `<svg height="${H}" viewBox="0 0 ${w} ${H}" role="img" aria-label="درآمد و هزینه در هشت هفته">${[0, .5, 1].map((k) => `<path d="M${L} ${y(top * k)}H${w}" stroke="#ece4e4"/><text x="${L - 8}" y="${y(top * k) + 4}" text-anchor="end">${mil(top * k)}</text>`).join('')}<g class="cur" opacity="0"><rect x="${-gap / 2 + 2}" width="${gap - 4}" y="${T}" height="${H - B - T}" fill="#94475a" fill-opacity=".06" rx="8"/></g>
  ${l.map((d, i) => `<path d="M${x(i) + 1.500} ${y(0)}V${y(d.revenue) + 4}q0-4 4-4h${bw - 8}q4 0 4 4V${y(0)}z" fill="#94475a"/><path d="M${x(i) - bw - 1.500} ${y(0)}V${y(d.out) + 4}q0-4 4-4h${bw - 8}q4 0 4 4V${y(0)}z" fill="#dfb07a"/>${w < 460 && i % 2 === 0 ? '' : `<text x="${x(i)}" y="${H - 12}" text-anchor="middle">${i === 7 ? 'این هفته' : fd(d.from)}</text>`}`).join('')}</svg>`
  hover(el, w, 8, x, (i) => `<b>${fd(l[i].from)} تا ${fd(l[i].to)}</b><br>درآمد: ${fa(l[i].revenue)}<br>هزینه: ${fa(l[i].out)}<br>سود: <b>${fa(l[i].profit)}</b>`)
}
// the area of each photo is the share of that category in 30 days of sales
const catPhoto = (name) => (D.best.find((p) => p.category === name) || P.find((p) => p.category === name))?.image
function mosaic(rows, h) { const all = sumOf(D.byCategory, (c) => c.revenue); let i = 0; return `<div class="mos" style="height:${h}px;grid-template-rows:${rows.map((n) => { const s = sumOf(D.byCategory.slice(i, i + n), (c) => c.revenue); i += n; return `minmax(0,${(s / all * 10).toFixed(3)}fr)` }).join(' ')}">${(i = 0, rows.map((n) => { const l = D.byCategory.slice(i, i + n); i += n; return `<div>${l.map((c) => `<a href="#products" class="${c.revenue / all < .07 ? 'tiny' : ''}" data-do="viewCat" data-v="${c.name}" style="flex:${(c.revenue / all * 100).toFixed(2)} 1 0" aria-label="${c.name}، ${pct(c.revenue / all)} فروش"><img src="${catPhoto(c.name)}" alt="" loading="lazy"><span title="${c.name}"><b>${pct(c.revenue / all)}</b> ${c.name}</span></a>`).join('')}</div>` }).join(''))}</div>` }
