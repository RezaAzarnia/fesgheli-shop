// Two chart forms: a calm line (time runs right to left, like the text) and quiet bars. Both are read by hover, arrow keys and a table.
{
  const { fa, fd, $, esc } = A
  const nice = (m) => { const p = 10 ** Math.floor(Math.log10(m || 1)), s = [1, 1.5, 2, 3, 4, 5, 7.5, 10].find((x) => x * p >= m); return s * p }
  const curve = (p) => { // monotone cubic: smooth, never over the real points
    const n = p.length; if (n < 3) return p.map((q, i) => `${i ? 'L' : 'M'}${q[0]},${q[1]}`).join('')
    const d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0])), m = p.map((_, i) => i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]))
    return p.map((q, i) => { if (!i) return `M${q[0]},${q[1]}`; const a = p[i - 1], h = (q[0] - a[0]) / 3; return `C${(a[0] + h).toFixed(1)},${(a[1] + m[i - 1] * h).toFixed(1)} ${(q[0] - h).toFixed(1)},${(q[1] - m[i] * h).toFixed(1)} ${q[0]},${q[1]}` }).join('')
  }
  const short = (v) => v >= 1e6 ? `${fa(+(v / 1e6).toFixed(1))} میلیون` : fa(Math.round(v))
  // o: {labels, series: [{name, values, color, dash, from}], fmt, h, label}. `from`: the index where the accent starts; earlier points are grey.
  A.line = (el, o) => {
    const W = Math.max(280, el.clientWidth), H = o.h ?? 250, L = 66, R = 10, T = 14, B = 30, n = o.labels.length, max = nice(Math.max(...o.series.flatMap((s) => s.values))), x = (i) => +(W - R - i * (W - L - R) / Math.max(1, n - 1)).toFixed(1), y = (v) => +(T + (H - T - B) * (1 - v / max)).toFixed(1)
    const ticks = [0, max / 2, max], k = Math.ceil(n / (W < 480 ? 4 : 7)), marks = o.labels.map((_, i) => i).filter((i) => (n - 1 - i) % k === 0 && (n - 1 - i === 0 || i > 0))
    const body = o.series.map((s, si) => { const p = s.values.map((v, i) => [x(i), y(v)]), f = s.from ?? 0, now = p.slice(f), old = p.slice(0, f + 1), c = s.color ?? '#9b513d'
      return `${f ? `<path d="${curve(old)}" fill="none" stroke="#b9afaa" stroke-width="1.5"/>` : ''}${si === 0 && !s.flat ? `<path d="${curve(now)}L${x(n - 1)},${y(0)}L${x(f)},${y(0)}Z" fill="url(#wash)"/>` : ''}<path d="${curve(now)}" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"${s.dash ? ' stroke-dasharray="1 5"' : ''}/><circle cx="${x(n - 1)}" cy="${y(s.values[n - 1])}" r="3.5" fill="${c}" stroke="#fff" stroke-width="2"/>` }).join('')
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" tabindex="0" aria-label="${esc(o.label)}. زمان از راست به چپ می‌گذرد. با کلیدهای جهت، روزها را بخوانید."><defs><linearGradient id="wash" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9b513d" stop-opacity=".13"/><stop offset="1" stop-color="#9b513d" stop-opacity="0"/></linearGradient></defs>${ticks.map((t) => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="${t ? '#f0ecea' : '#d9d3d0'}"/><text x="${L - 10}" y="${y(t) + 4}" class="ax" text-anchor="start" direction="rtl">${t ? short(t) : '۰'}</text>`).join('')}${marks.map((i) => `<text x="${x(i)}" y="${H - 8}" class="ax" direction="rtl" text-anchor="${i === n - 1 ? 'end' : i === 0 ? 'start' : 'middle'}">${i === n - 1 && o.today !== false ? 'امروز' : fd(o.labels[i])}</text>`).join('')}${body}<g class="cur" hidden><line y1="${T}" y2="${H - B}" stroke="#9b513d" stroke-width="1"/>${o.series.map((s) => `<circle r="4" fill="${s.color ?? '#9b513d'}" stroke="#fff" stroke-width="2"/>`).join('')}</g></svg><div class="tip" hidden></div>`
    const svg = $('svg', el), cur = $('.cur', el), tip = $('.tip', el); let at = n - 1
    const show = (i) => { at = Math.max(0, Math.min(n - 1, i)); cur.removeAttribute('hidden'); cur.style.display = ''; $('line', cur).setAttribute('x1', x(at)); $('line', cur).setAttribute('x2', x(at)); cur.querySelectorAll('circle').forEach((c, s) => { c.setAttribute('cx', x(at)); c.setAttribute('cy', y(o.series[s].values[at])) }); tip.hidden = false; tip.innerHTML = `<b>${fd(o.labels[at])}</b>${o.series.map((s) => `<span>${o.series.length > 1 ? s.name + ' ' : ''}${o.fmt(s.values[at])}</span>`).join('')}${o.extra ? `<span class="dim">${o.extra(at)}</span>` : ''}`; const w = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(W - w, x(at) + (x(at) > W / 2 ? -w - 12 : 12))) + 'px' }
    const hide = () => { cur.style.display = 'none'; tip.hidden = true }; hide()
    svg.onpointermove = (e) => { const r = svg.getBoundingClientRect(); show(Math.round((W - R - (e.clientX - r.left)) / ((W - L - R) / Math.max(1, n - 1)))) }; svg.onpointerleave = hide; svg.onblur = hide
    svg.onkeydown = (e) => { if (e.key === 'ArrowLeft') show(tip.hidden ? n - 1 : at + 1); else if (e.key === 'ArrowRight') show(tip.hidden ? n - 1 : at - 1); else return; e.preventDefault() }
  }
  // Thin horizontal bars inside a table cell; they grow from the right.
  A.meter = (v, max, cls = '') => `<span class="meter ${cls}"><i style="width:${max ? Math.max(1, v / max * 100).toFixed(1) : 0}%"></i></span>`
}
