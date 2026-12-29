// The shop shows the texts that are recorded (docs/modules/shop-texts.md). with-api.mjs records them in the test database before this suite.
const { run } = require('./runner.cjs')

const steps = [
  ['home: announcement, opening, benefits, services, Instagram', async (t, page) => {
    const said = await (await page.request.get(`${t.BASE}/api/v1/shop-texts`)).json()
    t.expect(said.benefits.length === 3 && said.announcement, 'nothing is recorded')
    await t.goto('/')
    for (const text of [said.announcement, said.heroBadge, said.heroText, said.footerAbout, `@${said.instagram}`, ...said.benefits.map((b) => b.text), ...said.services.flatMap((s) => [s.title, s.text])]) await t.visible(`text=${text}`)
    t.expect((await page.locator('header b.injected').count()) === 0, 'a text became HTML')
  }],
  ['product and contact page', async (t) => {
    await t.goto('/product/mellow-bear-romper')
    await t.visible('main >> text=متن زیر دکمه خرید')
    await t.goto('/contact')
    for (const href of ['tel:02100000000', 'mailto:shop@example.test', 'https://instagram.com/example.shop']) await t.visible(`main a[href="${href}"]`)
  }],
  ['nothing is wider than the screen', async (t, page) => {
    for (const route of ['/', '/contact', '/product/mellow-bear-romper']) {
      await t.goto(route)
      await t.visible('footer >> text=عنوان 4')
      t.expect((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, route)
    }
  }],
]
run([{ name: 'texts-desktop', steps }, { name: 'texts-mobile', viewport: { width: 390, height: 844 }, steps }], { hardLimitMs: 60000 })
