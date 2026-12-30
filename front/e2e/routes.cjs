// Route sweep: every route renders its key heading, at desktop and phone width,
// without console errors or horizontal page overflow.
const { run, customer } = require('./runner.cjs')

/** One customer with a cart, a paid order, an order whose payment failed, and one still at the gateway. */
async function prepare(page) {
  await customer.signIn(page)
  const address = await customer.saveAddress(page), one = [['hazelnut-bear-romper', 'کرم استخوانی', '۶ تا ۱۲ ماه']]
  await customer.fillCart(page, one); const failed = await customer.order(page, address.id, 'FAILED')
  await customer.fillCart(page, one); const open = await customer.order(page, address.id)
  await customer.fillCart(page, one); const paid = await customer.order(page, address.id, 'PAID')
  await customer.fillCart(page)
  return { failed: failed.number, paid: paid.number, open: open.number, token: open.token, addressId: address.id, methodId: paid.methodId }
}

const ROUTES = [
  ['/', 'h1:has-text("دنیای لطیف لباس‌های")'],
  ['/shop', 'h1:has-text("فروشگاه فسقلی")'],
  ['/categories', 'h1:has-text("دسته‌بندی‌های فسقلی")'],
  ['/shop?discount=1', 'text=تخفیف جشنواره'],
  ['/category/girls', 'h1:has-text("لباس دخترانه")'],
  ['/category/unknown-slug', 'text=اوه! این صفحه پیدا نشد'],
  ['/product/mellow-bear-romper', 'h1:has-text("سرهمی بافت ملو")'],
  ['/product/sand-waffle-blanket', 'h1:has-text("پتو و دورپیچ وافل")'],
  ['/search?q=%D8%B3%D8%B1%D9%87%D9%85%DB%8C', 'h1:has-text("نتایج جستجوی")'],
  ['/search?q=zzzz', 'text=پیدا نکردیم'],
  ['/wishlist', 'h1:has-text("علاقه‌مندی‌های من")'],
  ['/about', 'h1:has-text("دنیای کوچکشان")'],
  ['/contact', 'h1:has-text("با فسقلی در ارتباط باش")'],
  ['/cart', 'text=خلاصه فاکتور سفارش'],
  ['/404', 'text=اوه! این صفحه پیدا نشد'],
  ['/no/such/page', 'text=اوه! این صفحه پیدا نشد'],
  ['/payment/test/no-such-payment', 'text=اوه! این صفحه پیدا نشد'],
]
/** Only without a session: a customer who is signed in is led on. */
const GUEST = [
  ['/auth/login', 'h1:has-text("ورود یا ثبت‌نام")'],
  ['/auth/otp', 'h1:has-text("تأیید شماره موبایل")'],
]
const CUSTOMER = [
  ['/checkout/shipping', 'text=مشخصات گیرنده و نشانی پستی'],
  ['/checkout/payment', 'text=درگاه آزمایشی'],
  [(g) => `/payment/test/${g.token}`, 'h1:has-text("درگاه پرداخت آزمایشی")'],
  [(g) => `/payment/result?order=${g.paid}`, 'text=سفارش شما با موفقیت ثبت شد!'],
  [(g) => `/payment/result?order=${g.failed}`, 'text=پرداخت شما ناموفق بود'],
  [(g) => `/payment/result?order=${g.open}`, 'h1:has-text("پرداخت این سفارش هنوز انجام نشده است")'],
  ['/payment/result?order=FES-999999', 'text=اوه! این صفحه پیدا نشد'],
  ['/account', 'text=آخرین سفارش من'],
  ['/account/orders', 'h1:has-text("سفارش‌های من")'],
  [(g) => `/account/orders/${g.paid}`, 'text=روند اجرای سفارش'],
  [(g) => `/account/orders/${g.failed}`, 'button:has-text("پرداخت سفارش")'],
  ['/account/orders/FES-999999', 'text=سفارشی با این کد پیدا نشد.'],
  ['/account/addresses', 'h1:has-text("آدرس‌های من")'],
  ['/account/personal-info', 'h1:has-text("اطلاعات شخصی")'],
  [(g) => `/invoice/${g.paid}`, 'text=فاکتور فروش کالا و خدمات'],
  [(g) => `/invoice/${g.failed}`, 'text=اوه! این صفحه پیدا نشد'],
]

/** Said by nobody who may say it: invented in the design. Recorded texts of the owner: e2e/texts.cjs. */
const INVENTED = /خریدار تایید|نظر ثبت‌شده|محبوب‌ترین|پرفروش|ضمانت|تضمین|باشگاه مشتریان|فاکتور رسمی|شناسه صنفی|ارزش افزوده|پاکت کادویی|گواهی|تاییدیه|رنگ‌های طبیعی و گیاهی|سایزبندی استاندارد|۸۸۹۹۰۰۱۱|fesgholi[._](com|ir|kids|boutique)/

const PENDING = { 'fesgholi:code': JSON.stringify({ phone: '09123456789', challenge: 'x', again: Date.now() + 600_000 }) }
const choice = (g) => ({ 'fesgholi:choice': JSON.stringify({ addressId: g.addressId, methodId: g.methodId, terms: false }) })

const suite = (name, viewport, routes, signedIn) => ({
  name,
  viewport,
  signedIn,
  session: signedIn ? choice : PENDING,
  expectsRefusals: true, // orders, payments and goods that are not there
  continueOnFail: true,
  steps: routes.map(([at, sel]) => [
    typeof at === 'string' ? at : String(at).replace('(g) => ', ''),
    async (t, page) => {
      const route = typeof at === 'string' ? at : at(t.given)
      await t.goto(route)
      await t.visible(sel, `${route}: expected ${sel}`)
      const said = (await page.evaluate(() => document.body.innerText + [...document.images].map((i) => i.alt).join('\n'))).match(INVENTED)
      t.expect(!said, `${route}: says «${said?.[0]}»`)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      t.expect(overflow <= 0, `${route}: horizontal overflow of ${overflow}px`)
      const offscreen = await page.evaluate(() => [...document.querySelectorAll('header *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.left < -0.5 || r.right > document.documentElement.clientWidth + 0.5) }).length)
      t.expect(offscreen === 0, `${route}: ${offscreen} header elements off-screen`)
    },
  ]),
})

const SIZES = [['desktop-1440', { width: 1440, height: 900 }], ['mobile-390', { width: 390, height: 844 }], ['mobile-360', { width: 360, height: 740 }]]
run(SIZES.flatMap(([name, size]) => [suite(name, size, [...ROUTES, ...GUEST], false), suite(`${name}-customer`, size, CUSTOMER, true)]), { hardLimitMs: 240000, stepTimeoutMs: 12000, prepare })
