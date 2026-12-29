// Charts in plain SVG. Time runs from right to left. Colours were checked for colour-blind readers: terracotta #b2583f, teal #0a9a8c, honey #c98412, blue #5b6fcb.
(() => {
  const { $, $$, fa, dg, mil, e } = B, seen = new Map()
  const nice = (m) => { const p = 10 ** Math.floor(Math.log10(m || 1)); return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((k) => k * p).find((k) => k >= m) }
  const steps = (m) => ({ 1: 2, 1.5: 3, 2: 4, 3: 3, 4: 4, 5: 5, 6: 3, 8: 4, 10: 5 })[+(m / 10 ** Math.floor(Math.log10(m))).toFixed(1)] ?? 4
  const axis = (W, H, top, max, n = steps(max)) => Array.from({ length: n + 1 }, (_, i) => { const y = H - (H - top) * i / n; return `<line x1="0" x2="${W}" y1="${y}" y2="${y}" stroke="#ece6e6"/>${i ? `<text x="${W}" y="${y - 5}" class="ax" text-anchor="start">${mil(max * i / n)}</text>` : ''}` }).join('')
  const path = (p) => p.map(([x, y], i) => { if (!i) return `M${x},${y}`; const [a, b] = p[i - 1], m = (a + x) / 2; return `C${m},${b} ${m},${y} ${x},${y}` }).join('')
  let tip
  const show = (html, x, y) => { if (!tip?.isConnected) { tip = document.createElement('div'); tip.className = 'tip glass'; $('#layers').append(tip) } tip.innerHTML = html; const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.min(Math.max(8, x - w / 2), innerWidth - w - 8) + 'px'; tip.style.top = (y - h - 14 < 8 ? y + 20 : y - h - 14) + 'px' }
  const hide = () => tip?.remove()
  addEventListener('scroll', hide, true)
  const key = (c, t, v) => `<div class="r" style="--c:${c}"><i></i><b class="n">${v}</b><span>${t}</span></div>`

  // rows [{label, revenue, orders}], prev the same length: this period over the one before it
  const area = (el, { rows, prev }) => {
    const W = el.clientWidth, H = el.clientHeight - 26, top = 22, n = rows.length, max = nice(Math.max(...rows.map((r) => r.revenue), ...(prev ?? []).map((r) => r.revenue))), pad = 8, right = W - 34
    const X = (i) => right - (right - pad) * i / (n - 1), Y = (v) => H - (H - top) * v / max, pts = rows.map((r, i) => [X(i), Y(r.revenue)]), line = path(pts), every = Math.ceil(n / Math.max(3, Math.floor(W / 95)))
    const best = rows.indexOf(rows.reduce((a, r) => r.revenue > a.revenue ? r : a))
    el.innerHTML = `<svg width="${W}" height="${H + 26}" role="img" tabindex="0" aria-label="${e(`روند فروش ${fa(n)} روز. بیشترین: ${mil(rows[best].revenue)} میلیون تومان در ${dg(rows[best].label)}. با کلیدهای چپ و راست روزها را ببینید.`)}">
      <defs><linearGradient id="wash" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9775a" stop-opacity=".34"/><stop offset=".55" stop-color="#e9a88f" stop-opacity=".12"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
      ${axis(W, H, top, max)}${prev ? `<path d="${path(prev.map((r, i) => [X(i), Y(r.revenue)]))}" fill="none" stroke="#c9bcbf" stroke-width="2" stroke-linecap="round"/>` : ''}
      <path d="${line}L${X(n - 1)},${H}L${X(0)},${H}Z" fill="url(#wash)"/><path d="${line}" class="${el.dataset.drawn ? '' : 'draw'}" fill="none" stroke="#b2583f" stroke-width="2.4" stroke-linecap="round" pathLength="1"/>
      ${rows.map((r, i) => i % every === 0 && (i < n - every * .6) || i === n - 1 ? `<text x="${X(i)}" y="${H + 19}" class="ax" text-anchor="${i === n - 1 ? 'end' : 'middle'}">${i === n - 1 && r.back === 0 ? 'امروز' : dg(r.label)}</text>` : '').join('')}
      <circle cx="${X(best)}" cy="${Y(rows[best].revenue)}" r="4.5" fill="#b2583f" stroke="#fff" stroke-width="2"/>
      <g class="cur" hidden><line y1="${top - 6}" y2="${H}" stroke="#7b6a70" stroke-width="1"/><circle r="6" fill="#b2583f" stroke="#fff" stroke-width="2.5"/></g></svg>`
    el.dataset.drawn = 1
    const svg = $('svg', el), cur = $('.cur', el); let at = n - 1
    const pick = (i) => { at = Math.min(n - 1, Math.max(0, i)); const r = rows[at], b = svg.getBoundingClientRect(); cur.removeAttribute('hidden'); cur.style.display = ''; $('line', cur).setAttribute('x1', X(at)); $('line', cur).setAttribute('x2', X(at)); $('circle', cur).setAttribute('cx', X(at)); $('circle', cur).setAttribute('cy', Y(r.revenue)); show(`<div class="mu">${dg(r.label)}، ${fa(r.orders)} سفارش</div>${key('#b2583f', 'فروش', B.money(r.revenue))}${prev ? key('#c9bcbf', dg(prev[at].label), B.money(prev[at].revenue)) : ''}`, b.left + X(at), b.top + Y(r.revenue)) }
    const out = () => { cur.style.display = 'none'; hide() }; cur.style.display = 'none'
    svg.onpointermove = (ev) => pick(Math.round((right - (ev.clientX - svg.getBoundingClientRect().left)) / ((right - pad) / (n - 1)))); svg.onpointerdown = svg.onpointermove
    svg.onpointerleave = out; svg.onblur = out; svg.onkeydown = (ev) => { if (ev.key === 'ArrowLeft') pick(at + 1); if (ev.key === 'ArrowRight') pick(at - 1) }
  }

  // Bars standing in groups: sets [{label, a, b, title}]. names [name a, name b]
  const pairs = (el, { sets, names, colors = ['#0a9a8c', '#c98412'], single }) => {
    const W = el.clientWidth, H = el.clientHeight - 26, top = 22, max = nice(Math.max(...sets.flatMap((s) => [s.a, s.b ?? 0]))), right = W - 36, slot = right / sets.length, bw = Math.min(20, slot * (single ? .5 : .3))
    const bar = (x, v, c) => { const h = Math.max(1, (H - top) * v / max), r = Math.min(4, h); return `<path d="M${x},${H}v${-(h - r)}q0,${-r} ${r},${-r}h${bw - 2 * r}q${r},0 ${r},${r}v${h - r}Z" fill="${c}"/>` }
    el.innerHTML = `<svg width="${W}" height="${H + 26}">${axis(W, H, top, max)}${sets.map((s, i) => { const cx = right - slot * (i + .5); return `<g class="hit" tabindex="0" role="img" data-i="${i}" aria-label="${e(`${s.title ?? s.label}: ${names[0]} ${mil(s.a)}${single ? '' : `، ${names[1]} ${mil(s.b)}`} میلیون تومان`)}"><rect x="${cx - slot / 2 + 1}" y="0" width="${slot - 2}" height="${H}" rx="10"/>${single ? bar(cx - bw / 2, s.a, colors[0]) : bar(cx + 1, s.a, colors[0]) + bar(cx - bw - 1, s.b, colors[1])}${sets.length <= 8 || i % Math.ceil(sets.length / 7) === 0 ? `<text x="${cx}" y="${H + 19}" class="ax" text-anchor="middle">${s.label}</text>` : ''}</g>` }).join('')}</svg>`
    $$('.hit', el).forEach((g) => { const s = sets[g.dataset.i], f = () => { const b = g.getBoundingClientRect(); show(`<div class="mu">${s.title ?? s.label}</div>${key(colors[0], names[0], B.money(s.a))}${single ? '' : key(colors[1], names[1], B.money(s.b))}`, b.left + b.width / 2, b.top + H * (1 - Math.max(s.a, s.b ?? 0) / max)) }; g.onpointerenter = f; g.onfocus = f; g.onpointerleave = hide; g.onblur = hide })
  }

  // One share of a whole, as an open ring that fills from right to left
  const ring = (x, { size = 168, w = 15, color = '#b2583f', track = '#f6ddd4', inner = '', name = '' } = {}) => { const r = (size - w) / 2, c = 2 * Math.PI * r, arc = .76; return `<div class="ring" style="width:${size}px;height:${size}px" role="img" aria-label="${e(name || B.pct(x))}"><svg width="${size}" height="${size}" style="transform:scaleX(-1) rotate(133deg)"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${track}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${c * arc} ${c}"/>${x > 0 ? `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${Math.max(.1, c * arc * Math.min(1, x))} ${c}"/>` : ''}</svg><div>${inner}</div></div>` }
  // Ranked bars with their number: list [{name, v, text, href}]
  const rank = (list, o = {}) => { const m = Math.max(...list.map((x) => x.v)); return `<ul class="rank">${list.map((x) => `<li><span class="cut">${x.name}</span><b class="n">${x.text}</b><div class="bar1" style="--c:${o.color ?? '#b2583f'}"><i style="width:${x.v / m * 100}%"></i></div></li>`).join('')}</ul>` }
  const legend = (l) => `<div class="legend">${l.map(([c, t, line]) => `<span><i class="${line ? 'l' : ''}" style="background:${c}"></i>${t}</span>`).join('')}</div>`
  // Draws now and again when the width changes; the page asks for it by id after it stands
  const ro = new ResizeObserver((l) => l.forEach((x) => { const s = seen.get(x.target); if (s && x.target.clientWidth && s.w !== x.target.clientWidth) { s.w = x.target.clientWidth; s.f(x.target, s.o) } }))
  const draw = (sel, f, o) => { const el = $(sel); if (!el) return; for (const k of seen.keys()) if (!k.isConnected) { ro.unobserve(k); seen.delete(k) } seen.set(el, { f, o, w: el.clientWidth }); f(el, o); ro.observe(el) }
  Object.assign(B, { chart: { area, pairs, ring, rank, legend, draw, hide } })
})()
