// What a customer has before a suite begins: a cart, an account, an address, orders. All of it through the API, from the page itself, with the
// cookies and the token a customer has. The suites "checkout" and "account" do the same by hand, with the mouse.
const fs = require('fs')

/** The cart most suites begin with: three goods. */
const THREE = [['wooden-button-waffle-romper', 'ماسه گرم', '۳ تا ۶ ماه'], ['hazelnut-bear-romper', 'کرم استخوانی', '۶ تا ۱۲ ماه'], ['velvet-bow-party-dress', 'صورتی ملایم', '۱۲ تا ۱۸ ماه']]
const ADDRESS = { title: 'خانه آزمایشی', recipient: 'سارا آزمایشی', phone: '09120000000', province: 'تهران', city: 'تهران', street: 'خیابان آزمایشی، پلاک ۱', postalCode: '1234567890', note: null, lat: null, lng: null }
/** Another number for each use: a number may only get a few messages in an hour, also over several runs. */
const newPhone = () => `0912${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`

/** From the origin of the shop, or the browser keeps no cookie. Not from one of its pages: they ask questions of their own. */
const stand = (page, base) => page.goto(`${base}/favicon.svg`)
async function ask(page, method, path, body, headers = {}) {
  const r = await page.evaluate(async ([method, path, body, headers]) => {
    const csrf = method === 'GET' ? null : (await (await fetch('/api/v1/auth/session')).json()).csrfToken
    const res = await fetch(`/api/v1${path}`, { method, body: body && JSON.stringify(body), headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(csrf ? { 'X-CSRF-Token': csrf } : {}), ...headers } })
    return { status: res.status, said: await res.json().catch(() => null) }
  }, [method, path, body, headers])
  if (r.status >= 300) throw new Error(`${method} ${path} was answered with ${r.status} ${r.said?.code}`)
  return r.said
}
/** The last code sent to this number. No message leaves the computer: the server writes it to a file of this run. */
async function codeFor(phone) {
  for (let i = 0; i < 40; i++) {
    const line = fs.existsSync(process.env.SMS_SANDBOX_FILE) && fs.readFileSync(process.env.SMS_SANDBOX_FILE, 'utf8').split('\n').filter((l) => l.includes(` +98${phone.slice(1)} `)).at(-1)
    if (line) return line.trim().split(' ')[2]
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error(`no message for ${phone}`)
}
async function signIn(page, phone = newPhone()) {
  const { challenge } = await ask(page, 'POST', '/auth/otp/request', { phone })
  await ask(page, 'POST', '/auth/otp/verify', { phone, challenge, code: await codeFor(phone) })
  return phone
}
async function fillCart(page, goods = THREE) {
  for (const [slug, color, size] of goods) {
    const p = await ask(page, 'GET', `/products/${slug}`), code = p.colors.find((c) => c.name === color)?.code
    const v = p.variants.find((x) => x.color === code && x.size === size)
    if (!v) throw new Error(`${slug} is not sold in ${color}, ${size}`)
    await ask(page, 'PUT', `/cart/items/${v.id}`, { qty: 1 })
  }
}
const saveAddress = (page, other = {}) => ask(page, 'POST', '/me/addresses', { ...ADDRESS, ...other })
/** Orders what is in the cart; outcome: what the test gateway is told, or nothing. */
async function order(page, addressId, outcome) {
  const q = await ask(page, 'GET', `/checkout?addressId=${addressId}`), methodId = q.methods[0].id
  const { totalIrr } = await ask(page, 'GET', `/checkout?addressId=${addressId}&methodId=${methodId}`)
  const placed = await ask(page, 'POST', '/checkout/orders', { addressId, methodId, expectedTotalIrr: totalIrr, termsAccepted: true }, { 'Idempotency-Key': await page.evaluate(() => crypto.randomUUID()) })
  const token = placed.payUrl.split('/').at(-1)
  if (outcome) {
    await ask(page, 'POST', `/payments/test-gateway/${token}`, { outcome })
    await ask(page, 'POST', `/me/orders/${placed.number}/payment/check`)
  }
  return { number: placed.number, token, methodId }
}

module.exports = { ADDRESS, stand, ask, codeFor, signIn, fillCart, saveAddress, order, newPhone }
