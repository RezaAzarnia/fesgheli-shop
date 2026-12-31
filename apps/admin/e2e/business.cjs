// The daily business: buying goods, suppliers, expenses. Started by with-api.mjs after orders.cjs.
const path = require('node:path'), { createRequire } = require('node:module'), { launch, watch, steps, expect, expected } = require('./kit.cjs')
const pg = createRequire(path.join(__dirname, '../../api/package.json'))('pg'), { PANEL, STATE_FILE } = process.env

async function main() {
  const browser = await launch(), page = watch(await (await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fa-IR', storageState: STATE_FILE })).newPage(), 'panel'); steps.page = () => page
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL }); await db.connect(); const row = async (q, ...v) => (await db.query(q, v)).rows[0]
  const main = page.locator('#view'), dialog = page.getByRole('dialog'), btn = (n, on = main) => on.getByRole('button', { name: n, exact: true }), toast = (t) => page.locator('#toast').getByText(t).waitFor()
  /** By the name above the box: the text of a label also has its hint. */
  const box = (name, on = dialog) => on.locator('.fld', { has: page.locator(':scope > span', { hasText: name }) }).locator('input,select,textarea').first()
  const { id: variant, sku } = await row(`SELECT v.id, v.sku FROM product_variants v JOIN products p ON p.id = v.product_id WHERE p.status = 'PUBLISHED' AND v.is_active ORDER BY v.sku LIMIT 1`)
  const now = async () => { const r = await row('SELECT s.on_hand, v.cost_irr::text AS cost FROM stock_levels s JOIN product_variants v ON v.id = s.variant_id WHERE v.id = $1', variant); return [r.on_hand, r.cost] }
  let before
  const list = [
    ['a supplier is written down and can be chosen', async () => {
      await page.goto(`${PANEL}/suppliers`); await btn('تأمین‌کننده‌ی تازه').first().click(); await box('نام').fill('بنکدار آزمایشی'); await box('تلفن').fill('۰۲۱۵۵۵۰۰۰۰'); await btn('ذخیره', dialog).click(); await main.getByText('بنکدار آزمایشی').waitFor()
    }],
    ['a purchase raises the stock and averages the buying price', async () => {
      before = await now(); await page.goto(`${PANEL}/purchases/new`); expect(await main.getByRole('button', { name: /^ثبت خرید/ }).isDisabled(), 'an empty purchase can be sent')
      await main.getByRole('searchbox', { name: 'پیدا کردن کالا' }).fill(sku); await main.locator('.found li').first().getByRole('button').waitFor(); await main.getByRole('searchbox', { name: 'پیدا کردن کالا' }).press('Enter'); const line = main.locator('.lines li'); await line.waitFor()
      await box('تعداد', line).fill('۱۰'); await box('خرید هر عدد', line).fill('۲۰۰٬۰۰۰'); await box('حمل و هزینه', main).fill('۱۰۰٬۰۰۰'); await box('تأمین‌کننده', main).selectOption({ label: 'بنکدار آزمایشی' }); await main.locator('.tot2').getByText('۲٬۱۰۰٬۰۰۰').waitFor()
      await box('روز خرید', main).fill('۱۴۰۵/۱۳/۱'); expect(await main.getByRole('button', { name: /^ثبت خرید/ }).isDisabled(), 'a day that does not exist can be sent'); const { shown } = await page.evaluate(() => ({ shown: new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'Asia/Tehran' }).formatToParts(new Date()).filter((x) => /year|month|day/.test(x.type)).sort((a, b) => 'ymd'.indexOf(a.type[0]) - 'ymd'.indexOf(b.type[0])).map((x) => parseInt(x.value, 10)).join('/') })); await box('روز خرید', main).fill(shown)
      await main.getByRole('button', { name: 'ثبت خرید ۱۰ عدد' }).click(); await toast('خرید ثبت شد'); await page.waitForURL(/purchases$/); const [n, cost] = await now(), old = before[1] === null || before[0] <= 0 ? null : BigInt(before[1]), want = old === null ? 2_100_000n : ((BigInt(before[0]) * old + 21_000_000n) / BigInt(before[0] + 10) + 5n) / 10n * 10n
      expect(n === before[0] + 10 && BigInt(cost) === want, `stock ${before[0]} -> ${n}, buying price ${cost} instead of ${want}`)
    }],
    ['the answer to a purchase is lost: the same request goes again, and it is booked once', async () => {
      const start = (await now())[0]; await page.goto(`${PANEL}/purchases/new`); await main.getByRole('searchbox', { name: 'پیدا کردن کالا' }).fill(sku); await main.locator('.found li').first().getByRole('button').waitFor(); await main.getByRole('searchbox', { name: 'پیدا کردن کالا' }).press('Enter'); await main.locator('.lines li').waitFor(); await box('تعداد', main.locator('.lines li')).fill('3')
      await page.route('**/api/v1/admin/purchases', async (r) => { if (r.request().method() !== 'POST') return r.continue(); await r.fetch(); await r.abort() }, { times: 1 }); await main.getByRole('button', { name: /^ثبت خرید/ }).click(); await main.getByText('معلوم نیست ثبت شده باشد').waitFor(); await btn('بررسی دوباره').click(); await toast('خرید ثبت شد'); if (!process.env.BROWSER) expected(/ERR_FAILED/)
      const got = (await now())[0]; expect(got === start + 3, `expected ${start + 3}, got ${got} (booked twice or never)`)
    }],
    ['a purchase by mistake is taken back with a reason', async () => {
      await page.goto(`${PANEL}/purchases`); await main.locator('.orders tbody tr').nth(1).locator('button.link').click(); await dialog.getByText('با هزینه‌ها').waitFor(); await btn('لغو این خرید', dialog).click(); const ask = page.getByRole('dialog', { name: 'لغو خرید' }); await box('دلیل', ask).fill('اشتباه ثبت شد'); await btn('خرید لغو شود', ask).click(); await toast('خرید لغو شد')
      await dialog.getByText('اشتباه ثبت شد').waitFor(); await btn('بستن', dialog).last().click(); await main.getByText('لغوشده').waitFor(); expect((await now())[0] === before[0] + 3, 'the stock did not go down')
    }],
    ['an expense is written, corrected and taken back; the sum follows', async () => {
      await page.goto(`${PANEL}/expenses`); await btn('هزینه‌ی تازه').click(); await box('نوع').selectOption({ label: 'بسته‌بندی' }); await box('عنوان').fill('جعبه و روبان'); await box('مبلغ').fill('۱۵۰٬۰۰۰'); await btn('ذخیره', dialog).click(); await main.locator('.tool .sum').getByText('۱۵۰٬۰۰۰').waitFor()
      await btn('ویرایش جعبه و روبان').click(); await box('مبلغ').fill('۱۸۰٬۰۰۰'); await btn('ذخیره', dialog).click(); await main.locator('.tool .sum').getByText('۱۸۰٬۰۰۰').waitFor()
      await btn('لغو جعبه و روبان').click(); await box('دلیل').fill('آزمایش بود'); await btn('لغو شود', dialog).click(); await main.locator('.tool .sum').getByText('۰', { exact: false }).waitFor(); await main.getByText('لغو شد: آزمایش بود').waitFor()
    }],
  ]
  list.stopAtFirst = true
  const ok = await steps(list); await db.end(); await browser.close(); process.exit(ok ? 0 : 1)
}
main().catch((e) => { console.error(e); process.exit(1) })
