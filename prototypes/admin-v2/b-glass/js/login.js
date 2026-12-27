// Sign-in screen of the design prototype: two steps, nothing is sent or kept
(() => {
  const { D, btn, fa, act, e, $, $$, digits } = B
  let step = 0, tel = ''
  const one = () => `<h1>ورود به پنل فسقلی</h1><p class="mu">با شماره‌ی موبایل خودتان وارد شوید.</p><form class="col" id="lf" novalidate><label class="fld"><span>شماره‌ی موبایل</span><input class="inp" id="l1" dir="ltr" inputmode="tel" value="${e(tel)}"></label><label class="fld"><span>گذرواژه</span><input class="inp" id="l2" type="password" dir="ltr" autocomplete="off"></label><p class="err" id="lerr" role="alert"></p><button class="btn p">ادامه</button></form><p class="mu sm">نمونه‌ی طراحی است؛ چیزی فرستاده یا ذخیره نمی‌شود.</p>`
  const two = () => `<h1>کد تأیید</h1><p class="mu">کد شش‌رقمی برنامه‌ی تأیید هویت را بنویسید. در این نمونه هر شش رقمی پذیرفته می‌شود.</p><form class="col" id="lf" novalidate><div class="otp" dir="ltr">${[1, 2, 3, 4, 5, 6].map((i) => `<input class="inp" inputmode="numeric" autocomplete="off" aria-label="رقم ${fa(i)}">`).join('')}</div><p class="err" id="lerr" role="alert"></p><button class="btn p">ورود</button>${btn('برگشت', 'lback', { k: 't' })}</form>`
  const fail = (t, el) => { $('#lerr').textContent = t; el.focus() }
  const next = () => {
    if (!step) {
      tel = $('#l1').value
      if (!/^09\d{9}$/.test(digits(tel))) return fail('شماره‌ی موبایل باید ۱۱ رقم باشد و با ۰۹ شروع شود.', $('#l1'))
      if (!$('#l2').value) return fail('گذرواژه را بنویسید.', $('#l2'))
      step = 1; $('#lstep').innerHTML = two(); return bind()
    }
    const empty = $$('.otp input').find((x) => !digits(x.value))
    if (empty) return fail('هر شش رقم را بنویسید.', empty)
    B.go('dashboard')
  }
  const bind = () => {
    $('#lf').onsubmit = (ev) => { ev.preventDefault(); next() }
    const o = $$('.otp input')
    o.forEach((x, i) => {
      // One digit a box; a pasted code spreads over the boxes
      x.oninput = () => { const d = digits(x.value); x.value = ''; [...d].slice(0, 6 - i).forEach((c, k) => { o[i + k].value = fa(c) }); if (d) o[Math.min(5, i + d.length)].focus() }
      x.onkeydown = (ev) => { if (ev.key === 'Backspace' && !x.value) o[i - 1]?.focus() }
      x.onfocus = () => x.select()
    })
    $('#lf input').focus({ preventScroll: true })
  }
  const SHOW = ['bear-hooded-cardigan', 'sage-tee-shorts-set', 'velvet-bow-party-dress', 'terracotta-knit-booties', 'orange-blossom-pinafore', 'bear-ear-knit-hat', 'dusty-rose-corduroy-dungaree', 'mellow-bear-romper', 'brick-cotton-bodysuit', 'olive-cotton-bodysuit']
  B.page('login', {
    title: 'ورود', icon: 'out', bare: true, cls: 'login', words: 'خروج کد',
    html: () => { step = 0; return `<div class="mosaic" aria-hidden="true">${[0, 1, 2, 3, 4].map((k) => `<div>${[SHOW[k], SHOW[k + 5]].map((s) => `<img src="${D.products.find((x) => x.slug === s).image}" alt="">`).join('')}</div>`).join('')}</div><section class="logcard glass"><div class="logo">${$('#top .logo svg')?.outerHTML ?? ''}<span>فسقلی</span><span class="demo">${D.note}</span></div><div id="lstep">${one()}</div></section>` },
    mount: () => bind(),
  })
  act.lback = () => { step = 0; $('#lstep').innerHTML = one(); bind() }
})()
