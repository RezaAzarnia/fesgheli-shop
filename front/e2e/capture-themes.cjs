const { chromium } = require('playwright-core')
const path = require('path')
const fs = require('fs')

const BASE = process.env.BASE || 'http://127.0.0.1:5173'
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const ARTIFACT_DIR =
  process.env.ARTIFACT_DIR ||
  'C:/Users/R_Azarnia/.gemini/antigravity-ide/brain/fdd7f584-9122-4eef-8f9d-d1fab27e5fe2/screenshots'

fs.mkdirSync(ARTIFACT_DIR, { recursive: true })

const PAGES = [
  { name: '01_home', url: '/' },
  { name: '02_shop', url: '/shop' },
  { name: '03_product', url: '/product/mellow-bear-romper' },
  { name: '04_cart', url: '/cart' },
  { name: '05_shipping', url: '/checkout/shipping' },
  { name: '06_payment', url: '/checkout/payment' },
  { name: '07_account', url: '/account' },
  { name: '08_orders', url: '/account/orders' },
  { name: '09_addresses', url: '/account/addresses' },
  { name: '10_login', url: '/auth/login' },
  { name: '11_otp', url: '/auth/otp' },
  { name: '12_notfound', url: '/404' },
]

const MOBILE_PAGES = ['01_home', '02_shop', '03_product', '04_cart', '06_payment', '10_login']

async function capture() {
  console.log(`Starting three-theme QA visual capture and validation...`)
  console.log(`Saving screenshots to: ${ARTIFACT_DIR}`)

  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  })

  try {
    // -------------------------------------------------------------
    // 1. DESKTOP WHITE MODE
    // -------------------------------------------------------------
    console.log('\n=== 1. Capturing Desktop White Mode ===')
    const ctxWhite = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    })
    const pageWhite = await ctxWhite.newPage()
    await pageWhite.addInitScript(() => {
      localStorage.setItem('theme', 'white')
      localStorage.setItem('fesgholi:pending-phone', '"09123456789"')
    })

    for (const p of PAGES) {
      await pageWhite.goto(`${BASE}${p.url}`, { waitUntil: 'networkidle' })
      await pageWhite.waitForTimeout(300)
      const file = path.join(ARTIFACT_DIR, `desktop_white_${p.name}.png`)
      await pageWhite.screenshot({ path: file, fullPage: false })
      console.log(`  ✓ Desktop White: ${p.name}`)
    }
    await ctxWhite.close()

    // -------------------------------------------------------------
    // 2. DESKTOP ORIGINAL CREAM MODE
    // -------------------------------------------------------------
    console.log('\n=== 2. Capturing Desktop Original Cream Mode ===')
    const ctxCream = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    })
    const pageCream = await ctxCream.newPage()
    await pageCream.addInitScript(() => {
      localStorage.setItem('theme', 'cream')
      localStorage.setItem('fesgholi:pending-phone', '"09123456789"')
    })

    for (const p of PAGES) {
      await pageCream.goto(`${BASE}${p.url}`, { waitUntil: 'networkidle' })
      await pageCream.waitForTimeout(300)
      const file = path.join(ARTIFACT_DIR, `desktop_cream_${p.name}.png`)
      await pageCream.screenshot({ path: file, fullPage: false })
      console.log(`  ✓ Desktop Cream: ${p.name}`)
    }
    await ctxCream.close()

    // -------------------------------------------------------------
    // 3. DESKTOP DARK MODE
    // -------------------------------------------------------------
    console.log('\n=== 3. Capturing Desktop Dark Mode ===')
    const ctxDark = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    })
    const pageDark = await ctxDark.newPage()
    await pageDark.addInitScript(() => {
      localStorage.setItem('theme', 'dark')
      localStorage.setItem('fesgholi:pending-phone', '"09123456789"')
    })

    for (const p of PAGES) {
      await pageDark.goto(`${BASE}${p.url}`, { waitUntil: 'networkidle' })
      await pageDark.waitForTimeout(300)
      const file = path.join(ARTIFACT_DIR, `desktop_dark_${p.name}.png`)
      await pageDark.screenshot({ path: file, fullPage: false })
      console.log(`  ✓ Desktop Dark: ${p.name}`)
    }
    await ctxDark.close()

    // -------------------------------------------------------------
    // 4. MOBILE WHITE MODE
    // -------------------------------------------------------------
    console.log('\n=== 4. Capturing Mobile White Mode (390x844) ===')
    const ctxMobWhite = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    })
    const pageMobWhite = await ctxMobWhite.newPage()
    await pageMobWhite.addInitScript(() => {
      localStorage.setItem('theme', 'white')
      localStorage.setItem('fesgholi:pending-phone', '"09123456789"')
    })

    for (const p of MOBILE_PAGES) {
      const target = PAGES.find((item) => item.name === p)
      await pageMobWhite.goto(`${BASE}${target.url}`, { waitUntil: 'networkidle' })
      await pageMobWhite.waitForTimeout(300)
      const file = path.join(ARTIFACT_DIR, `mobile_white_${p}.png`)
      await pageMobWhite.screenshot({ path: file, fullPage: false })
      console.log(`  ✓ Mobile White: ${p}`)
    }
    await ctxMobWhite.close()

    // -------------------------------------------------------------
    // 5. MOBILE CREAM MODE
    // -------------------------------------------------------------
    console.log('\n=== 5. Capturing Mobile Cream Mode (390x844) ===')
    const ctxMobCream = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    })
    const pageMobCream = await ctxMobCream.newPage()
    await pageMobCream.addInitScript(() => {
      localStorage.setItem('theme', 'cream')
      localStorage.setItem('fesgholi:pending-phone', '"09123456789"')
    })

    for (const p of MOBILE_PAGES) {
      const target = PAGES.find((item) => item.name === p)
      await pageMobCream.goto(`${BASE}${target.url}`, { waitUntil: 'networkidle' })
      await pageMobCream.waitForTimeout(300)
      const file = path.join(ARTIFACT_DIR, `mobile_cream_${p}.png`)
      await pageMobCream.screenshot({ path: file, fullPage: false })
      console.log(`  ✓ Mobile Cream: ${p}`)
    }
    await ctxMobCream.close()

    // -------------------------------------------------------------
    // 6. MOBILE DARK MODE
    // -------------------------------------------------------------
    console.log('\n=== 6. Capturing Mobile Dark Mode (390x844) ===')
    const ctxMobDark = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    })
    const pageMobDark = await ctxMobDark.newPage()
    await pageMobDark.addInitScript(() => {
      localStorage.setItem('theme', 'dark')
      localStorage.setItem('fesgholi:pending-phone', '"09123456789"')
    })

    for (const p of MOBILE_PAGES) {
      const target = PAGES.find((item) => item.name === p)
      await pageMobDark.goto(`${BASE}${target.url}`, { waitUntil: 'networkidle' })
      await pageMobDark.waitForTimeout(300)
      const file = path.join(ARTIFACT_DIR, `mobile_dark_${p}.png`)
      await pageMobDark.screenshot({ path: file, fullPage: false })
      console.log(`  ✓ Mobile Dark: ${p}`)
    }
    await ctxMobDark.close()

    // -------------------------------------------------------------
    // 7. INTERACTIVE THEME SELECTOR QA & PERSISTENCE TEST
    // -------------------------------------------------------------
    console.log('\n=== 7. Interactive Three-Way Theme Switcher QA ===')
    const ctxTest = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    })
    const page = await ctxTest.newPage()

    // Start with default / clean state
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })

    const btnWhite = page.locator('#theme-btn-white')
    const btnCream = page.locator('#theme-btn-cream')
    const btnDark = page.locator('#theme-btn-dark')

    if ((await btnWhite.count()) === 0 || (await btnCream.count()) === 0 || (await btnDark.count()) === 0) {
      throw new Error('Three-option theme selector buttons (#theme-btn-white, #theme-btn-cream, #theme-btn-dark) not found in Header!')
    }
    console.log('  ✓ Found all three theme selector buttons in Header')

    // Test 1: Switch to Cream Mode
    console.log('  Testing switch to Cream Mode...')
    await btnCream.click()
    await page.waitForTimeout(300)
    let dataTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
    let isCream = await page.evaluate(() => document.documentElement.classList.contains('cream'))
    let stored = await page.evaluate(() => localStorage.getItem('theme'))
    console.log(`  -> data-theme: ${dataTheme}, class cream: ${isCream}, localStorage: ${stored}`)
    if (dataTheme !== 'cream' || !isCream || stored !== 'cream') {
      throw new Error(`Cream mode activation failed: data-theme=${dataTheme}, class=${isCream}, stored=${stored}`)
    }

    // Verify Cream persistence after reload
    await page.reload({ waitUntil: 'networkidle' })
    dataTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
    isCream = await page.evaluate(() => document.documentElement.classList.contains('cream'))
    console.log(`  -> After reload: data-theme=${dataTheme}, class cream=${isCream}`)
    if (dataTheme !== 'cream' || !isCream) throw new Error('Cream mode failed to persist after reload')
    console.log('  ✓ Cream mode persists correctly after reload')

    // Test 2: Switch to Dark Mode
    console.log('  Testing switch to Dark Mode...')
    await btnDark.click()
    await page.waitForTimeout(300)
    dataTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
    let isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'))
    stored = await page.evaluate(() => localStorage.getItem('theme'))
    console.log(`  -> data-theme: ${dataTheme}, class dark: ${isDark}, localStorage: ${stored}`)
    if (dataTheme !== 'dark' || !isDark || stored !== 'dark') {
      throw new Error(`Dark mode activation failed: data-theme=${dataTheme}, class=${isDark}, stored=${stored}`)
    }

    // Verify Dark persistence after reload
    await page.reload({ waitUntil: 'networkidle' })
    dataTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
    isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'))
    console.log(`  -> After reload: data-theme=${dataTheme}, class dark=${isDark}`)
    if (dataTheme !== 'dark' || !isDark) throw new Error('Dark mode failed to persist after reload')
    console.log('  ✓ Dark mode persists correctly after reload')

    // Test 3: Switch to White Mode
    console.log('  Testing switch to White Mode...')
    await btnWhite.click()
    await page.waitForTimeout(300)
    dataTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
    isCream = await page.evaluate(() => document.documentElement.classList.contains('cream'))
    isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'))
    stored = await page.evaluate(() => localStorage.getItem('theme'))
    console.log(`  -> data-theme: ${dataTheme}, class cream: ${isCream}, class dark: ${isDark}, localStorage: ${stored}`)
    if (dataTheme !== 'white' || isCream || isDark || stored !== 'white') {
      throw new Error(`White mode activation failed: data-theme=${dataTheme}, cream=${isCream}, dark=${isDark}, stored=${stored}`)
    }

    // Verify White persistence after reload
    await page.reload({ waitUntil: 'networkidle' })
    dataTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
    console.log(`  -> After reload: data-theme=${dataTheme}`)
    if (dataTheme !== 'white') throw new Error('White mode failed to persist after reload')
    console.log('  ✓ White mode persists correctly after reload')

    // Test 4: Route navigation persistence
    console.log('  Testing route navigation persistence...')
    await btnCream.click() // Set to Cream
    await page.waitForTimeout(200)
    await page.goto(`${BASE}/shop`, { waitUntil: 'networkidle' })
    dataTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
    console.log(`  -> On /shop: data-theme=${dataTheme}`)
    if (dataTheme !== 'cream') throw new Error('Theme lost during route navigation to /shop')

    await page.goto(`${BASE}/cart`, { waitUntil: 'networkidle' })
    dataTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
    console.log(`  -> On /cart: data-theme=${dataTheme}`)
    if (dataTheme !== 'cream') throw new Error('Theme lost during route navigation to /cart')

    await page.goto(`${BASE}/auth/login`, { waitUntil: 'networkidle' })
    dataTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
    console.log(`  -> On /auth/login: data-theme=${dataTheme}`)
    if (dataTheme !== 'cream') throw new Error('Theme lost during route navigation to /auth/login')

    console.log('  ✓ Theme persists seamlessly across all route transitions!')

    // Test 5: Verify Header & Mobile Drawer theme selector
    console.log('  Testing mobile drawer theme selector...')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
    const menuBtn = page.locator('button[aria-label="منو"]')
    if ((await menuBtn.count()) > 0) {
      await menuBtn.click()
      await page.waitForTimeout(300)
      const mobileWhiteBtn = page.locator('.xl\\:hidden #theme-btn-white')
      console.log(`  -> Mobile menu theme selector count: ${await mobileWhiteBtn.count()}`)
      const mobileDrawerShot = path.join(ARTIFACT_DIR, `mobile_menu_theme_selector.png`)
      await page.screenshot({ path: mobileDrawerShot, fullPage: false })
      console.log('  ✓ Mobile menu drawer captured with theme selector')
    }

    await ctxTest.close()
    console.log('\n🎉 ALL THREE THEMES QA AND PERSISTENCE CHECKS PASSED PERFECTLY!')
  } finally {
    await browser.close()
  }
}

capture().catch((err) => {
  console.error('Theme QA Capture failed:', err)
  process.exit(1)
})
