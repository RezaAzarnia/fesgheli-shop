const { chromium } = require('playwright-core')
const path = require('path')
const fs = require('fs')

const BASE = process.env.BASE || 'http://127.0.0.1:5173'
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const ARTIFACT_DIR = process.env.ARTIFACT_DIR || 'C:/Users/R_Azarnia/.gemini/antigravity-ide/brain/11d07e40-0a2c-422a-b747-c0ec2463043f/screenshots'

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

async function capture() {
  console.log(`Starting theme QA screenshot capture...`);
  console.log(`Saving to: ${ARTIFACT_DIR}`);

  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  })

  try {
    // 1. Desktop Light (White Mode)
    console.log('\n--- Capturing Desktop Light (White Mode) ---');
    const ctxLight = await browser.newContext({
      viewport: { width: 1440, height: 900 }
    });
    const pageLight = await ctxLight.newPage();
    // Seed initial theme to light
    await pageLight.addInitScript(() => {
      localStorage.setItem('theme', 'light');
      localStorage.setItem('fesgholi:pending-phone', '"09123456789"');
    });

    for (const p of PAGES) {
      await pageLight.goto(`${BASE}${p.url}`, { waitUntil: 'networkidle' });
      await pageLight.waitForTimeout(300);
      const file = path.join(ARTIFACT_DIR, `desktop_light_${p.name}.png`);
      await pageLight.screenshot({ path: file, fullPage: false });
      console.log(`  ✓ Desktop Light: ${p.name}`);
    }

    // Test Theme Switcher Toggle on Desktop
    console.log('\n--- Testing Theme Switcher on Header ---');
    await pageLight.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    const toggleBtn = pageLight.locator('#theme-toggle-btn');
    if (await toggleBtn.count() > 0) {
      console.log('  Found #theme-toggle-btn in Header. Clicking to switch to Dark Mode...');
      await toggleBtn.click();
      await pageLight.waitForTimeout(400);
      const isDark = await pageLight.evaluate(() => document.documentElement.classList.contains('dark'));
      const storedTheme = await pageLight.evaluate(() => localStorage.getItem('theme'));
      console.log(`  Dark class present: ${isDark}, LocalStorage theme: ${storedTheme}`);
      if (!isDark || storedTheme !== 'dark') {
        throw new Error('Theme toggle failed to activate dark mode or save to localStorage');
      }

      // Verify persistence across reload
      await pageLight.reload({ waitUntil: 'networkidle' });
      const persistsDark = await pageLight.evaluate(() => document.documentElement.classList.contains('dark'));
      console.log(`  Persistence after reload: ${persistsDark}`);
      if (!persistsDark) throw new Error('Theme did not persist after reload');

      // Toggle back to light
      await toggleBtn.click();
      await pageLight.waitForTimeout(400);
      const isLightAgain = await pageLight.evaluate(() => !document.documentElement.classList.contains('dark'));
      console.log(`  Toggled back to light: ${isLightAgain}`);
    } else {
      console.warn('  Warning: #theme-toggle-btn not found in header');
    }
    await ctxLight.close();

    // 2. Desktop Dark Mode
    console.log('\n--- Capturing Desktop Dark Mode ---');
    const ctxDark = await browser.newContext({
      viewport: { width: 1440, height: 900 }
    });
    const pageDark = await ctxDark.newPage();
    await pageDark.addInitScript(() => {
      localStorage.setItem('theme', 'dark');
      localStorage.setItem('fesgholi:pending-phone', '"09123456789"');
    });

    for (const p of PAGES) {
      await pageDark.goto(`${BASE}${p.url}`, { waitUntil: 'networkidle' });
      await pageDark.waitForTimeout(300);
      const file = path.join(ARTIFACT_DIR, `desktop_dark_${p.name}.png`);
      await pageDark.screenshot({ path: file, fullPage: false });
      console.log(`  ✓ Desktop Dark: ${p.name}`);
    }
    await ctxDark.close();

    // 3. Mobile Light Mode (390x844)
    console.log('\n--- Capturing Mobile Light (White Mode) ---');
    const ctxMobLight = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true
    });
    const pageMobLight = await ctxMobLight.newPage();
    await pageMobLight.addInitScript(() => {
      localStorage.setItem('theme', 'light');
      localStorage.setItem('fesgholi:pending-phone', '"09123456789"');
    });

    for (const p of ['01_home', '02_shop', '03_product', '04_cart', '06_payment', '10_login']) {
      const target = PAGES.find(item => item.name === p);
      await pageMobLight.goto(`${BASE}${target.url}`, { waitUntil: 'networkidle' });
      await pageMobLight.waitForTimeout(300);
      const file = path.join(ARTIFACT_DIR, `mobile_light_${p}.png`);
      await pageMobLight.screenshot({ path: file, fullPage: false });
      console.log(`  ✓ Mobile Light: ${p}`);
    }
    await ctxMobLight.close();

    // 4. Mobile Dark Mode (390x844)
    console.log('\n--- Capturing Mobile Dark Mode ---');
    const ctxMobDark = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true
    });
    const pageMobDark = await ctxMobDark.newPage();
    await pageMobDark.addInitScript(() => {
      localStorage.setItem('theme', 'dark');
      localStorage.setItem('fesgholi:pending-phone', '"09123456789"');
    });

    for (const p of ['01_home', '02_shop', '03_product', '04_cart', '06_payment', '10_login']) {
      const target = PAGES.find(item => item.name === p);
      await pageMobDark.goto(`${BASE}${target.url}`, { waitUntil: 'networkidle' });
      await pageMobDark.waitForTimeout(300);
      const file = path.join(ARTIFACT_DIR, `mobile_dark_${p}.png`);
      await pageMobDark.screenshot({ path: file, fullPage: false });
      console.log(`  ✓ Mobile Dark: ${p}`);
    }
    await ctxMobDark.close();

    console.log('\nAll captures and theme validations completed successfully!');
  } finally {
    await browser.close();
  }
}

capture().catch((err) => {
  console.error('Capture error:', err);
  process.exit(1);
});
