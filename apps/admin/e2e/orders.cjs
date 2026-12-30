// The orders of the shop: a way of sending made in the panel, a customer who buys, and what the staff does with it. Started by with-api.mjs after flow.cjs.
const path = require('node:path'), { createRequire } = require('node:module'), { launch, watch, steps, expect, expected, OUT } = require('./kit.cjs'), shopper = require('../../../front/e2e/customer.cjs')
const pg = createRequire(path.join(__dirname, '../../api/package.json'))('pg'), { PANEL, SHOP, STATE_FILE } = process.env, PASS = 'سه رود روشن 5146 در دشت'
const dg = (t) => String(t).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[+d])

async function main() {
  const browser = await launch(), at = { viewport: { width: 1440, height: 900 }, locale: 'fa-IR' }, page = watch(await (await browser.newContext({ ...at, storageState: STATE_FILE })).newPage(), 'panel'), shop = watch(await (await browser.newContext({ locale: 'fa-IR' })).newPage(), 'shop')
  let front = page; steps.page = () => front
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL }); await db.connect(); const row = async (q, ...v) => (await db.query(q, v)).rows[0]
  const main = page.locator('#view'), dialog = page.getByRole('dialog'), btn = (n, on = main) => on.getByRole('button', { name: n, exact: true }), toast = (t) => page.locator('#toast').getByText(t).waitFor()
  /** By the name above the box: the text of a label also has its hint. */
  const box = (name) => dialog.locator('.fld', { has: page.locator(':scope > span', { hasText: name }) }).locator('input,select,textarea').first()
  const { id: variant, price } = await row(`SELECT v.id, v.price_irr::text AS price FROM product_variants v JOIN products p ON p.id = v.product_id WHERE p.status = 'PUBLISHED' AND v.is_active ORDER BY v.sku LIMIT 1`)
  await db.query(`INSERT INTO inventory_movements (variant_id, delta, reason, operation_id, note) VALUES ($1, 20, 'RECEIPT', gen_random_uuid(), 'آزمون سفارش')`, [variant])
  const stock = async () => { const r = await row(`SELECT on_hand, reserved FROM stock_levels WHERE variant_id = $1`, variant); return [r.on_hand, r.reserved] }, state = async (n) => (await row('SELECT status FROM orders WHERE number = $1', n)).status
  let phone, address; const buy = async (outcome, qty = 1) => { await shopper.ask(shop, 'PUT', `/cart/items/${variant}`, { qty }); return shopper.order(shop, address, outcome) }
  const open = async (number, on = page) => { const id = (await row('SELECT id FROM orders WHERE number = $1', number)).id; await on.goto(`${PANEL}/orders/${id}`); await on.getByRole('heading', { level: 1 }).getByText(dg(number)).waitFor(); return id }
  const says = (t, on = main) => on.locator('h1 .st').getByText(t, { exact: true }).waitFor()
  /** A colleague: invited through the API by the owner who is signed in, then the pages of the invitation. */
  async function colleague(role) {
    const email = `${role}@shop.example`, made = await page.evaluate(async (body) => { const me = await (await fetch('/api/v1/admin/me')).json(), r = await fetch('/api/v1/admin/staff', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': me.csrfToken }, body: JSON.stringify(body) }); return { status: r.status, said: await r.json() } }, { email, fullName: `آزمون ${role}`, role })
    expect(made.status === 201, `the invitation: ${made.status} ${made.said.code}`)
    const p = watch(await (await browser.newContext(at)).newPage(), role); await p.goto(`${PANEL}/setup#${made.said.setupToken}`); await p.getByLabel('گذرواژه‌ی تازه', { exact: false }).fill(PASS); await p.getByLabel('تکرار گذرواژه').fill(PASS)
    await p.getByRole('button', { name: 'ساختن حساب' }).click(); await p.getByRole('button', { name: 'رفتن به ورود' }).click(); await p.getByLabel('ایمیل').fill(email); await p.getByLabel('گذرواژه').fill(PASS); await p.getByRole('button', { name: 'ورود', exact: true }).click(); await p.locator('.side:not(.side-m)').waitFor({ state: 'attached' })
    return p
  }
  let first, late
  const list = [
    ['without a way of sending the page says that nobody can buy; an empty price is not "free"', async () => {
      await page.goto(`${PANEL}/orders`); await main.getByText('هنوز سفارشی ثبت نشده است').waitFor(); await page.goto(`${PANEL}/settings/shipping`); await main.getByText('مشتری نمی‌تواند سفارش ثبت کند').waitFor()
      await btn('روش تازه').first().click(); await box('نام').fill('پست آزمایشی پنل'); const save = btn('ذخیره', dialog); expect(await save.isDisabled(), 'it can be saved without a price'); await box('هزینه (تومان)').fill('۴۵٫۵'); await dialog.getByText('یک عدد کامل به تومان بنویسید.').waitFor(); expect(await save.isDisabled(), 'half a toman')
      await box('هزینه (تومان)').fill('۴۵٬۰۰۰'); await box('استان').selectOption('تهران'); await box('شهر').fill('کرج آزمایشی'); await box('استان').selectOption(''); expect(await box('شهر').inputValue() === '', 'a city without its province'); await save.click(); await toast('روش ارسال ذخیره شد'); await main.getByText('پست آزمایشی پنل').waitFor(); await main.getByText('۴۵٬۰۰۰').waitFor()
      const r = await row(`SELECT price_irr::text AS p, free_over_irr AS f, province, city FROM shipping_methods`); expect(r.p === '450000' && r.f === null && r.province === null && r.city === null, JSON.stringify(r)); expect(await main.getByText('مشتری نمی‌تواند سفارش ثبت کند').count() === 0, 'it still says that nobody can buy')
    }],
    ['a customer buys, and the order stands in the panel with the money of the server', async () => {
      await shopper.stand(shop, SHOP); phone = await shopper.signIn(shop); address = (await shopper.saveAddress(shop)).id; const before = await stock(); first = await buy('PAID', 2)
      const now = await stock(); expect(now[0] === before[0] - 2 && now[1] === before[1], `stock ${before} → ${now}`); await page.goto(`${PANEL}/`); await main.getByText('سفارش تازه').waitFor(); await main.getByText(dg(first.number)).waitFor(); await page.goto(`${PANEL}/orders`); await main.getByRole('link', { name: dg(first.number) }).click(); await says('پرداخت‌شده')
      const total = (BigInt(price) * 2n + 450000n) / 10n; await main.locator('.tot2').getByText(total.toLocaleString('fa-IR')).waitFor(); await main.getByText('این پرداخت آزمایشی است').waitFor(); await main.getByText(dg(shopper.ADDRESS.phone)).waitFor(); await page.screenshot({ path: path.join(OUT, 'order.png'), fullPage: true })
    }],
    ['searching: a number with Persian digits, a name; the text stays out of the address', async () => {
      await page.goto(`${PANEL}/orders`); const s = page.getByLabel('جست‌وجو در همه‌ی سفارش‌ها'); for (const t of [dg(first.number.slice(-6)), 'سارا', dg(shopper.ADDRESS.phone)]) { await s.fill(t); await main.getByRole('link', { name: dg(first.number) }).waitFor() } expect(!decodeURIComponent(page.url()).includes('?'), page.url()); await s.fill('هیچ‌کس'); await main.getByText('سفارشی پیدا نشد').waitFor()
    }],
    ['the invoice on paper has the goods, the address and nothing of the panel', async () => {
      await open(first.number); await btn('چاپ فاکتور').waitFor(); expect(!(await page.locator('.paper').isVisible()), 'it is on the screen'); await page.emulateMedia({ media: 'print' }); const p = page.locator('.paper'); await p.waitFor(); expect(!(await main.isVisible()), 'the panel is printed too'); const t = await p.innerText(); for (const x of [dg(first.number), 'سارا آزمایشی', 'خیابان آزمایشی', 'آزمایشی است و پولی جابه‌جا نشده']) expect(t.includes(x), `without ${x}`); await page.screenshot({ path: path.join(OUT, 'invoice.png'), fullPage: true }); await page.emulateMedia({ media: null })
    }],
    ['a step whose answer is lost is done once, and the page shows where the order stands', async () => {
      const url = '**/api/v1/admin/orders/*/steps'; await page.route(url, async (r) => { await r.fetch(); await r.abort() }); await btn('شروع بسته‌بندی').click(); await main.getByText('پاسخ سرور نرسید').waitFor(); await says('در حال بسته‌بندی'); await page.unroute(url); if (!process.env.BROWSER) expected(/ERR_FAILED/)
      const n = await row(`SELECT count(*)::int AS n FROM order_status_history h JOIN orders o ON o.id = h.order_id WHERE o.number = $1 AND h.to_status = 'PROCESSING'`, first.number); expect(n.n === 1, `${n.n} times`)
    }],
    ['two people at one order: the second is told, and nothing is done twice', async () => {
      const two = watch(await page.context().newPage(), 'second'); await open(first.number, two); await btn('ارسال شد').click(); await btn('ارسال شد', dialog).click(); await toast('سفارش ارسال شد'); await says('ارسال‌شده')
      const v = two.locator('#view'); await v.getByRole('button', { name: 'ارسال شد', exact: true }).click(); await two.getByRole('dialog').getByRole('button', { name: 'ارسال شد', exact: true }).click(); await v.getByText('سفارش در این فاصله عوض شده بود').waitFor(); await says('ارسال‌شده', v); await two.close()
    }],
    ['the tracking code is written later, the customer sees it, and the order is delivered', async () => {
      await btn('نوشتن کد').click(); await box('کد رهگیری').fill('۱۲'); await btn('ذخیره', dialog).click(); await dialog.getByText('دست‌کم ۳ نویسه').waitFor(); await box('کد رهگیری').fill('۱۲۳۴۵۶۷۸۹۰'); await btn('ذخیره', dialog).click(); await toast('کد رهگیری ذخیره شد'); await main.getByText('1234567890', { exact: true }).waitFor()
      const seen = await shopper.ask(shop, 'GET', `/me/orders/${first.number}`); expect(seen.status === 'SHIPPED' && seen.trackingCode === '1234567890', JSON.stringify([seen.status, seen.trackingCode])); await btn('به دست مشتری رسید').click(); await btn('رسید', dialog).click(); await says('تحویل‌شده'); expect(await btn('لغو سفارش').count() === 0, 'a delivered order can be cancelled')
    }],
    ['a paid order is cancelled: the goods are back once, and what is owed is said', async () => {
      const before = await stock(), o = await buy('PAID'); await open(o.number); await btn('لغو سفارش').click(); expect(await btn('سفارش لغو شود', dialog).isDisabled(), 'without a reason'); await box('دلیل').fill('مشتری منصرف شد'); await btn('سفارش لغو شود', dialog).click(); await toast('سفارش لغو شد'); await says('لغوشده'); await main.getByText('باید به مشتری برگردد').waitFor(); await main.getByText('مشتری منصرف شد').waitFor()
      const now = await stock(); expect(now[0] === before[0] && now[1] === before[1], `stock ${before} → ${now}`); await page.goto(`${PANEL}/orders?stage=OWED`); await main.getByRole('link', { name: dg(o.number) }).waitFor(); expect(!JSON.stringify(await shopper.ask(shop, 'GET', `/me/orders/${o.number}`)).includes('منصرف'), 'the customer sees the reason')
    }],
    ['no answer of the gateway: cancelling needs a second, plain decision', async () => {
      const before = await stock(); late = await buy('SILENT'); await open(late.number); await says('در انتظار پرداخت'); await btn('لغو سفارش').click(); await box('دلیل').fill('درگاه جواب نمی‌دهد'); expect(await btn('با این حال لغو شود', dialog).count() === 0, 'offered beforehand'); await btn('سفارش لغو شود', dialog).click()
      await dialog.getByText('درگاه هنوز نگفته است').waitFor(); expect(await state(late.number) === 'PENDING_PAYMENT', 'cancelled without the decision'); await btn('با این حال لغو شود', dialog).click(); await toast('سفارش لغو شد'); await says('لغوشده'); expect(String(await stock()) === String(before), 'the goods are not free')
    }],
    ['money that arrives after that is not lost: the order waits for a person, who accepts it', async () => {
      await db.query(`UPDATE test_gateway_payments SET outcome = 'PAID' WHERE token = $1`, [late.token]) /* the bank speaks after all */; await btn('پرسیدن از درگاه').click(); await says('بررسی پرداخت'); await page.goto(`${PANEL}/orders`); await main.getByText('باید کسی تصمیم بگیرد').waitFor(); await btn('دیدن').click(); await main.getByRole('link', { name: dg(late.number) }).click()
      const before = await stock(); await btn('پذیرفتن پرداخت').click(); await btn('می‌پذیرم', dialog).click(); await toast('پرداخت پذیرفته شد'); await says('پرداخت‌شده'); const now = await stock(); expect(now[0] === before[0] - 1, `stock ${before} → ${now}`)
    }],
    ['the store room prepares and sends, and sees neither payments nor "cancel"', async () => {
      const p = front = await colleague('warehouse'), v = p.locator('#view'); await open(late.number, p); await v.getByText('خیابان آزمایشی').waitFor(); expect(await v.getByRole('heading', { name: 'پرداخت', exact: true }).count() === 0 && await v.getByRole('button', { name: 'لغو سفارش' }).count() === 0, 'more than its rights'); await v.getByRole('button', { name: 'شروع بسته‌بندی' }).click(); await says('در حال بسته‌بندی', v); await v.getByText('آزمون warehouse').waitFor(); front = page
    }],
    ['somebody without the right to personal data sees no phone, no street and no invoice', async () => {
      const p = front = await colleague('finance'), v = p.locator('#view'); await open(late.number, p); await v.getByRole('heading', { name: 'پرداخت', exact: true }).waitFor(); await v.getByText('تلفن و نشانی کامل در دسترسی شما نیست').waitFor(); const t = await p.locator('body').innerText(); expect(!t.includes(dg(shopper.ADDRESS.phone)) && !t.includes('خیابان آزمایشی') && await v.getByRole('button', { name: 'چاپ فاکتور' }).count() === 0 && await p.locator('.paper').count() === 0, 'personal data is there'); expect(await v.getByRole('button', { name: 'شروع بسته‌بندی' }).count() === 0, 'a step'); front = page
    }],
    ['a way of sending that is switched off is not offered any more, and all of it is in the audit trail', async () => {
      await page.goto(`${PANEL}/settings/shipping`); await main.getByRole('button', { name: 'ویرایش پست آزمایشی پنل' }).click(); await dialog.getByText('مشتری این روش را می‌بیند').click(); await btn('ذخیره', dialog).click(); await main.getByText('مشتری نمی‌تواند سفارش ثبت کند').waitFor(); const q = await shopper.ask(shop, 'GET', `/checkout?addressId=${address}`); expect(q.methods.length === 0, 'still offered')
      await page.goto(`${PANEL}/audit`); for (const t of ['جلو بردن سفارش', 'لغو سفارش', 'پذیرفتن پرداخت سفارش', 'ساختن روش ارسال', 'ویرایش روش ارسال']) await main.getByText(t, { exact: true }).first().waitFor()
    }],
  ]
  list.stopAtFirst = true
  const ok = await steps(list); await db.end(); await browser.close(); process.exit(ok ? 0 : 1)
}
main().catch((e) => { console.error(e); process.exit(1) })
