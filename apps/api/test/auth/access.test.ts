import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Controller, Get, Module } from '@nestjs/common'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { CustomerOnly, RouteRules, Staff } from '../../src/access/access.js'
import { DEFAULT_ROLES, type Permission } from '../../src/access/permissions.js'
import { buildOpenApi, createApp } from '../../src/app.js'
import { testEnv, capture } from '../helpers/app.js'
import { ADMIN, age, type Client, type Person, SHOP, World } from '../helpers/auth.js'
import request from 'supertest'

let w: World, customer: Client
const people: Record<string, Person> = {}
const ROLES = [...Object.keys(DEFAULT_ROLES), 'owner']
/** Exports do not exist yet. This stands for them: a read that needs a fresh second factor. */
@Controller({ path: 'admin/lab-export', version: '1' }) class LabExport { @Get() @Staff('customers.export') get() { return { ok: true } } }
@Module({ controllers: [LabExport] }) class LabExportModule {}
beforeAll(async () => {
  w = await World.start({ MEDIA_ROOT: join(tmpdir(), 'nothing-is-written-here') }, { imports: [LabExportModule] }); customer = (await w.customer()).client
  for (const r of ROLES) people[r] = await w.staff(r)
}, 60_000)
afterAll(() => w.app.close())

const ID = '3f0c2a52-6b1e-4d1c-9a51-0f5b7a3f8f11'
type Method = 'get' | 'post' | 'put' | 'delete'
/** Every real route, taken from the running application, not from a list that someone must remember to update. */
const routes = () => Object.entries(buildOpenApi(w.app).paths).flatMap(([path, ops]) => Object.keys(ops).map((m) => ({ method: m as Method, path: path.replace('/api/v1', '').replace(/\{id\}/g, ID).replace('{code}', 'nobody'), raw: path })))
  .filter((r) => r.raw.startsWith('/api/v1') && !r.raw.includes('lab-export'))
const PUBLIC = ['get /meta', 'get /products', 'get /products/{slug}', 'get /products/{slug}/related', 'get /categories', 'get /collections', 'get /collections/{slug}', 'get /redirects', 'get /sitemap.xml', 'get /shop-texts', `get /media/products/${ID}/{file}`, 'post /auth/otp/request', 'post /auth/otp/verify', 'get /auth/session', 'get /cart', 'put /cart/items/{variantId}', 'delete /cart/items/{variantId}', 'get /payments/test-gateway/{token}', 'post /payments/test-gateway/{token}', 'post /admin/auth/login', 'post /admin/auth/mfa', 'post /admin/auth/setup/info', 'post /admin/auth/setup/finish']
const NEEDS: Record<string, Permission> = {
  'get /admin/staff': 'staff.manage', 'post /admin/staff': 'staff.manage', [`put /admin/staff/${ID}/role`]: 'staff.manage', [`post /admin/staff/${ID}/suspend`]: 'staff.manage', [`post /admin/staff/${ID}/reset-access`]: 'staff.manage',
  'get /admin/dashboard': 'dashboard.read', 'get /admin/shop-texts': 'settings.write', 'put /admin/shop-texts': 'settings.write',
  'get /admin/roles': 'roles.manage', 'put /admin/roles/nobody/permissions': 'roles.manage', [`post /admin/customers/${ID}/block`]: 'customers.manage', [`post /admin/customers/${ID}/unblock`]: 'customers.manage',
  'get /admin/audit': 'audit.read', 'get /admin/security-events': 'audit.read',
  ...Object.fromEntries(['brands', 'colors', 'size-guides', 'size-systems', 'attributes', 'categories'].flatMap((l) => [[`get /admin/${l}`, 'catalog.read'], [`post /admin/${l}`, 'catalog.write'], [`put /admin/${l}/${ID}`, 'catalog.write']] as [string, Permission][])),
  ...Object.fromEntries(['colors/order', 'size-systems/order', 'attributes/order', 'categories/order', `size-systems/${ID}/sizes/order`, `sizes/${ID}`].map((p) => [`put /admin/${p}`, 'catalog.write' as Permission])), [`post /admin/size-systems/${ID}/sizes`]: 'catalog.write',
  'get /admin/products': 'catalog.read', 'post /admin/products': 'catalog.write', [`get /admin/products/${ID}`]: 'catalog.read', [`put /admin/products/${ID}`]: 'catalog.write', [`put /admin/products/${ID}/status`]: 'catalog.publish', [`post /admin/products/${ID}/variants`]: 'catalog.write',
  [`put /admin/products/${ID}/size-system`]: 'catalog.write', [`put /admin/products/${ID}/media`]: 'catalog.write', 'post /admin/media': 'catalog.write', [`get /admin/media/${ID}`]: 'catalog.read',
  'put /admin/variants/prices': 'prices.write', 'put /admin/variants/costs': 'costs.write', [`put /admin/variants/${ID}`]: 'catalog.write', [`get /admin/variants/${ID}/price-history`]: 'catalog.read',
  'get /admin/inventory': 'inventory.read', 'get /admin/inventory/movements': 'inventory.read', 'post /admin/inventory/adjustments': 'inventory.adjust', 'put /admin/inventory/thresholds': 'inventory.adjust', 'post /admin/inventory/counts': 'inventory.adjust',
  'get /admin/excel/products': 'catalog.import', 'post /admin/excel/products/check': 'catalog.import', 'post /admin/excel/products/apply': 'catalog.import',
  'get /admin/orders': 'orders.read', [`get /admin/orders/${ID}`]: 'orders.read', [`post /admin/orders/${ID}/steps`]: 'orders.fulfil', [`post /admin/orders/${ID}/cancel`]: 'orders.cancel', [`post /admin/orders/${ID}/accept`]: 'orders.cancel', [`post /admin/orders/${ID}/payment/check`]: 'payments.read',
  'get /admin/goods': 'catalog.read', ...Object.fromEntries(['get /admin/suppliers', 'post /admin/suppliers', `put /admin/suppliers/${ID}`, 'get /admin/purchases', 'post /admin/purchases', `get /admin/purchases/${ID}`, `post /admin/purchases/${ID}/void`].map((r) => [r, 'purchases.manage' as Permission])),
  ...Object.fromEntries(['get /admin/expenses', 'post /admin/expenses', `put /admin/expenses/${ID}`, `post /admin/expenses/${ID}/void`].map((r) => [r, 'expenses.manage' as Permission])),
  'get /admin/coupons': 'coupons.manage', 'post /admin/coupons': 'coupons.manage', [`put /admin/coupons/${ID}`]: 'coupons.manage',
  'get /admin/in-store-sales': 'orders.read', 'post /admin/in-store-sales': 'orders.create', [`post /admin/in-store-sales/${ID}/void`]: 'orders.cancel',
  'get /admin/returns': 'returns.manage', 'post /admin/returns': 'returns.manage', [`post /admin/returns/${ID}/decide`]: 'returns.manage', [`post /admin/returns/${ID}/exchange`]: 'returns.manage',
  'get /admin/refunds': 'payments.read', 'post /admin/refunds': 'refunds.approve',
  'get /admin/reports/sales': 'reports.read', 'get /admin/reports/sales/export': 'reports.export',
  'get /admin/sms': 'messages.manage', 'put /admin/sms/templates/{event}': 'messages.manage',
  'get /admin/customers': 'customers.read',
  'get /admin/shipping-methods': 'orders.read', 'post /admin/shipping-methods': 'settings.write', [`put /admin/shipping-methods/${ID}`]: 'settings.write',
  'get /admin/collections': 'catalog.read', 'post /admin/collections': 'catalog.write', 'post /admin/collections/preview': 'catalog.read', [`put /admin/collections/${ID}`]: 'catalog.write', [`put /admin/collections/${ID}/status`]: 'catalog.publish', [`get /admin/collections/${ID}/products`]: 'catalog.read', [`put /admin/collections/${ID}/products`]: 'catalog.write',
}
const isPublic = (r: { method: string; path: string }) => PUBLIC.includes(`${r.method} ${r.path}`)

describe('every route, with the wrong identity', () => {
  it('has a declared rule, and the public ones are exactly the expected ones', () => {
    expect(routes().length).toBeGreaterThan(25)
    const open = w.app.get(RouteRules).list().filter((r) => r.rule!.kind === 'public' || (r.rule!.kind === 'customer' && r.rule!.optional)).map((r) => r.name).sort()
    expect(open).toEqual(['AuthController.request', 'AuthController.session', 'AuthController.verify', 'CartController.put', 'CartController.remove', 'CartController.show', 'HealthController.live', 'HealthController.ready', 'MediaFilesController.file', 'MetaController.get', ...['categories', 'collection', 'collections', 'list', 'product', 'redirect', 'related', 'sitemap'].map((r) => `ShopController.${r}`), 'ShopTextsController.shown', 'StaffAuthController.login', 'StaffAuthController.mfa', 'StaffAuthController.setupFinish', 'StaffAuthController.setupInfo', 'TestGatewayController.decide', 'TestGatewayController.show'])
  })
  it('without a session: 401', async () => { for (const r of routes().filter((x) => !isPublic(x))) expect((await (r.path.startsWith('/admin') ? w.admin() : w.shop()).send(r.method, r.path)).status, `${r.method} ${r.path}`).toBe(401) })
  it('a customer on admin routes: 401, with any cookie name', async () => {
    for (const r of routes().filter((x) => x.path.startsWith('/admin') && !isPublic(x))) for (const cookie of [customer.cookie, customer.cookie.replace('fsid', 'fadm')]) { const c = w.admin(); c.cookie = cookie; c.csrf = customer.csrf; expect((await c.send(r.method, r.path)).status, `${r.method} ${r.path}`).toBe(401) }
  })
  it('staff on customer routes: 401', async () => {
    for (const r of routes().filter((x) => !x.path.startsWith('/admin') && !isPublic(x))) { const c = w.shop(); c.cookie = people['owner']!.client.cookie.replace('fadm', 'fsid'); expect((await c.send(r.method, r.path)).status, `${r.method} ${r.path}`).toBe(401) }
  })
  it('every role × every route with a permission', async () => {
    const guarded = routes().filter((r) => r.path.startsWith('/admin') && !isPublic(r) && !/^\/admin\/me(\/|$)/.test(r.path) && !r.path.startsWith('/admin/auth'))
    expect(guarded.map((r) => `${r.method} ${r.path}`).sort()).toEqual(Object.keys(NEEDS).sort())
    for (const role of ROLES) for (const r of guarded) {
      const need = NEEDS[`${r.method} ${r.path}`]!, may = role === 'owner' || DEFAULT_ROLES[role]!.includes(need), res = await people[role]!.client.send(r.method, r.path)
      expect(res.status === 403, `${role} ${r.method} ${r.path} gave ${res.status}`).toBe(!may)
      if (may) expect([200, 404, 409, 422]).toContain(res.status === 415 ? 422 : res.status) // 415: the picture route wants a file
    }
  })
  it('reading an export needs a proof of identity from the last ten minutes', async () => {
    const o = await w.staff('owner'); expect((await o.client.get('/admin/lab-export')).status).toBe(200)
    await age('staff_sessions', 'mfa_verified_at', o.id, '11 minutes'); expect((await o.client.get('/admin/lab-export')).body.code).toBe('REAUTH_REQUIRED')
  })
  it('extra fields such as role or status are refused', async () => {
    for (const extra of [{ status: 'ACTIVE' }, { roleCode: 'owner' }, { permissions: ['x'] }, { id: ID }]) expect((await people['owner']!.client.post('/admin/staff', { email: 'm@x.test', fullName: 'Mass', role: 'support', ...extra })).body.errors[0].code).toBe('UNKNOWN_FIELD')
  })
})

describe('separation of shop and admin', () => {
  it('each area answers only its own address', async () => {
    const cors = async (path: string, origin: string) => (await request(w.url).options(`/api/v1${path}`).set({ Origin: origin, 'Access-Control-Request-Method': 'POST' })).headers['access-control-allow-origin']
    expect([await cors('/admin/auth/login', ADMIN), await cors('/admin/auth/login', SHOP), await cors('/auth/otp/request', SHOP), await cors('/auth/otp/request', ADMIN)]).toEqual([ADMIN, undefined, SHOP, undefined])
    expect(await cors('/ADMIN/auth/login', SHOP)).toBeUndefined()
  })
  it('admin writes from the shop address are refused', async () => expect((await people['owner']!.client.copy().post('/admin/auth/logout-all', {}, { Origin: SHOP })).body.code).toBe('ORIGIN_REFUSED'))
  it('different spelling of the path does not change the rule', async () => { for (const p of ['/ADMIN/staff', '/admin/staff/', '//admin/staff', '/admin//staff', '/%61dmin/staff']) expect([401, 404], p).toContain((await w.shop().get(p)).status) })
})

describe('a route that breaks the rules stops the start', () => {
  @Controller({ path: 'forgotten', version: '1' }) class Forgotten { @Get() get() { return 1 } }
  @Controller({ path: 'misplaced', version: '1' }) class Misplaced { @Get() @Staff('audit.read') get() { return 1 } }
  @Controller({ path: 'admin/wrong', version: '1' }) class Wrong { @Get() @CustomerOnly() get() { return 1 } }
  it.each([[Forgotten, /no access rule/], [Misplaced, /must be under \/admin/], [Wrong, /cannot be for customers/]] as const)('%o', async (ctrl, re) => {
    @Module({ controllers: [ctrl] }) class M {}
    await expect(createApp(testEnv(), { imports: [M], logStream: capture().stream }).then((a) => a.init())).rejects.toThrow(re)
  })
})
