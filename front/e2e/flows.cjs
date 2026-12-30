// Full interaction suite (hang-proof: see runner.js). Each suite starts from a fresh
// browser context from the state its first lines name; a guest with three goods when they name none.
const { run, customer } = require('./runner.cjs')

const ONE = [['hazelnut-bear-romper', 'کرم استخوانی', '۶ تا ۱۲ ماه']]
const phones = { checkout: customer.newPhone(), account: customer.newPhone(), typed: customer.newPhone(), edited: customer.newPhone() }
/** By hand, from the page of the number to the page of the code. */
async function askForCode(t, page, phone) {
  await page.fill('#mobile-input', phone)
  await page.locator('button:has-text("دریافت کد تأیید")').click()
  await page.waitForURL(/auth\/otp/)
}
async function typeCode(page, code) {
  await page.locator('input.otp-digit').first().click()
  await page.keyboard.type(code)
  await page.locator('button:has-text("تأیید و ورود به فسقلی")').click()
}
const orders = (page) => customer.ask(page, 'GET', '/me/orders').then((x) => x.total)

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
        await t.visible('header a[title="سبد خرید"] span.absolute:has-text("۴")', 'cart badge should be ۴')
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
        await t.visible('header a[title="سبد خرید"] span.absolute:has-text("۳")', 'cart badge should be ۳') // the server counts
      }],
      ['no field for a code that nobody accepts yet, and no promise of free sending', async (t, page) => {
        t.expect((await page.locator('#couponCodeInput, #promo').count()) === 0, 'there is a field for a discount code')
        t.expect(!/کد تخفیف|ارسال رایگان/.test(await page.locator('main').innerText()), 'it speaks of a code or of free sending')
      }],
      ['a guest signs in on the way, and the cart comes along', async (t, page) => {
        await page.locator('button:has-text("ادامه جهت تسویه‌حساب")').click()
        await page.waitForURL(/auth\/login\?next=/)
        await askForCode(t, page, phones.checkout)
        await typeCode(page, await customer.codeFor(phones.checkout))
        await page.waitForURL(/checkout\/shipping$/)
        await t.visible('text=مشخصات گیرنده و نشانی پستی')
        t.expect((await t.badge('سبد خرید')) === '۳', 'the cart of the guest is lost')
      }],
      ['shipping: validation, two ways of sending, then continue', async (t, page) => {
        t.expect((await page.inputValue('#phone')) === phones.checkout, 'the number is not filled in')
        await page.fill('#full_name', 'مریم آزمایشی')
        await page.selectOption('#province', 'یزد')
        await page.fill('#city', 'میبد')
        await page.fill('#address', 'خیابان آزمایشی، پلاک ۲')
        await page.fill('#postal_code', '123')
        await page.locator('label:has-text("ارسال رایگان آزمایشی")').click()
        const goods = t.num(await page.locator('aside span.font-black').textContent())
        await page.locator('label:has-text("پست آزمایشی")').click()
        t.expect(t.num(await page.locator('aside span.font-black').textContent()) === goods + 45000, 'the price of sending is not in the total')
        await page.locator('aside input[type=checkbox]').check()
        await page.locator('button:has-text("ادامه به پرداخت نهایی")').click()
        await t.visible('[role=alert]')
        t.expect(/checkout\/shipping/.test(page.url()), 'a wrong postal code was accepted')
        await page.fill('#postal_code', '۸۹۶۱۷۳۴۵۱۲')
        await page.locator('button:has-text("ادامه به پرداخت نهایی")').click()
        await page.waitForURL(/checkout\/payment/)
      }],
      ['payment: two taps make one order, and the gateway asks for the amount that was shown', async (t, page) => {
        await t.visible('text=یزد، میبد، خیابان آزمایشی، پلاک ۲')
        const total = t.num(await page.locator('aside span.text-\\[24px\\]').textContent())
        await page.locator('button:has-text("پرداخت و ثبت نهایی سفارش")').dblclick()
        await page.waitForURL(/payment\/test\//)
        t.expect(t.num(await page.locator('main dl dd').last().textContent()) === total, 'another amount')
        t.expect((await t.badge('سبد خرید')) === null, 'cart should be empty after order')
        t.expect((await orders(page)) === 1, 'not exactly one order')
      }],
      ['a failed payment keeps the order; the second one pays it', async (t, page) => {
        await page.locator('button:has-text("پرداخت ناموفق")').click()
        await page.waitForURL(/payment\/result\?order=/)
        await t.visible('text=پرداخت شما ناموفق بود')
        await t.visible('text=برای شما نگه داشته شده‌اند')
        await page.locator('button:has-text("تلاش مجدد برای پرداخت")').click()
        await page.waitForURL(/payment\/test\//)
        await page.locator('button:has-text("پرداخت موفق")').click()
        await t.visible('text=سفارش شما با موفقیت ثبت شد!')
        await t.visible('text=این پرداخت آزمایشی بود و هیچ پولی جابه‌جا نشده است.')
        t.expect((await orders(page)) === 1, 'the second payment made a second order')
      }],
      ['new order reachable: invoice, orders list, details', async (t, page) => {
        const id = new URL(page.url()).searchParams.get('order')
        await page.locator('a:has-text("مشاهده و چاپ فاکتور")').click()
        await page.waitForURL(/invoice/)
        await t.visible('text=فاکتور فروش کالا و خدمات')
        t.expect((await page.locator('#printable-invoice tbody tr').count()) === 2, 'the invoice does not list the two goods')
        await t.visible('text=پرداخت آزمایشی؛ پولی جابه‌جا نشده است')
        await t.goto('/account/orders')
        await t.visible('text=مجموع: ۱ سفارش')
        await t.goto('/account/orders/' + id)
        await t.visible('text=روند اجرای سفارش')
        t.expect((await page.locator('button:has-text("لغو سفارش")').count()) === 0, 'a paid order offers to be cancelled')
      }],
      ['empty cart guards checkout', async (t, page) => {
        await t.goto('/checkout/shipping')
        await page.waitForURL(/\/cart$/)
        await t.visible('text=سبد خرید شما در حال حاضر خالی است')
      }],
      ['an unpaid order is cancelled by the customer', async (t, page) => {
        await customer.fillCart(page, ONE)
        const { number } = await customer.order(page, (await customer.ask(page, 'GET', '/me/addresses'))[0].id)
        await t.goto('/account/orders/' + number)
        await page.locator('button:has-text("لغو سفارش")').click()
        await page.locator('[role=dialog] button:has-text("بله، لغو کن")').click()
        await t.visible('text=این سفارش لغو شده است.')
        await t.goto(`/payment/result?order=${number}`)
        await t.visible('text=این سفارش پایان یافته است')
      }],
    ],
  },
  {
    name: 'checkout-when-things-change',
    expectsRefusals: true,
    before: async (page) => { await customer.signIn(page); await customer.saveAddress(page); await customer.fillCart(page, ONE) },
    steps: [
      ['another price than the one that was shown is not charged', async (t, page) => {
        await t.goto('/checkout/shipping')
        await t.visible('label:has-text("پست آزمایشی")')
        await page.locator('aside input[type=checkbox]').check()
        await page.locator('button:has-text("ادامه به پرداخت نهایی")').click()
        await page.waitForURL(/checkout\/payment/)
        await page.locator('button:has-text("پرداخت و ثبت نهایی سفارش")').waitFor()
        // One more piece from another window.
        await customer.ask(page, 'PUT', `/cart/items/${(await customer.ask(page, 'GET', '/cart')).lines[0].variantId}`, { qty: 2 })
        const before = t.num(await page.locator('aside span.text-\\[24px\\]').textContent())
        await page.locator('button:has-text("پرداخت و ثبت نهایی سفارش")').click()
        await t.visible('text=مبلغ سفارش تغییر کرده است.')
        await page.waitForFunction((b) => document.querySelector('aside span.text-\\[24px\\]').textContent !== b, before.toLocaleString('fa-IR'))
        t.expect((await orders(page)) === 0, 'an order was made')
      }],
      ['an answer that is lost on the way: the second try finds the same order', async (t, page) => {
        let lost = 0
        await page.route('**/api/v1/checkout/orders', async (r) => { if (lost++) return r.fallback(); const said = await r.fetch(); t.expect(said.status() === 200, `the first request was answered with ${said.status()}`); await r.abort() })
        await page.locator('button:has-text("پرداخت و ثبت نهایی سفارش")').click()
        await t.visible('text=ارتباط با فروشگاه برقرار نشد')
        t.expect((await orders(page)) === 1, 'the first request made no order')
        await page.locator('button:has-text("پرداخت و ثبت نهایی سفارش")').click()
        await page.waitForURL(/payment\/test\//)
        t.expect(lost === 2 && (await orders(page)) === 1, 'a second order')
      }],
      ['the payment page is left without a decision: the customer finds the way back to the same one', async (t, page) => {
        const gateway = page.url(), { number } = (await customer.ask(page, 'GET', '/me/orders')).items[0]
        await t.goto('/account/orders/' + number)
        await page.locator('button:has-text("ادامه‌ی پرداخت")').click()
        await page.waitForURL(gateway)
        await t.goto(`/payment/result?order=${number}`)
        await t.visible('text=پرداخت این سفارش هنوز انجام نشده است')
        await page.locator('button:has-text("ادامه‌ی پرداخت")').click()
        await page.waitForURL(gateway)
        await page.locator('button:has-text("قطع ارتباط با درگاه")').waitFor()
      }],
      ['a silent gateway: no word of failure, and no way to pay twice', async (t, page) => {
        await page.locator('button:has-text("قطع ارتباط با درگاه")').click()
        await t.visible('text=نتیجه‌ی پرداخت هنوز مشخص نیست')
        t.expect((await page.locator('button:has-text("تلاش مجدد برای پرداخت"), button:has-text("ادامه‌ی پرداخت")').count()) === 0, 'it offers a second payment')
      }],
      ['an order that was made while its answer was lost is not given back for other goods at the same price', async (t, page) => {
        const { variants } = await customer.ask(page, 'GET', `/products/${ONE[0][0]}`), one = variants[0], other = variants.find((v) => v.id !== one.id && v.priceIrr === one.priceIrr)
        t.expect(other, 'no two sizes at one price')
        const pay = async (variant) => {
          await customer.ask(page, 'PUT', `/cart/items/${variant.id}`, { qty: 1 })
          await t.goto('/checkout/shipping')
          await t.visible('label:has-text("پست آزمایشی")')
          await page.locator('aside input[type=checkbox]').check()
          await page.locator('button:has-text("ادامه به پرداخت نهایی")').click()
          await page.locator('button:has-text("پرداخت و ثبت نهایی سفارش")').click()
        }
        const before = await orders(page)
        await page.route('**/api/v1/checkout/orders', async (r) => { await r.fetch(); await r.abort() })
        await pay(one)
        await t.visible('text=ارتباط با فروشگاه برقرار نشد')
        await page.unroute('**/api/v1/checkout/orders')
        await pay(other)
        await page.waitForURL(/payment\/test\//)
        const now = (await customer.ask(page, 'GET', '/me/orders')).items
        t.expect(now.length === before + 2 && now[0].items[0].variantId === other.id, `the old order came back: ${now.length} orders`)
      }],
    ],
  },
  {
    name: 'account',
    expectsRefusals: true, // a wrong code is answered with 401
    before: async (page) => {
      await customer.signIn(page, phones.account)
      const { id } = await customer.saveAddress(page)
      for (const outcome of ['PAID', 'FAILED']) { await customer.fillCart(page, ONE); await customer.order(page, id, outcome) }
    },
    steps: [
      ['orders filter pills', async (t, page) => {
        await t.goto('/account/orders')
        for (const [pill, n] of [['در حال آماده‌سازی', 1], ['در انتظار پرداخت', 1], ['تحویل‌شده', 0], ['همه سفارش‌ها', 2]]) {
          await page.locator(`[role=tab]:has-text("${pill}")`).click()
          t.expect((await page.locator('main a:has-text("مشاهده جزئیات سفارش")').count()) === n, `expected ${n}: ${pill}`)
        }
      }],
      ['addresses: add, set default, delete', async (t, page) => {
        await t.goto('/account/addresses')
        await page.locator('button:has-text("افزودن آدرس جدید")').first().click()
        await page.fill('#input-recipient', 'مریم تست')
        await page.fill('#input-phone', '09121112233')
        await page.selectOption('#input-province', 'گیلان')
        await page.fill('#input-city', 'رشت')
        await page.fill('#input-address-detail', 'خیابان آزمایشی، پلاک ۱')
        await page.fill('#input-postal', '1234567890')
        await page.locator('button:has-text("ذخیره نشانی")').click()
        await t.visible('text=۲ نشانی ثبت‌شده')
        await page.locator('button:has-text("انتخاب به‌عنوان پیش‌فرض")').first().click()
        await page.locator('.address-card:first-child:has-text("مریم تست") .default-badge').waitFor()
        await page.locator('main button:has-text("حذف")').last().click()
        await page.locator('button:has-text("بله، حذف کن")').click()
        await t.visible('text=۱ نشانی ثبت‌شده')
        t.expect((await page.locator('.address-card:has-text("مریم تست")').count()) === 1, 'the wrong one is gone')
      }],
      ['personal info edit + validation', async (t, page) => {
        await t.goto('/account/personal-info')
        await page.locator('button:has-text("ویرایش اطلاعات")').click()
        await page.fill('#edit-fullname-input', 'سارا')
        await page.locator('button:has-text("ذخیره تغییرات")').click()
        await t.visible('[role=alert]')
        await page.fill('#edit-fullname-input', 'سارا احمدی‌نیا')
        await page.locator('button:has-text("ذخیره تغییرات")').click()
        await t.visible('text=اطلاعات کاربری با موفقیت به‌روزرسانی شد.')
        await t.visible('aside >> text=سارا احمدی‌نیا')
        await t.goto('/account')
        await t.visible('text=سلام، سارا عزیز')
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
        await askForCode(t, page, phones.typed)
        await t.visible(`text=${phones.typed.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d])}`)
        await t.visible('text=ارسال مجدد کد تا')
        await page.locator('button:has-text("تأیید و ورود به فسقلی")').click()
        await t.visible('text=لطفاً تمامی ارقام کد تأیید را وارد کنید.')
        const code = await customer.codeFor(phones.typed)
        await typeCode(page, code.replace(/^./, (d) => String((Number(d) + 1) % 10)))
        await t.visible('text=کد واردشده درست نیست')
        await typeCode(page, code)
        await page.waitForURL(/\/account\/orders$/, { timeout: 6000 })
        await t.visible('text=سفارشی در این وضعیت وجود ندارد.')
      }],
      ['signed in: the page of the number leads on', async (t, page) => {
        await t.goto('/auth/login?next=/account/addresses')
        await page.waitForURL(/\/account\/addresses$/)
        await t.goto('/auth/login?next=//example.com/')
        await page.waitForURL(/\/account$/)
      }],
    ],
  },
  {
    name: 'sign-in-page',
    expectsRefusals: true,
    empty: true,
    steps: [
      ['OTP typed the moment the page opens keeps every digit', async (t, page) => {
        await t.goto('/auth/login')
        await page.fill('#mobile-input', phones.edited)
        await page.locator('button:has-text("دریافت کد تأیید")').click()
        await page.locator('input.otp-digit').first().focus()
        await page.keyboard.type('123456', { delay: 60 }) // 360 ms in all, so a late focus() falls into it
        const typed = await page.locator('input.otp-digit').evaluateAll((all) => all.map((i) => i.value).join(''))
        t.expect(typed === '123456', `typed 123456, the page holds "${typed}"`)
      }],
      ['OTP "edit number" returns to login with number kept; the same number costs no second message', async (t, page) => {
        await page.locator('a:has-text("ویرایش شماره")').click()
        await page.waitForURL(/auth\/login/)
        t.expect((await page.inputValue('#mobile-input')) === phones.edited, 'number not kept')
        let asked = 0
        page.on('request', (r) => { if (r.url().endsWith('/auth/otp/request')) asked++ })
        await page.locator('button:has-text("دریافت کد تأیید")').click()
        await page.waitForURL(/auth\/otp/)
        t.expect(asked === 0, 'a second message was asked for')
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
        await page.route('**/api/v1/**', (r) => /\/(cart|auth)\b/.test(r.request().url()) ? r.fallback() : r.fulfill({ json: r.request().url().includes('/products') ? { items: [], total: 0, facets: null } : [{ slug: 'rompers', name: 'سرهمی و رامپر', productCount: 0, children: [] }] }))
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
