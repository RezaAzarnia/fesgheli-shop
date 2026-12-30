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
      ['a quick purchase never chooses the size: it leads to the product', async (t, page) => {
        await page.locator('main button:has-text("خرید")').first().click()
        await t.visible('text=رنگ و سایز را انتخاب کنید.')
        await page.waitForURL(/\/product\//)
        t.expect((await t.badge('سبد خرید')) === '۳', 'something was added without a choice')
        await page.locator('main button.size-btn:enabled').first().click()
        await page.locator('main button:has-text("افزودن به سبد خرید")').click()
        await page.waitForFunction(() => document.querySelector('header')?.innerText.includes('۴'), null, { timeout: 3000 })
        t.expect((await t.badge('سبد خرید')) === '۴', 'cart badge should be ۴')
        await t.goto('/')
        await t.visible('main button:has-text("خرید")')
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
        await t.settled()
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
        await t.settled()
        const heart = page.locator('#shop-results button[title="علاقه‌مندی"]').first()
        await t.still(heart)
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
        await t.visible('text=راهنمای سایز آزمایشی')
        t.expect((await page.locator('[role=dialog] td').allTextContents()).includes('۶۱ آزمایشی'), 'the rows are not those of the server')
        await page.keyboard.press('Escape')
        await page.locator('text=راهنمای سایز آزمایشی').waitFor({ state: 'hidden', timeout: 3000 })
      }],
      ['without a size guide of its own a product offers none', async (t, page) => {
        await t.goto('/product/hazelnut-bear-romper?size-guide=1')
        await t.visible('button.size-btn')
        t.expect((await page.locator('main >> text=راهنمای سایز').count()) === 0, 'a size guide that nobody recorded')
        await t.goto('/product/mellow-bear-romper')
        await t.visible('main img.cursor-zoom-in')
      }],
      ['zoom modal', async (t, page) => {
        await page.locator('main img.cursor-zoom-in').click()
        await t.visible('button[aria-label="بستن"]')
        await page.keyboard.press('Escape')
        await page.locator('button[aria-label="بستن"]').waitFor({ state: 'hidden', timeout: 3000 })
      }],
      ['reviews tab', async (t, page) => {
        await page.locator('[role=tab]:has-text("نظرات خریداران")').click()
        await t.visible('text=هنوز نظری برای این محصول ثبت نشده است.')
        const words = await page.locator('main').innerText()
        t.expect(!/خریدار تایید|از مجموع|ستاره|فاکتور رسمی/.test(words), 'invented reviews')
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
        // Goods with several sizes lead to their page, only a single variant goes straight into the cart.
        t.expect((await page.locator('main article a:has-text("مشاهده جزئیات")').count()) === 3, 'each of the three leads to its page')
        await page.locator('main article button:has-text("افزودن به سبد خرید")').first().click()
        await t.visible('text=محصول به سبد خرید افزوده شد.') // the variant is asked for first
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
        await page.locator('a:has-text("مشاهده و چاپ فاکتور")').waitFor() // the address changes before the page does, and the name of the gateway is on both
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
    name: 'real-data',
    steps: [
      ['the shop shows what the server says: number, names, prices', async (t, page) => {
        const said = await (await page.request.get(`${t.BASE}/api/v1/products?pageSize=12&sort=expensive&minPriceIrr=5000000`)).json()
        t.expect(said.total > 0 && said.total < 35, `the server names ${said.total} goods`)
        await t.goto('/shop?sort=expensive')
        await t.settled()
        await page.locator('aside input[aria-label="حداقل قیمت"]').evaluate((e) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, '500000'); e.dispatchEvent(new Event('input', { bubbles: true })) })
        await page.waitForFunction((n) => document.querySelector('main h1 + span')?.textContent.replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).startsWith(`${n} `), said.total, { timeout: 5000 })
        await t.settled()
        const names = await page.locator('#shop-results h3').allTextContents()
        const prices = (await page.locator('#shop-results .grid span.text-\\[17px\\]').allTextContents()).map(t.num)
        t.expect(JSON.stringify(names) === JSON.stringify(said.items.map((i) => i.name)), `names: ${names}`)
        t.expect(JSON.stringify(prices) === JSON.stringify(said.items.map((i) => i.priceIrr / 10)), `prices: ${prices}`)
      }],
      ['a page beyond the last one leads to the last one', async (t, page) => {
        await t.goto('/shop?page=99')
        await page.waitForURL(/page=3$/)
        await t.settled()
        t.expect((await page.locator('#shop-results h3').count()) === 11, 'the last page of 35 goods holds 11')
      }],
      ['«clear all» on a category page keeps the category', async (t, page) => {
        await t.goto('/category/accessories')
        await t.settled()
        const n = await page.locator('#shop-results h3').count()
        await page.locator('aside label:has-text("بادی و زیردکمه") input').check()
        await page.waitForFunction((x) => document.querySelectorAll('#shop-results h3').length !== x, n, { timeout: 5000 })
        await page.locator('aside button:has-text("پاک کردن همه")').click()
        await page.waitForFunction((x) => document.querySelectorAll('#shop-results h3').length === x, n, { timeout: 5000 })
        t.expect(n > 0 && n < 12, `${n} accessories`)
      }],
      ['a shop without goods says so on every page', async (t, page) => {
        await page.route('**/api/v1/**', (r) => r.fulfill({ json: r.request().url().includes('/products') ? { items: [], total: 0, facets: null } : [{ slug: 'rompers', name: 'سرهمی و رامپر', productCount: 0, children: [] }] }))
        for (const route of ['/', '/shop', '/categories', '/category/rompers']) {
          await t.goto(route)
          await t.visible('main >> text=به‌زودی با محصولات تازه برمی‌گردیم.', `${route}: no word about the empty shop`)
          t.expect((await page.locator('main >> text=محصولی با فیلترهای انتخابی پیدا نشد').count()) === 0, `${route}: speaks of filters`)
        }
        await page.unroute('**/api/v1/**')
      }],
      ['a sold-out pair cannot be chosen, in the other colour it can', async (t, page) => {
        await t.goto('/product/wooden-button-waffle-romper')
        const size = page.locator('button.size-btn:has-text("۹ تا ۱۲ ماه")')
        await page.locator('button.color-swatch[title="ماسه گرم"]').click()
        t.expect(await size.isDisabled(), 'the sold-out size can be chosen')
        await page.locator('button.color-swatch[title="کرم شیری"]').click()
        t.expect(await size.isEnabled(), 'the size is there in the other colour')
        await size.click()
        await page.locator('button.color-swatch[title="ماسه گرم"]').click()
        t.expect((await size.getAttribute('aria-pressed')) === 'false', 'the sold-out pair is chosen')
        t.expect(await page.locator('main button:has-text("افزودن به سبد خرید")').isEnabled(), 'another size is taken')
      }],
      ['the price follows the size, up to the cart', async (t, page) => {
        await t.goto('/shop?sort=expensive')
        await t.goto('/product/hazelnut-bear-romper')
        const price = async () => t.num(await page.locator('main span.price-num.text-2xl').first().textContent())
        await page.locator('button.size-btn:has-text("۳ تا ۶ ماه")').click()
        const low = await price()
        await page.locator('button.size-btn:has-text("۶ تا ۱۲ ماه")').click()
        const high = await price()
        t.expect(high === low + 10000, `${low} and ${high}`)
        await page.locator('button.color-swatch[title="فندقی"]').click()
        await page.locator('main button:has-text("افزودن به سبد خرید")').click()
        await t.goto('/cart')
        const row = page.locator('main', { hasText: 'فندقی' })
        await row.waitFor()
        t.expect((await row.textContent()).includes(high.toLocaleString('en-US').replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d])), 'the cart shows another price')
      }],
    ],
  },
  {
    name: 'first-visit',
    empty: true,
    steps: [
      ['nothing is in the cart or the wishlist that the visitor did not put there', async (t) => {
        await t.goto('/')
        await t.visible('main button:has-text("خرید")')
        t.expect((await t.badge('سبد خرید')) === null && (await t.badge('علاقه‌مندی‌ها')) === null, 'a sample cart or wishlist')
      }],
      ['«popular» and «best selling» are not offered; an old address shows the newest', async (t, page) => {
        for (const old of ['popular', 'bestselling']) {
          await t.goto(`/shop?sort=${old}`)
          await t.settled()
          t.expect(!/محبوب‌ترین|پرفروش‌ترین/.test(await page.locator('body').textContent()), `${old} is offered`)
          t.expect((await page.locator('.sort-chip[aria-pressed=true]').textContent()).trim() === 'جدیدترین', `${old} is not the newest`)
        }
      }],
      ['every main category with goods is on the home page, a hidden one is not', async (t, page) => {
        const said = (await (await page.request.get(`${t.BASE}/api/v1/categories`)).json()).filter((c) => c.productCount > 0)
        await t.goto('/')
        await page.locator('#categories a[href="/category/accessories"]').waitFor()
        for (const c of said) t.expect((await page.locator(`#categories a[href="/category/${c.slug}"]`).count()) === 1, `${c.slug} is missing`)
        await page.route('**/api/v1/categories', (r) => r.fulfill({ json: said.filter((c) => !['accessories', 'knitwear'].includes(c.slug)) }))
        await t.goto('/')
        await page.locator('#categories a[href="/category/rompers"]').waitFor()
        t.expect((await page.locator('main a[href="/category/accessories"]:visible, main a[href="/category/knitwear"]:visible').count()) === 0, 'a hidden category has a link')
        await page.unroute('**/api/v1/categories')
      }],
    ],
  },
  {
    name: 'goods-gone',
    expectsRefusals: true,
    steps: [
      ['the old address of a renamed product leads to the new one', async (t, page) => {
        await t.goto('/product/old-mellow-romper')
        await page.waitForURL(/\/product\/mellow-bear-romper$/)
        await t.visible('h1:has-text("سرهمی بافت ملو")')
      }],
      ['goods outside the shop: not found, and gone from the wishlist only when wanted', async (t, page) => {
        await t.goto('/product/no-such-product')
        await t.visible('text=اوه! این صفحه پیدا نشد')
        await page.evaluate(() => localStorage.setItem('fesgholi:wishlist', JSON.stringify(['no-such-product', 'hazelnut-bear-romper'])))
        await t.goto('/wishlist')
        await t.visible('text=۱ محصول از این لیست فعلاً در فروشگاه نیست.')
        await page.locator('button:has-text("حذف از لیست")').click()
        await t.visible('text=۱ محصول ذخیره‌شده')
        await t.visible('main article')
      }],
    ],
  },
  {
    name: 'server-away',
    expectsRefusals: true,
    steps: [
      ...[['/', 'h1:has-text("دنیای لطیف لباس‌های")', 'main h3 a'], ['/shop', 'h1:has-text("فروشگاه فسقلی")', '#shop-results h3'], ['/category/rompers', 'header', '#shop-results h3'], ['/search?q=%D8%B3%D8%B1%D9%87%D9%85%DB%8C', 'h1:has-text("نتایج جستجوی")', '#shop-results h3'],
        ['/categories', 'h1:has-text("دسته‌بندی‌های فسقلی")', 'main h2'], ['/product/mellow-bear-romper', 'header', 'h1:has-text("سرهمی بافت ملو")'], ['/wishlist', 'h1:has-text("علاقه‌مندی‌های من")', 'main article']].map(([route, frame, goods], i) => [
        `${route}: a message, then the goods after «try again»`, async (t, page) => {
          // By turns: no connection, and a proxy that answers with a page of its own.
          await page.route('**/api/v1/**', (r) => (i % 2 ? r.fulfill({ status: 502, contentType: 'text/html', body: '<h1>Bad Gateway</h1>' }) : r.abort()))
          await t.goto(route)
          await t.visible('[role=alert] >> text=ارتباط با فروشگاه برقرار نشد')
          await t.visible(frame)
          t.expect((await page.locator('text=اوه! این صفحه پیدا نشد').count()) === 0, 'the not-found page is shown')
          await page.unroute('**/api/v1/**')
          await page.locator('[role=alert] button').first().click() // one tap is enough for the whole page
          await t.visible(goods)
          t.expect((await page.locator('[role=alert]').count()) === 0, 'a part of the page still reports a failure')
        },
      ]),
      ['200 that is no answer of the API is a failure too', async (t, page) => {
        await page.route('**/api/v1/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html>' }))
        await t.goto('/shop')
        await t.visible('[role=alert] >> text=ارتباط با فروشگاه برقرار نشد')
      }],
      ['a server that asks for a moment gets it, once, and the visitor sees no failure', async (t, page) => {
        await page.unroute('**/api/v1/**')
        let refused = 0, since = 0 // everything asked within half a second is refused: the development server asks each question twice
        await page.route('**/api/v1/products?**', (r) => { since ||= Date.now(); if (Date.now() - since > 500) return r.fallback(); refused++; return r.fulfill({ status: 429, headers: { 'Retry-After': '1' }, contentType: 'application/problem+json', body: '{}' }) })
        await t.goto('/shop')
        await t.visible('#shop-results h3')
        t.expect(refused > 0 && (await page.locator('[role=alert]').count()) === 0, `${refused} refused, and a failure is shown`)
        await page.unroute('**/api/v1/products?**')
      }],
      ['a quick purchase that fails says so and adds nothing', async (t, page) => {
        await page.unroute('**/api/v1/**')
        await t.goto('/')
        await page.locator('main button:has-text("خرید")').first().waitFor()
        await page.route('**/api/v1/**', (r) => r.abort())
        await page.locator('main button:has-text("خرید")').first().click()
        await t.visible('text=افزودن به سبد انجام نشد')
        t.expect((await t.badge('سبد خرید')) === '۳', 'something was added')
      }],
    ],
  },
  {
    name: 'misc',
    steps: [
      ['contact page: no form that sends nothing, and it says where to write', async (t, page) => {
        await t.goto('/contact')
        await t.visible('main >> text=راه‌های ارتباط با ما')
        t.expect((await page.locator('main form, main input, main textarea').count()) === 0, 'there is a form')
        t.expect(!(await page.locator('main').innerText()).includes('پیام شما'), 'it promises to read messages')
      }],
      ['footer: no newsletter that records nothing', async (t, page) => {
        await t.visible('footer >> text=خدمات مشتریان')
        t.expect((await page.locator('footer form, footer input').count()) === 0, 'there is a form')
        t.expect(!(await page.locator('footer').innerText()).includes('خبرنامه'), 'the newsletter is still named')
      }],
      ['fixed pictures: every one of a category, a shortcut and the pages is there and loads', async (t, page) => {
        const bad = await page.evaluate(async (names) => { const out = []; for (const n of names) { const i = new Image(); i.src = `/assets/images/${n}.jpg`; await i.decode().catch(() => {}); if (i.naturalWidth < 400) out.push(n) } return out }, ['rompers', 'girls', 'boys', 'hospital-set', 'bodysuits', 'knitwear', 'pants', 'accessories', 'dresses', 'blankets'].map((n) => `categories/${n}`).concat(['newborn', 'girls', 'bodysuits'].map((n) => `pages/search-cat-${n}`), [1, 2, 3, 4, 5].map((n) => `home/community-${n}`), ['home/banner-gift-sets', 'about/collection-display']))
        t.expect(bad.length === 0, `not there: ${bad}`)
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

run(suites, { hardLimitMs: 180000, stepTimeoutMs: 15000 })
