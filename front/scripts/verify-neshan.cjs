const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');

function getEnv(filePath, key) {
  if (!fs.existsSync(filePath)) return '';
  const content = fs.readFileSync(filePath, 'utf8');
  const m = content.match(new RegExp(`^[ \\t]*${key}[ \\t]*=[ \\t]*([^\\r\\n#]*)`, 'm'));
  return m && m[1] ? m[1].trim() : '';
}

async function verify() {
  console.log('=== NESHAN MAPS INTEGRATION DIAGNOSTIC ===');
  
  const frontEnv = path.resolve(__dirname, '../.env.local');
  const backEnv = path.resolve(__dirname, '../../back/.env.local');

  const webMapKey = getEnv(frontEnv, 'VITE_NESHAN_MAP_KEY');
  const serviceKey = getEnv(backEnv, 'NESHAN_SERVICE_API_KEY');

  console.log('1. Configuration Check:');
  console.log('   - VITE_NESHAN_MAP_KEY configured:', Boolean(webMapKey), webMapKey ? `(length: ${webMapKey.length})` : '(EMPTY)');
  console.log('   - NESHAN_SERVICE_API_KEY configured:', Boolean(serviceKey), serviceKey ? `(length: ${serviceKey.length})` : '(EMPTY)');

  if (!webMapKey || !serviceKey) {
    console.log('\n[!] Missing credentials:');
    if (!webMapKey) console.log('   - Please provide VITE_NESHAN_MAP_KEY in front/.env.local');
    if (!serviceKey) console.log('   - Please provide NESHAN_SERVICE_API_KEY in back/.env.local');
    return;
  }

  console.log('\n2. Testing Backend Reverse Geocoding Proxy (v5)...');
  try {
    const res = await fetch('http://127.0.0.1:5173/api/neshan/geocode/reverse?lat=35.6892&lng=51.3890');
    console.log('   - HTTP Status:', res.status);
    const data = await res.json();
    console.log('   - Status:', data.status);
    console.log('   - Province:', data.province);
    console.log('   - City:', data.city);
    console.log('   - Neighborhood:', data.neighbourhood || data.neighborhood);
    console.log('   - Route/Street:', data.route_name || data.street);
    console.log('   - Formatted Address:', data.formatted_address || data.address);
  } catch (err) {
    console.log('   - Reverse geocoding test failed:', err.message);
  }

  console.log('\n3. Testing Backend Search API Proxy (v3)...');
  try {
    const res = await fetch('http://127.0.0.1:5173/api/neshan/geocode/search?term=' + encodeURIComponent('میدان ونک') + '&lat=35.6892&lng=51.3890');
    console.log('   - HTTP Status:', res.status);
    const data = await res.json();
    console.log('   - Status:', data.status);
    console.log('   - Results Count:', data.count || data.items?.length);
    if (data.items && data.items.length > 0) {
      console.log('   - First Result:', data.items[0].title, '-', data.items[0].address);
    }
  } catch (err) {
    console.log('   - Search test failed:', err.message);
  }

  console.log('\n4. Launching Browser for Map Rendering & Tile Acceptance...');
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  const networkLog = [];
  page.on('response', res => {
    const url = res.url();
    if (url.includes('neshan.org') || url.includes('/api/neshan')) {
      networkLog.push({ url: url.slice(0, 100), status: res.status() });
    }
  });

  try {
    // Seed cart to visit shipping page
    await page.goto('http://127.0.0.1:5173/');
    await page.evaluate(() => {
      localStorage.setItem('fesgholi_cart_v1', JSON.stringify([
        { product: { id: 'p1', title: 'سرهمی نوزادی', price: 295000, category: 'baby', images: ['/test.jpg'], inStock: true }, quantity: 1 }
      ]));
    });

    await page.goto('http://127.0.0.1:5173/checkout/shipping');
    await page.waitForLoadState('networkidle');

    // Click map button
    const mapBtn = page.locator('button:has-text("انتخاب موقعیت روی نقشه"), button:has-text("تغییر موقعیت روی نقشه")').first();
    await mapBtn.waitFor({ state: 'visible', timeout: 8000 });
    await mapBtn.click();
    console.log('   - Clicked "انتخاب موقعیت روی نقشه" button.');

    await page.waitForTimeout(4000);

    // Check canvas element
    const canvas = page.locator('.maplibregl-canvas');
    const isCanvasVisible = await canvas.isVisible().catch(() => false);
    console.log('   - MapLibre canvas visible:', isCanvasVisible);

    const tileRequests = networkLog.filter(n => n.url.includes('basemap') || n.url.includes('tile') || n.url.includes('poi'));
    console.log('   - Neshan Tile Requests captured:', tileRequests.length);
    tileRequests.slice(0, 5).forEach(t => console.log(`     → ${t.status} ${t.url}`));

    const unauthorized = networkLog.filter(n => n.status === 401 || n.status === 480);
    console.log('   - Unauthorized / 480 responses:', unauthorized.length);

    const shotPath = path.resolve(__dirname, '../e2e/artifacts/neshan-map-modal.png');
    await page.screenshot({ path: shotPath });
    console.log('   - Screenshot saved to', shotPath);

  } catch (err) {
    console.log('   - Browser test error:', err.message);
  } finally {
    await browser.close();
  }

  console.log('==========================================');
}

verify().catch(console.error);
