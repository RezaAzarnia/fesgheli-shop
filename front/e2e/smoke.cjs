// Smoke test: the app boots, renders the ui/index chrome and navigates client-side.
const { run } = require('./runner.cjs')

run(
  [
    {
      name: 'smoke',
      steps: [
        ['homepage loads with header, hero and footer', async (t) => {
          await t.goto('/')
          await t.visible('header >> text=فسقلی')
          await t.visible('h1:has-text("دنیای لطیف لباس‌های")')
          await t.visible('footer >> text=خدمات مشتریان')
        }],
        ['client-side navigation via header nav', async (t, page) => {
          await page.locator('header nav a:has-text("فروشگاه")').click()
          await page.waitForURL(/\/shop$/)
          await t.visible('h1:has-text("فروشگاه فسقلی")')
        }],
      ],
    },
  ],
  { hardLimitMs: 45000 },
)
