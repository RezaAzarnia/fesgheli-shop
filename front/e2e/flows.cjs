// Full interaction suite (hang-proof: see runner.js). Each suite starts from a fresh
// browser context with the app's demo seed data.
const { run } = require('./runner.cjs')

const suites = [
  {
    name: 'home',
    steps: [
      ['initial header badges (cart 3, wishlist 4)', async (t) => {
        await t.goto('/')
        await t.visible('h1:has-text("دنیای لطیف لباس‌های")')
        t.expect((await t.badge('سبد خرید')) === '۳', 'cart badge should be ۳')
        t.expect((await t.badge('علاقه‌مندی‌ها')) === '۴', 'wishlist badge should be ۴')
      }],
      ['quick add from curated grid -> badge 4 + toast', async (t, page) => {
        await page.locator('main button:has-text("خرید")').first().click()
        await t.visible('text=محصول به سبد خرید افزوده شد.')
        t.expect((await t.badge('سبد خرید')) === '۴', 'cart badge should be ۴')
      }],
      ['curated tab switch changes products', async (t, page) => {
        const before = await page.locator('main h4').first().textContent()
        await page.locator('[role=tab]:has-text("تخفیف‌های ویژه")').click()
        await page.waitForFunction((b) => document.querySelector('main h4')?.textContent !== b, before, { timeout: 3000 })
      }],
      ['category circle -> category page', async (t, page) => {
        await page.locator('#categories a:has-text("لباس دخترانه")').click()
        await page.waitForURL(/\/category\/girls/)
        await t.visible('h1:has-text("لباس دخترانه")')
      }],
      ['header search -> results', async (t, page) => {
        await page.fill('header input[type=search]', 'سرهمی')
        await page.press('header input[type=search]', 'Enter')
        await page.waitForURL(/\/search\?q=/)
        await t.visible('h1:has-text("نتایج جستجوی")')
      }],
    ],
  },
  {
    name: 'shop',
    steps: [
      ['grid starts with the approved first card', async (t, page) => {
        await t.goto('/shop')
        await t.visible('#shop-results h3')
        const first = await page.locator('#shop-results h3').first().textContent()
        t.expect(first.includes('رامپر دکمه چوبی بافت وافل لطیف'), `first card was «${first}»`)
      }],
      ['sort cheapest is ascending', async (t, page) => {
        const first = await page.locator('#shop-results h3').first().textContent()
        await page.locator('button.sort-chip:has-text("ارزان‌ترین")').click()
        await page.waitForURL(/sort=cheap/)
        await page.waitForFunction((f) => document.querySelector('#shop-results h3')?.textContent !== f, first, { timeout: 4000 })
        const prices = (await page.locator('#shop-results .grid span.text-\\[17px\\]').allTextContents()).map(t.num)
        t.expect(prices.length > 0 && prices.every((v, i, a) => i === 0 || a[i - 1] <= v), `prices not ascending: ${prices.join(',')}`)
      }],
      ['category checkbox narrows results + badge bar', async (t, page) => {
        const before = await page.locator('#shop-results h3').count()
        await page.locator('aside label:has-text("پیراهن و سارافون") input').check()
        await t.visible('text=فیلترهای فعال:')
        const after = await page.locator('#shop-results h3').count()
        t.expect(after > 0 && after < before, `count ${before} -> ${after}`)
      }],
      ['clear filters then paginate to page 2', async (t, page) => {
        await page.locator('aside button:has-text("پاک کردن همه")').click()
        await page.locator('#shop-results button[aria-current="page"] + button').click()
        await page.waitForURL(/page=2/)
        // The URL updates just before React commits: wait for the page-2 button to be active.
        await page.locator('#shop-results button[aria-current="page"]:has-text("۲")').waitFor({ timeout: 4000 })
      }],
      ['wishlist heart on card updates header', async (t, page) => {
        const heart = page.locator('#shop-results button[title="علاقه‌مندی"]').first()
        const wasWished = (await heart.getAttribute('aria-pressed')) === 'true'
        const expected = wasWished ? '۳' : '۵'
        await heart.click()
        t.expect((await heart.getAttribute('aria-pressed')) === String(!wasWished), 'heart state did not toggle')
        t.expect((await t.badge('علاقه‌مندی‌ها')) === expected, `wishlist badge should be ${expected} (card was ${wasWished ? '' : 'not '}wished)`)
      }],
    ],
  },
  {
    name: 'mobile-shop-drawer-and-menu',
    viewport: { width: 390, height: 844 },
    steps: [
      ['filter drawer opens and applies', async (t, page) => {
        await t.goto('/shop')
        await page.getByRole('button', { name: /^فیلترها \(/ }).click()
        await t.visible('text=فیلترهای پیشرفته')
        await page.locator('[role=dialog] label:has-text("پیراهن و سارافون") input').check()
        await page.locator('[role=dialog] button:has-text("مشاهده نتایج")').click()
        await page.locator('[role=dialog]').waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {})
        await t.visible('text=فیلترهای فعال:')
      }],
      ['mobile menu: search + nav', async (t, page) => {
        await page.locator('header button[aria-label="منو"]').click()
        await page.fill('header input[type=search]:visible', 'پتو')
        await page.press('header input[type=search]:visible', 'Enter')
        await page.waitForURL(/\/search\?q=/)
        await page.locator('header button[aria-label="منو"]').click()
        await page.locator('header a:visible:has-text("درباره ما")').click()
        await page.waitForURL(/\/about/)
      }],
      ['mobile menu: closes on browser back', async (t, page) => {
        await page.locator('header button[aria-label="منو"]').click()
        await page.locator('button[aria-label="منو"][aria-expanded=true]').waitFor({ state: 'attached' })
        await page.goBack()
        await page.locator('button[aria-label="منو"][aria-expanded=false]').waitFor({ state: 'attached', timeout: 3000 })
      }],
    ],
  },
  {
    name: 'product',
    steps: [
      ['select size + qty, add to cart', async (t, page) => {
        await t.goto('/product/mellow-bear-romper')
        await t.visible('h1')
        await page.locator('button.size-btn:has-text("۶ تا ۹ ماه")').click()
        await page.locator('button[title="افزایش"]').click()
        await page.locator('main button:has-text("افزودن به سبد خرید")').click()
        await t.visible('text=به سبد اضافه شد!')
        t.expect((await t.badge('سبد خرید')) === '۵', 'cart badge should be ۵ (3 + 2)')
      }],
      ['gallery thumbnail switches main image', async (t, page) => {
        const main = page.locator('main img.cursor-zoom-in')
        const before = await main.getAttribute('src')
        await page.locator('button.thumb-btn').nth(2).click()
        t.expect((await main.getAttribute('src')) !== before, 'main image did not change')
      }],
      ['size guide modal opens and closes with Escape', async (t, page) => {
        await page.locator('main button:has-text("راهنمای سایزبندی")').click()
        await t.visible('text=راهنمای سایزبندی استاندارد نوزادی فسقلی')
        await page.keyboard.press('Escape')
        await page.locator('text=راهنمای سایزبندی استاندارد نوزادی فسقلی').waitFor({ state: 'hidden', timeout: 3000 })
      }],
      ['zoom modal', async (t, page) => {
        await page.locator('main img.cursor-zoom-in').click()
        await t.visible('button[aria-label="بستن"]')
        await page.keyboard.press('Escape')
        await page.locator('button[aria-label="بستن"]').waitFor({ state: 'hidden', timeout: 3000 })
      }],
      ['reviews tab', async (t, page) => {
        await page.locator('[role=tab]:has-text("نظرات خریداران")').click()
        await t.visible('text=مریم شجاعی')
      }],
      ['wishlist toggle', async (t, page) => {
        await page.locator('button[title="افزودن به علاقه‌مندی‌ها"]').click()
        t.expect((await t.badge('علاقه‌مندی‌ها')) === '۵', 'wishlist badge should be ۵')
      }],
    ],
  },
  {
    name: 'wishlist',
    steps: [
      ['remove item and add another to cart', async (t, page) => {
        await t.goto('/wishlist')
        await t.visible('text=۴ محصول ذخیره‌شده')
        await page.locator('main button[title="حذف کالا"]').first().click()
        await t.visible('text=۳ محصول ذخیره‌شده')
        await page.locator('main article button:has-text("افزودن به سبد خرید")').first().click()
        t.expect((await t.badge('سبد خرید')) === '۴', 'cart badge should be ۴')
      }],
      ['discount filter pill', async (t, page) => {
        await page.locator('button[data-filter], button:has-text("تخفیف‌دار")').last().click()
        t.expect((await page.locator('main article').count()) >= 1, 'no discounted items shown')
      }],
    ],
  },
  {
    name: 'checkout',
    steps: [
      ['cart: 3 lines, remove one, quantity +1', async (t, page) => {
        await t.goto('/cart')
        await t.visible('text=خلاصه فاکتور سفارش')
        t.expect((await page.locator('button[aria-label="حذف"]').count()) === 3, 'expected 3 cart lines')
        await page.locator('button[aria-label="حذف"]').last().click()
        await page.waitForFunction(() => document.querySelectorAll('button[aria-label="حذف"]').length === 2, null, { timeout: 3000 })
        await page.locator('button[aria-label="افزایش"]').first().click()
        t.expect((await t.badge('سبد خرید')) === '۳', 'cart badge should be ۳')
      }],
      ['promo: invalid code rejected, GHAN1403 accepted', async (t, page) => {
        await page.fill('#couponCodeInput', 'WRONG')
        await page.locator('button:has-text("اعمال")').click()
        await t.visible('text=این کد تخفیف معتبر نیست.')
        await page.fill('#couponCodeInput', 'GHAN1403')
        await page.locator('button:has-text("اعمال")').click()
        await t.visible('text=کد تخفیف ۵۰,۰۰۰ تومانی با موفقیت اعمال شد.')
      }],
      ['shipping: validation then continue', async (t, page) => {
        await page.locator('button:has-text("ادامه جهت تسویه‌حساب")').click()
        await page.waitForURL(/checkout\/shipping/)
        await page.locator('[role=radiogroup][aria-label="بازه زمانی تحویل"] button').nth(2).click()
        await page.fill('#postal_code', '123')
        await page.locator('button:has-text("ادامه به پرداخت نهایی")').click()
        await t.visible('[role=alert]')
        await page.fill('#postal_code', '1991734512')
        await page.locator('button:has-text("ادامه به پرداخت نهایی")').click()
        await page.waitForURL(/checkout\/payment/)
      }],
      ['payment: choose gateway, pay (demo) -> success', async (t, page) => {
        await page.locator('label:has-text("درگاه به‌پرداخت ملت")').click()
        await page.locator('button:has-text("پرداخت و ثبت نهایی سفارش")').click()
        await page.waitForURL(/payment\/success\?order=/, { timeout: 6000 })
        await t.visible('main >> text=درگاه به‌پرداخت ملت')
        t.expect((await t.badge('سبد خرید')) === null, 'cart should be empty after order')
      }],
      ['new order reachable: invoice, orders list, details', async (t, page) => {
        const id = new URL(page.url()).searchParams.get('order')
        await page.locator('a:has-text("مشاهده و چاپ فاکتور")').click()
        await page.waitForURL(/invoice/)
        await t.visible('text=فاکتور فروش کالا و خدمات')
        await t.goto('/account/orders')
        await t.visible('text=مجموع: ۴ سفارش')
        await t.goto('/account/orders/' + id)
        await t.visible('text=روند اجرای سفارش')
      }],
      ['empty cart guards checkout', async (t, page) => {
        await t.goto('/checkout/shipping')
        await page.waitForURL(/\/cart$/)
        await t.visible('text=سبد خرید شما در حال حاضر خالی است')
      }],
    ],
  },
  {
    name: 'account',
    steps: [
      ['orders filter pills', async (t, page) => {
        await t.goto('/account/orders')
        await page.locator('[role=tab]:has-text("تحویل‌شده")').click()
        t.expect((await page.locator('main a:has-text("مشاهده جزئیات سفارش")').count()) === 2, 'expected 2 delivered orders')
      }],
      ['addresses: add, set default, delete', async (t, page) => {
        await t.goto('/account/addresses')
        await page.locator('button:has-text("افزودن آدرس جدید")').first().click()
        await page.fill('#input-recipient', 'مریم تست')
        await page.fill('#input-phone', '09121112233')
        await page.fill('#input-address-detail', 'خیابان آزمایشی، پلاک ۱')
        await page.fill('#input-postal', '1234567890')
        await page.locator('button:has-text("ذخیره نشانی")').click()
        await t.visible('text=۳ نشانی ثبت‌شده')
        await page.locator('button:has-text("انتخاب به‌عنوان پیش‌فرض")').first().click()
        await page.locator('main button:has-text("حذف")').last().click()
        await page.locator('button:has-text("بله، حذف کن")').click()
        await t.visible('text=۲ نشانی ثبت‌شده')
      }],
      ['personal info edit + validation', async (t, page) => {
        await t.goto('/account/personal-info')
        await page.locator('button:has-text("ویرایش اطلاعات")').click()
        await page.fill('#edit-phone-input', '123')
        await page.locator('button:has-text("ذخیره تغییرات")').click()
        await t.visible('[role=alert]')
        await page.fill('#edit-phone-input', '09123456789')
        await page.fill('#edit-fullname-input', 'سارا احمدی‌نیا')
        await page.locator('button:has-text("ذخیره تغییرات")').click()
        await t.visible('text=اطلاعات کاربری با موفقیت به‌روزرسانی شد.')
        await t.visible('aside >> text=سارا احمدی‌نیا')
      }],
      ['logout modal -> login, account guarded', async (t, page) => {
        await page.locator('aside button:has-text("خروج از حساب")').click()
        await t.visible('text=مطمئنی می‌خوای از حساب کاربری خودت خارج بشی؟')
        const confirm = page.locator('[role=dialog] button:has-text("خروج از حساب")')
        const box = await confirm.boundingBox()
        const onTop = await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('[role=dialog] button'), [box.x + box.width / 2, box.y + box.height / 2])
        t.expect(onTop, 'logout confirm button is covered by page content (modal stacking)')
        await confirm.click()
        await page.waitForURL(/auth\/login/)
        await t.visible('h1:has-text("ورود یا ثبت‌نام")')
        t.expect((await page.locator('header, footer').count()) === 0, 'auth page must not show storefront header/footer')
        await t.goto('/account/orders')
        await page.waitForURL(/auth\/login\?next=/)
      }],
      ['login validation, OTP, back to requested page', async (t, page) => {
        await page.fill('#mobile-input', '0912')
        await page.locator('button:has-text("دریافت کد تأیید")').click()
        await t.visible('[role=alert]')
        await page.fill('#mobile-input', '09351234567')
        await page.locator('button:has-text("دریافت کد تأیید")').click()
        await page.waitForURL(/auth\/otp/)
        await t.visible('text=۰۹۳۵۱۲۳۴۵۶۷')
        await t.visible('text=ارسال مجدد کد تا')
        await page.locator('button:has-text("تأیید و ورود به فسقلی")').click()
        await t.visible('text=لطفاً تمامی ارقام کد تأیید را وارد کنید.')
        await page.locator('input.otp-digit').first().click()
        await page.keyboard.type('12345')
        await page.locator('button:has-text("تأیید و ورود به فسقلی")').click()
        await page.waitForURL(/\/account\/orders$/, { timeout: 6000 })
      }],
      ['OTP typed the moment the page opens keeps every digit', async (t, page) => {
        await t.goto('/auth/login')
        await page.fill('#mobile-input', '09121234567')
        await page.locator('button:has-text("دریافت کد تأیید")').click()
        await page.locator('input.otp-digit').first().focus()
        await page.keyboard.type('12345', { delay: 60 }) // 300 ms in all, so a late focus() falls into it
        const typed = await page.locator('input.otp-digit').evaluateAll((all) => all.map((i) => i.value).join(''))
        t.expect(typed === '12345', `typed 12345, the page holds "${typed}"`)
      }],
      ['OTP "edit number" returns to login with number kept', async (t, page) => {
        await t.goto('/auth/login')
        await page.fill('#mobile-input', '09121234567')
        await page.locator('button:has-text("دریافت کد تأیید")').click()
        await page.waitForURL(/auth\/otp/)
        await page.locator('a:has-text("ویرایش شماره")').click()
        await page.waitForURL(/auth\/login/)
        t.expect((await page.inputValue('#mobile-input')) === '09121234567', 'number not kept')
      }],
    ],
  },
  {
    name: 'misc',
    steps: [
      ['contact form demo submit', async (t, page) => {
        await t.goto('/contact')
        await page.fill('#fullName', 'تست')
        await page.fill('#contactInfo', '09120000000')
        await page.selectOption('#subjectSelect', 'other')
        await page.fill('#messageBody', 'سلام')
        await page.locator('button:has-text("ارسال پیام")').click()
        await t.visible('text=پیام شما ثبت شد (نسخه نمایشی')
      }],
      ['footer newsletter demo', async (t, page) => {
        await page.fill('footer input', 'a@b.c')
        await page.locator('footer button:has-text("عضویت")').click()
        await t.visible('text=عضویت ثبت شد')
      }],
      ['no-results search: chip retries search', async (t, page) => {
        await t.goto('/search?q=zzzz')
        await t.visible('text=پیدا نکردیم')
        await page.locator('button:has-text("سرهمی پنبه‌ای")').click()
        await page.waitForURL(/q=/)
      }],
      ['unknown route renders 404 inside store layout', async (t, page) => {
        await t.goto('/does/not/exist')
        await t.visible('text=اوه! این صفحه پیدا نشد')
        t.expect((await page.locator('header').count()) === 1, 'store header expected on 404')
      }],
    ],
  },
]

run(suites, { hardLimitMs: 120000, stepTimeoutMs: 15000 })
