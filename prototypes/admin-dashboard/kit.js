/* Shared building blocks. Every screen uses these, so tables, forms, drawers and dialogs look and behave the same. */
const SCREENS = {}
const head = (title, sub = '', actions = '') => `<div class="head"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="acts">${actions}</div></div>`
const card = (title, body, action = '', cls = '') => `<section class="card ${cls}">${title ? `<header><h2>${title}</h2>${action}</header>` : ''}${body}</section>`
const tag = (t, c) => `<span class="st ${c}">${t}</span>`
const btn = (t, attr = '', cls = '') => `<button type="button" class="btn ${cls}" ${attr}>${t}</button>`
const say = (t, label, cls = '') => btn(label, `data-toast="${t}"`, cls)
const inp = (v = '', a = '') => `<input ${a} class="field" value="${esc(v)}">`
const area = (v = '', a = '') => `<textarea class="field" rows="3" ${a}>${esc(v)}</textarea>`
const sel = (l, v = '', a = '') => `<select class="field" ${a}>${l.map((o) => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select>`
const fld = (label, ctl, hint = '', cls = '') => `<label class="f ${cls}"><span>${label}</span>${ctl}${hint ? `<small>${hint}</small>` : ''}</label>`
const tgl = (label, on, hint = '', a = '') => `<label class="tg"><input type="checkbox" role="switch" ${on ? 'checked' : ''} ${a}><i></i><span>${label}${hint ? `<small>${hint}</small>` : ''}</span></label>`
const thumb = (p, sub = '') => `<span class="prod"><img src="${IMG + p.image}" alt=""><span>${esc(p.name)}${sub ? `<small>${sub}</small>` : ''}</span></span>`
const stats = (l) => `<div class="card kpis k${l.length}">${l.map(([t, v, n = '', c = '']) => `<div><span>${t}</span><b>${v}</b><small class="${c}">${n}</small></div>`).join('')}</div>`
const note = (t, c = 'amber') => `<p class="note ${c}">${t}</p>`
const later = (v) => `<span class="later">نسخه ${v}</span>`
/* Tabs are links, so each tab has its own address */
const tabbar = (base, l, cur) => `<nav class="tabs links" aria-label="زیربخش‌ها">${l.map(([k, t, n]) => `<a href="#${base}${k ? '/' + k : ''}" ${k === cur ? 'aria-current="page"' : ''}>${t}${n != null ? `<small>${fa(n)}</small>` : ''}</a>`).join('')}</nav>`
const ranks = (l, unit) => `<ul class="rank">${l.map(([t, n]) => `<li><span>${t}</span><b>${money(n)} ${unit}</b><span class="bar"><i style="width:${(n / l[0][1]) * 100}%"></i></span></li>`).join('')}</ul>`

/* Data table: search, tabs, filters, sort, pages, selection. State survives re-render, per table id. */
const TS = {}
function table(host, c) {
  const s = (TS[c.id] ??= { q: '', tab: 'همه', f: {}, sort: null, dir: 1, page: 0, sel: new Set() })
  const el = typeof host === 'string' ? $(host) : host
  const val = (r, col) => (col.sort ? col.sort(r) : 0)
  let list = c.rows.filter((r) => (!c.tab || s.tab === 'همه' || c.tab.of(r) === s.tab) && (c.filters || []).every((f) => !s.f[f.t] || f.of(r) === s.f[f.t]) && (!s.q || en(c.search(r)).toLowerCase().includes(en(s.q).trim().toLowerCase())))
  if (s.sort != null) list = [...list].sort((a, b) => { const x = val(a, c.cols[s.sort]), y = val(b, c.cols[s.sort]); return (x > y ? 1 : x < y ? -1 : 0) * s.dir })
  const PS = c.size || 8, pages = Math.max(1, Math.ceil(list.length / PS)); s.page = Math.min(s.page, pages - 1)
  const rows = list.slice(s.page * PS, s.page * PS + PS), id = (r) => c.rows.indexOf(r)
  const act = document.activeElement, pos = act?.dataset?.tq === c.id ? act.selectionStart : null
  el.innerHTML = `${c.tab ? `<div class="tabs" role="tablist">${['همه', ...c.tab.list].map((t) => `<button role="tab" aria-selected="${s.tab === t}" data-tt="${t}">${t}<small>${fa(t === 'همه' ? c.rows.length : c.rows.filter((r) => c.tab.of(r) === t).length)}</small></button>`).join('')}</div>` : ''}
    ${c.search || c.filters || c.tools ? '<div class="tools">' : '<div hidden>'}${c.search ? `<input class="field" data-tq="${c.id}" placeholder="${c.ph}" aria-label="${c.ph}" value="${esc(s.q)}">` : ''}${(c.filters || []).map((f) => `<select class="field" data-tf="${f.t}" aria-label="${f.t}"><option value="">${f.t}: همه</option>${f.list.map((o) => `<option ${s.f[f.t] === o ? 'selected' : ''}>${o}</option>`).join('')}</select>`).join('')}<span class="sp"></span>${c.tools || ''}</div>
    ${s.sel.size ? `<div class="bulk"><b>${fa(s.sel.size)} مورد انتخاب شده</b>${(c.bulk || []).map((b) => say(`${b}: در نمونه ذخیره نمی‌شود.`, b, 'sm')).join('')}<button class="btn sm" data-clr>لغو انتخاب</button></div>` : ''}
    ${rows.length ? `<div class="tw"><table><thead><tr>${c.bulk ? `<th><input type="checkbox" data-all aria-label="انتخاب همه‌ی این صفحه" ${rows.every((r) => s.sel.has(id(r))) ? 'checked' : ''}></th>` : ''}${c.cols.map((k, i) => `<th class="${k.low ? 'low' : ''}" ${k.sort ? `aria-sort="${s.sort === i ? (s.dir > 0 ? 'ascending' : 'descending') : 'none'}"` : ''}>${k.sort ? `<button data-ts="${i}">${k.t}${s.sort === i ? (s.dir > 0 ? ' ▲' : ' ▼') : ''}</button>` : k.t}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr data-row="${id(r)}" class="${c.open ? 'click' : ''} ${s.sel.has(id(r)) ? 'sel' : ''}">${c.bulk ? `<td><input type="checkbox" data-pick="${id(r)}" aria-label="انتخاب ردیف" ${s.sel.has(id(r)) ? 'checked' : ''}></td>` : ''}${c.cols.map((k, i) => `<td class="${k.low ? 'low' : ''}">${c.open && !i ? `<button class="link">${k.f(r)}</button>` : k.f(r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : `<div class="blank"><b>${c.rows.length ? 'موردی با این شرایط پیدا نشد' : c.empty || 'هنوز چیزی ثبت نشده است'}</b><p>${c.rows.length ? 'عبارت جستجو یا فیلترها را تغییر دهید.' : ''}</p>${c.rows.length ? '<button class="btn" data-reset>پاک کردن فیلترها</button>' : ''}</div>`}
    <div class="pager"><span>${fa(list.length)} مورد</span><div><button class="btn sm" data-pg="-1" ${s.page ? '' : 'disabled'}>قبلی</button><span>${fa(s.page + 1)} از ${fa(pages)}</span><button class="btn sm" data-pg="1" ${s.page < pages - 1 ? '' : 'disabled'}>بعدی</button></div></div>`
  const again = () => table(el, c), on = (q, ev, f) => $$(q, el).forEach((x) => x.addEventListener(ev, (e) => f(x, e)))
  const q = $('[data-tq]', el); if (q) { q.oninput = () => { s.q = q.value; s.page = 0; again() }; if (pos !== null) { q.focus(); q.setSelectionRange(pos, pos) } }
  on('[data-tt]', 'click', (x) => { s.tab = x.dataset.tt; s.page = 0; again() })
  on('[data-tf]', 'change', (x) => { s.f[x.dataset.tf] = x.value; s.page = 0; again() })
  on('[data-ts]', 'click', (x) => { const i = +x.dataset.ts; s.dir = s.sort === i ? -s.dir : 1; s.sort = i; again() })
  on('[data-pg]', 'click', (x) => { s.page += +x.dataset.pg; again() })
  on('[data-pick]', 'change', (x) => { const i = +x.dataset.pick; x.checked ? s.sel.add(i) : s.sel.delete(i); again() })
  on('[data-all]', 'change', (x) => { rows.forEach((r) => (x.checked ? s.sel.add(id(r)) : s.sel.delete(id(r)))); again() })
  on('[data-clr]', 'click', () => { s.sel.clear(); again() })
  on('[data-reset]', 'click', () => { Object.assign(s, { q: '', tab: 'همه', f: {} }); again() })
  if (c.open) on('tr[data-row]', 'click', (x, e) => { if (!e.target.matches('input') && !e.target.closest('[data-toast],[data-act]')) c.open(c.rows[+x.dataset.row]) })
  c.after?.(el, again)
}

/* Drawer: look at or edit one record without losing the list */
function drawer(title, badgeHtml, body, foot = '') {
  back = back || document.activeElement
  $('#drawer').innerHTML = `<header><div><h2 id="dTitle">${title}</h2>${badgeHtml}</div><button class="icon" id="dx" aria-label="بستن">${ic('close')}</button></header><div class="body">${body}</div>${foot ? `<footer>${foot}</footer>` : ''}`
  $('#drawer').hidden = $('#dScrim').hidden = false; $('#dx').focus(); $('#dx').onclick = closeDrawer
}
/* Dialog: confirm, or at most three fields. `ok` returns an error message to keep it open. */
function modal(title, body, okLabel, ok, danger) {
  const prev = document.activeElement, m = document.createElement('div')
  m.className = 'modal'; m.innerHTML = `<form role="dialog" aria-modal="true" aria-label="${title}"><h2>${title}</h2><div>${body}</div><p class="err" role="alert"></p><footer><button class="btn primary ${danger ? 'danger' : ''}">${okLabel}</button><button type="button" class="btn" data-no>انصراف</button></footer></form>`
  const shut = () => { m.remove(); removeEventListener('keydown', key, true); prev?.focus?.() }
  const key = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); shut() }
    if (e.key === 'Tab') { const f = $$('button,input,select,textarea', m), a = f[0], z = f.at(-1); if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() } }
  }
  m.onclick = (e) => { if (e.target === m || e.target.closest('[data-no]')) shut() }
  $('form', m).onsubmit = (e) => { e.preventDefault(); const bad = ok?.(m); if (bad) { $('.err', m).textContent = bad; return } shut() }
  document.body.append(m); addEventListener('keydown', key, true); $('input,select,textarea,button', m).focus()
}
/* Unsaved-changes bar for any form marked data-form */
function watchForm() {
  const f = $('[data-form]'); if (!f) return
  let n = 0; const bar = document.createElement('div'); bar.className = 'savebar'; bar.hidden = true
  bar.innerHTML = `<span style="flex:1">تغییرات ذخیره نشده است</span><button class="btn" data-undo>بازگرداندن</button><button class="btn primary" data-save>ذخیره</button>`
  f.after(bar); f.addEventListener('input', () => { n++; bar.hidden = false })
  $('[data-undo]', bar).onclick = () => route(true); $('[data-save]', bar).onclick = () => { bar.hidden = true; toast('در نسخه‌ی واقعی ذخیره و در تاریخچه ثبت می‌شود. این‌جا فقط نمونه است.') }
}
