/* Screens that Phase 3 needs and the first prototype did not have: basic data and stocktaking. Same building blocks, same look. */
const BRANDS = [['فسقلی', 27, 'پیش‌فرض کالای تازه'], ['برند نمونه ۱', 5, 'جدول سایز خودش را دارد'], ['برند نمونه ۲', 3, '']]
const COLORS = [...new Map(P.flatMap((p) => p.colors).map((c) => [c.name.replace(/\s*\(.*\)/, ''), c.swatch]))].map(([n, h], i) => [n, h, ['کرم و شیری', 'قهوه‌ای', 'صورتی', 'سبز'][i % 4], 1 + ((i * 3) % 9)])
const SYS = [
  ['سنی', 'سن', 'همه‌ی برندها', [['۰ تا ۳ ماه', '۰ تا ۳', '۵۰ تا ۶۰'], ['۳ تا ۶ ماه', '۳ تا ۶', '۶۰ تا ۶۸'], ['۶ تا ۹ ماه', '۶ تا ۹', '۶۸ تا ۷۴'], ['۹ تا ۱۲ ماه', '۹ تا ۱۲', '۷۴ تا ۸۰'], ['۱۲ تا ۱۸ ماه', '۱۲ تا ۱۸', '۸۰ تا ۸۶']]],
  ['قد (سانتی‌متر)', 'قد', 'همه‌ی برندها', [['۵۶', '۱ تا ۲', '۵۱ تا ۵۶'], ['۶۲', '۲ تا ۴', '۵۷ تا ۶۲'], ['۶۸', '۴ تا ۶', '۶۳ تا ۶۸'], ['۷۴', '۶ تا ۹', '۶۹ تا ۷۴']]],
  ['عددی', 'عدد', 'همه‌ی برندها', [['۳۰', '۰ تا ۳', ''], ['۳۵', '۳ تا ۶', ''], ['۴۰', '۶ تا ۱۲', ''], ['۴۵', '۱۲ تا ۱۸', ''], ['۵۰', '۱۸ تا ۳۶', '']]],
  ['متنی', 'متن', 'همه‌ی برندها', [['S', '', ''], ['M', '', ''], ['L', '', '']]],
  ['آزاد', 'آزاد', 'همه‌ی برندها', [['تک‌سایز', '', '']]],
  ['سایز برند نمونه ۱', 'متن', 'فقط برند نمونه ۱', [['1M', '۰ تا ۱', 'تا ۵۶'], ['3M', '۱ تا ۳', '۵۶ تا ۶۲'], ['6M', '۳ تا ۶', '۶۲ تا ۶۸']]],
]
const ATTR = [['جنسیت', ['دخترانه', 'پسرانه', 'یونی‌سکس']], ['جنس پارچه', ['پنبه', 'وافل', 'کتان', 'پشم مرینوس']], ['فصل', ['بهار و تابستان', 'پاییز و زمستان', 'همه‌ی فصل‌ها']], ['مناسبت', ['روزمره', 'مهمانی', 'هدیه']]]
SCREENS.basics = (sub = '') => {
  const bar = tabbar('basics', [['', 'برندها', BRANDS.length], ['colors', 'رنگ‌ها', COLORS.length], ['sizes', 'سایزها', SYS.length], ['attrs', 'ویژگی‌ها', ATTR.length]], sub)
  const title = { '': 'برند تازه', colors: 'رنگ تازه', sizes: 'نظام سایز تازه', attrs: 'مقدار تازه' }[sub]
  $('#view').innerHTML = head('برند، رنگ و سایز', 'فهرست‌هایی که هنگام ثبت کالا از آن‌ها انتخاب می‌کنید', btn(title, 'id="nb"', 'primary')) + `<section class="card">${bar}<div id="t"></div></section>`
  const save = say('در نمونه ذخیره نمی‌شود.', 'ذخیره', 'primary')
  const brand = (r = ['', 0, '']) => drawer(r[0] || title, '', `<div class="form one">${fld('نام', inp(r[0]))}${fld('نشانی صفحه', inp('', 'dir="ltr"'), 'حروف کوچک انگلیسی')}${tgl('قابل انتخاب برای کالای تازه', true)}</div>`, save)
  const color = (r = ['', '#C8946A', '', 0]) => drawer(r[0] || title, '', `<div class="form one">${fld('نام رنگ', inp(r[0]))}${fld('کد کوتاه', inp('', 'dir="ltr" maxlength="6"'), 'در کد کالا می‌آید، مانند CRM')}${fld('نمونه رنگ', `<input type="color" value="${r[1]}" aria-label="نمونه رنگ">`)}${fld('گروه رنگ', sel(['کرم و شیری', 'قهوه‌ای', 'صورتی', 'سبز', 'آبی', 'سفید', 'مشکی'], r[2]), 'مشتری در فیلتر، گروه را می‌بیند')}</div>`, save)
  $('#nb').onclick = () => (sub === 'colors' ? color() : sub ? toast('در نسخه‌ی واقعی یک ردیف تازه باز می‌شود.') : brand())
  if (!sub) return table('#t', { id: 'brd', rows: BRANDS, cols: [{ t: 'برند', f: (r) => r[0] }, { t: 'کالا', f: (r) => fa(r[1]) }, { t: 'یادداشت', f: (r) => r[2] || '', low: 1 }], open: brand })
  if (sub === 'colors') return table('#t', { id: 'clr', rows: COLORS, search: (r) => r[0], ph: 'نام رنگ', cols: [{ t: 'رنگ', f: (r) => `<i class="sw" style="background:${r[1]}"></i> ${esc(r[0])}` }, { t: 'گروه', f: (r) => r[2] }, { t: 'کالا', f: (r) => fa(r[3]), low: 1 }], open: color })
  if (sub === 'attrs') { $('#t').innerHTML = ATTR.map(([t, l]) => `<div class="pad"><h3>${t}</h3><p>${l.map((x) => tag(x, 'wait')).join(' ')}</p></div>`).join('') + note('هر مقدار، یک فیلتر در فروشگاه است. مقداری که کالا دارد حذف نمی‌شود؛ فقط از انتخاب‌های تازه پنهان می‌شود.'); return }
  $('#t').innerHTML = SYS.map(([n, k, b, l], x) => `<div class="pad"><h3>${n} <small class="mut">نوع: ${k}، ${b}</small></h3><div class="tw"><table class="edit"><thead><tr><th>ترتیب</th><th>سایز</th><th>سن (ماه)</th><th>قد کودک</th></tr></thead><tbody>${l.map((r, i) => `<tr><td><button class="btn sm" data-toast="ترتیب در نمونه ذخیره نمی‌شود." aria-label="بالا بردن ${r[0]}" ${i ? '' : 'disabled'}>▲</button></td>${r.map((v, j) => `<td>${inp(v, `aria-label="${['سایز', 'سن', 'قد'][j]} ردیف ${fa(i + 1)} از ${n}" ${/[A-Z]/.test(v) ? 'dir="ltr"' : ''}`)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`).join('') + note('سن و قد اختیاری است. اگر پر باشد، فیلتر سن فروشگاه کالا را پیدا می‌کند، با هر نوع سایزی که داشته باشد.')
}

/* Stocktaking: one open count at a time. A line that moved after it was counted is not applied without a look. */
const CNT = G.slice(0, 6).flatMap((g, i) => g.p.sizeOptions.slice(0, 2).map((s, k) => ({ g, s, sys: g.stock[k], n: i === 5 ? null : g.stock[k] + (i === 1 && !k ? -2 : i === 3 && k ? 1 : 0), moved: i === 2 && !k })))
SCREENS.stocktake = () => {
  const left = CNT.filter((r) => r.n === null).length, dif = CNT.filter((r) => r.n !== null && r.n !== r.sys), mv = CNT.filter((r) => r.moved).length
  $('#view').innerHTML = head('انبارگردانی', 'شمارش باز، دسته‌ی سرهمی و رامپر، شروع ۵ دی', `${say('فهرست شمارش با اکسل در نسخه‌ی واقعی ساخته می‌شود.', 'دانلود فهرست')}${say('فایل شمرده‌شده در نسخه‌ی واقعی خوانده می‌شود.', 'ورود از اکسل')}${btn('پایان و ثبت', 'id="end"', 'primary')}`) +
    stats([['همه‌ی ردیف‌ها', fa(CNT.length)], ['شمرده‌نشده', fa(left)], ['اختلاف', fa(dif.length), 'با ثبت، در گردش انبار می‌آید', dif.length ? 'down' : ''], ['نیاز به شمارش دوباره', fa(mv), 'پس از شمارش گردش داشته', mv ? 'down' : '']]) + '<section class="card" id="t"></section>'
  table('#t', { id: 'cnt', rows: CNT, search: (r) => r.g.p.name + r.g.sku, ph: 'نام، کد یا بارکد', tab: { list: ['شمرده‌نشده', 'اختلاف', 'برابر', 'شمارش دوباره'], of: (r) => (r.moved ? 'شمارش دوباره' : r.n === null ? 'شمرده‌نشده' : r.n === r.sys ? 'برابر' : 'اختلاف') },
    cols: [{ t: 'کالا', f: (r) => thumb(r.g.p, `<span class="ltr">${r.g.sku}</span>`) }, { t: 'سایز', f: (r) => r.s }, { t: 'در سیستم', f: (r) => fa(r.sys), low: 1 }, { t: 'شمارش', f: (r) => `<input class="field num-in" inputmode="numeric" data-c="${CNT.indexOf(r)}" aria-label="شمارش ${esc(r.g.p.name)}، ${r.s}" value="${r.n === null ? '' : fa(r.n)}">` }, { t: 'اختلاف', f: (r) => (r.moved ? tag('گردش داشته', 'work') : r.n === null ? '' : r.n === r.sys ? 'ندارد' : `<b class="${r.n > r.sys ? 'up' : 'down'}"><span class="ltr">${r.n > r.sys ? '+' : '−'}${fa(Math.abs(r.n - r.sys))}</span></b>`) }],
    after: (el) => $$('[data-c]', el).forEach((x) => (x.onchange = () => { const n = parseInt(en(x.value), 10), r = CNT[x.dataset.c]; if (!(n >= 0)) return toast('یک عدد معتبر وارد کنید.'); r.n = n; r.moved = false; SCREENS.stocktake() })) })
  $('#end').onclick = () => modal('ثبت انبارگردانی', `<p>${fa(dif.length)} اختلاف در گردش انبار با علت «شمارش» ثبت می‌شود.</p><ul class="dots"><li>${fa(left)} ردیف شمرده‌نشده تغییر نمی‌کند.</li><li>${fa(mv)} ردیف پس از شمارش گردش داشته است و باید دوباره شمرده شود.</li></ul>`, 'ثبت', () => (mv ? 'اول ردیف‌های «شمارش دوباره» را بشمارید.' : (toast('انبارگردانی ثبت شد (نمونه).'), '')))
}
