// Route sweep: every route renders its key heading, at desktop and phone width,
// without console errors or horizontal page overflow.
const { run } = require('./runner.cjs')

const PENDING_PHONE = { 'fesgholi:pending-phone': '"09123456789"' }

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
  ['/checkout/shipping', 'text=مشخصات گیرنده و نشانی پستی'],
  ['/checkout/payment', 'text=انتخاب روش پرداخت'],
  ['/payment/success', 'text=سفارش شما با موفقیت ثبت شد!'],
  ['/payment/failed', 'text=پرداخت شما ناموفق بود'],
  ['/account', 'text=آخرین سفارش من'],
  ['/account/orders', 'h1:has-text("سفارش‌های من")'],
  ['/account/orders/FES-14039824', 'h1:has-text("جزئیات سفارش")'],
  ['/account/addresses', 'h1:has-text("آدرس‌های من")'],
  ['/account/personal-info', 'h1:has-text("اطلاعات شخصی")'],
  ['/invoice/FES-14039824', 'text=فاکتور فروش کالا و خدمات'],
  ['/auth/login', 'h1:has-text("ورود یا ثبت‌نام")'],
  ['/auth/otp', 'h1:has-text("تأیید شماره موبایل")'],
  ['/404', 'text=اوه! این صفحه پیدا نشد'],
  ['/no/such/page', 'text=اوه! این صفحه پیدا نشد'],
]

/** Said by nobody who may say it: invented in the design. Recorded texts of the owner: e2e/texts.cjs. */
const INVENTED = /خریدار تایید|نظر ثبت‌شده|محبوب‌ترین|پرفروش|ضمانت|تضمین|گواهی|تاییدیه|رنگ‌های طبیعی و گیاهی|سایزبندی استاندارد|۸۸۹۹۰۰۱۱|fesgholi[._](com|ir|kids|boutique)/

const suite = (name, viewport) => ({
  name,
  viewport,
  storage: PENDING_PHONE,
  continueOnFail: true,
  steps: ROUTES.map(([route, sel]) => [
    route,
    async (t, page) => {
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

run([suite('desktop-1440', { width: 1440, height: 900 }), suite('mobile-390', { width: 390, height: 844 }), suite('mobile-360', { width: 360, height: 740 })], { hardLimitMs: 170000, stepTimeoutMs: 12000 })
