// Users and access, shop settings (design level, later phase)
(() => {
  const { D, ic, btn, fa, act, e, $, $$ } = B
  B.digits = (t) => String(t).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/\D/g, '')
  const AREA = ['محصولات', 'انبار', 'سفارش‌ها', 'قیمت خرید', 'مالی', 'کاربران'], LV = ['بسته', 'دیدن', 'تغییر']
  const ACC = { 'مالک': [2, 2, 2, 2, 2, 2], 'انبار': [1, 2, 1, 0, 0, 0], 'محصولات': [2, 1, 0, 0, 0, 0], 'پشتیبانی': [1, 1, 2, 0, 0, 0], 'مالی': [1, 1, 1, 2, 2, 0] }
  B.page('staff', {
    title: 'کاربران و دسترسی', icon: 'key', group: 'shop', words: 'همکار نقش اجازه',
    html: () => `${B.head('کاربران و دسترسی', btn('دعوت همکار', 'invite', { k: 'p', i: 'plus' }), { text: 'هر کس فقط بخش‌هایی را می‌بیند که برایش باز کرده‌اید. روی هر خانه بزنید تا عوض شود.' })}<div class="card flat"><table class="tb acc"><thead><tr><th>همکار</th>${AREA.map((a) => `<th>${a}</th>`).join('')}</tr></thead><tbody>${D.staff.map((s, i) => `<tr><th scope="row"><span class="row"><span class="me m${i % 3}">${s.name[0]}</span><span><b>${s.name}</b><small class="mu">نقش: ${s.role}</small></span></span></th>${ACC[s.role].map((v, k) => `<td><button type="button" class="lvb l${v}" data-do="acc:${s.role}:${k}" ${s.role === 'مالک' ? 'disabled' : ''} aria-label="${s.name}، ${AREA[k]}: ${LV[v]}"><em>${AREA[k]}</em>${ic(['lock', 'eye', 'edit'][v], 15)}${LV[v]}</button></td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="note" style="margin-top:14px">${ic('lock')}<span>دسترسی مالک همیشه کامل می‌ماند. تغییر دسترسی در سابقه‌ی امنیتی ثبت می‌شود.</span></p>`,
  })
  act.acc = (d) => { const [r, k] = d.split(':'); ACC[r][k] = (ACC[r][k] + 1) % 3; B.redraw(); $$('[data-do]').find((x) => x.dataset.do === 'acc:' + d)?.focus({ preventScroll: true }) }
  act.invite = () => B.form('دعوت همکار', B.inp('نام', 'x1') + B.inp('شماره‌ی موبایل', 'x2', '', 'dir="ltr" inputmode="tel" placeholder="09…"') + `<label class="fld"><span>نقش</span><select class="inp" id="x3">${Object.keys(ACC).slice(1).map((r) => `<option>${r}</option>`).join('')}</select></label>`, 'invsave', { yes: 'فرستادن دعوت' })
  act.invsave = () => { const n = $('#x1').value.trim(); if (!n) return B.bad('نام همکار را بنویسید.', '#x1'); if (!/^09\d{9}$/.test(B.digits($('#x2').value))) return B.bad('شماره‌ی موبایل باید ۱۱ رقم باشد و با ۰۹ شروع شود.', '#x2'); D.staff.push({ name: e(n), role: $('#x3').value }); B.close(); B.redraw(); B.toast('همکار اضافه شد؛ در این نمونه پیامکی فرستاده نمی‌شود') }

  const SEC = [['shop', 'shop', 'فروشگاه'], ['ship', 'truck', 'ارسال'], ['order', 'bag', 'سفارش'], ['msg', 'bell', 'پیام‌ها']]
  const tog = (t, d, on, x = '') => `<label class="setrow"><span class="grow"><b>${t}</b><small class="mu">${d}</small></span><input type="checkbox" class="tog" data-ch="dirty" ${on ? 'checked' : ''} ${x}></label>`
  const val = (t, d, v) => `<label class="setrow"><span class="grow"><b>${t}</b><small class="mu">${d}</small></span><input class="inp" data-in="dirty" value="${v}"></label>`
  B.page('settings', {
    title: 'تنظیمات فروشگاه', icon: 'gear', group: 'shop', words: 'تنظیم ارسال پیام',
    html: () => `${B.head('تنظیمات فروشگاه')}<div class="sets"><nav class="glass setnav" aria-label="بخش‌های تنظیمات">${SEC.map(([k, i, t]) => `<button type="button" data-do="setsec:${k}">${ic(i)}${t}</button>`).join('')}</nav><div class="card setc">
      <section id="set-shop"><h2>فروشگاه</h2>${val('نام فروشگاه', 'بالای سایت و روی فاکتور', 'فسقلی')}${tog('فروشگاه باز است', 'اگر خاموش شود، مشتری کالاها را می‌بیند ولی نمی‌تواند بخرد.', true)}</section>
      <section id="set-ship"><h2>ارسال</h2>${val('هزینه‌ی ارسال (تومان)', 'برای هر سفارش', fa(65000))}${val('ارسال رایگان از (تومان)', 'جمع کالاهای سفارش', fa(1000000))}</section>
      <section id="set-order"><h2>سفارش</h2>${val('هشدار موجودی کم', 'وقتی موجودی محصول به این عدد برسد', fa(8))}${tog('فروش بیشتر از موجودی', 'همیشه بسته است تا سفارشی بی‌کالا نماند.', false, 'disabled')}</section>
      <section id="set-msg"><h2>پیام‌ها</h2>${tog('پیامک ارسال سفارش', 'کد رهگیری برای مشتری فرستاده می‌شود.', true)}${tog('خبر موجود شدن کالا', 'به کسانی که منتظر کالا هستند.', false)}</section></div></div>
      <div class="tool glass xfoot" id="savebar" hidden><span class="grow"><b>تغییرها هنوز ذخیره نشده است.</b></span>${btn('برگرداندن', 'setundo', { k: 't' })}${btn('ذخیره‌ی تغییرها', 'setsave', { k: 'p' })}</div>`,
  })
  act.setsec = (k) => $('#set-' + k).scrollIntoView({ block: 'center' })
  act.dirty = () => { $('#savebar').hidden = false }; act.setundo = () => B.redraw(); act.setsave = () => { $('#savebar').hidden = true; B.toast('تنظیمات ذخیره شد') }
})()
