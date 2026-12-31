import { expect, describe, it } from 'vitest'
import { asApp, asMigrator, withDb } from '../helpers/app.js'

const refused = (p: Promise<unknown>, re: RegExp) => expect(p).rejects.toThrow(re)
const inOther = (url: string, db: string) => { const u = new URL(url); u.pathname = `/${db}`; return u.toString() }
const audit = `INSERT INTO audit_logs(action,entity_type,entity_id,request_id) VALUES ('test','t','1','r')`

describe('migration on an empty database', () => {
  it('created exactly the expected tables', () => asMigrator(async (c) => {
    const { rows } = await c.query(`SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY 1`)
    expect(rows.map((r) => r.table_name)).toEqual(['_prisma_migrations', 'audit_logs', 'brands', 'cart_items', 'carts', 'categories', 'cities', 'collection_filter_values', 'collection_products', 'collections', 'colors', 'coupons', 'customer_addresses', 'customer_sessions', 'customers', 'expenses', 'filter_values', 'inventory_movements', 'media_assets', 'order_items', 'order_sms_log', 'order_sms_templates', 'order_status_history', 'orders', 'payment_attempts', 'price_history', 'product_categories', 'product_filter_values', 'product_media', 'product_variants', 'products', 'provinces', 'purchase_items', 'purchases', 'refunds', 'return_items', 'returns', 'role_permissions', 'roles', 'security_events', 'shipping_methods', 'size_guides', 'size_systems', 'sizes', 'staff_sessions', 'staff_users', 'stock_levels', 'stock_reservations', 'store_settings', 'suppliers', 'test_gateway_payments', 'url_redirects'])
  }))
  // That it matches schema.prisma is checked by test/schema-drift.mjs, a step of its own in "npm test" and in CI.
  it('uses UTF-8 and UTC', () => asApp(async (c) => {
    expect((await c.query('SHOW server_encoding')).rows[0].server_encoding).toBe('UTF8')
    expect((await c.query('SHOW timezone')).rows[0].TimeZone).toBe('UTC')
  }))
})

describe('least privilege of the runtime role', () => {
  it.each([
    ['create a table', 'CREATE TABLE x(id int)'],
    ['alter a table', 'ALTER TABLE provinces ADD COLUMN x int'],
    ['drop a table', 'DROP TABLE audit_logs'],
    ['disable a trigger', 'ALTER TABLE audit_logs DISABLE TRIGGER ALL'],
    ['truncate', 'TRUNCATE store_settings'],
    ['edit the audit log', `UPDATE audit_logs SET action='x'`],
    ['delete the audit log', 'DELETE FROM audit_logs'],
    ['delete security events', 'DELETE FROM security_events'],
    ['change reference data', `INSERT INTO provinces VALUES (99,'x')`],
    ['delete a staff account', 'DELETE FROM staff_users'],
    ['delete a customer', 'DELETE FROM customers'],
    ['invent a role', `INSERT INTO roles VALUES ('god','x')`],
    ['rename the owner role', `UPDATE roles SET name='x'`],
    ['delete settings', 'DELETE FROM store_settings'],
    ['read migration history', 'SELECT * FROM _prisma_migrations'],
    ['create a role', 'CREATE ROLE x'],
    ['read password hashes', 'SELECT * FROM pg_authid'],
    ['read a server file', `SELECT pg_read_file('postgresql.conf')`],
    ['run a program', `COPY (SELECT 1) TO PROGRAM 'cmd'`],
    ['become the migration role', `SET ROLE ${new URL(process.env.MIGRATE_DATABASE_URL ?? 'http://none').username || 'none'}`],
  ])('cannot %s', (_n, sql) => refused(asApp((c) => c.query(sql)), /permission denied|must be owner|must be able to SET ROLE/i))
  it('can do its own work', () => asApp(async (c) => {
    await c.query(audit)
    await c.query(`INSERT INTO security_events(kind,severity) VALUES ('test','INFO')`)
    await c.query(`INSERT INTO store_settings(key,value) VALUES ('test.key','1') ON CONFLICT (key) DO UPDATE SET version=store_settings.version+1`)
  }))
})

describe('test and development databases are separate', () => {
  it('the test roles cannot open the development database', async () => {
    for (const u of [process.env.DATABASE_URL!, process.env.MIGRATE_DATABASE_URL!]) await refused(withDb(inOther(u, 'fesgheli_dev'), async () => undefined), /pg_hba|permission denied|no pg_hba/i)
  })
  it('nor the maintenance database', () => refused(withDb(inOther(process.env.DATABASE_URL!, 'postgres'), async () => undefined), /pg_hba|permission denied/i))
})

describe('rules inside the database', () => {
  it('append-only holds even for the table owner', async () => {
    await asApp((c) => c.query(audit))
    await refused(asMigrator((c) => c.query(`UPDATE audit_logs SET action='x'`)), /append-only/)
    await refused(asMigrator((c) => c.query('DELETE FROM security_events; DELETE FROM audit_logs')), /append-only/)
    await refused(asMigrator((c) => c.query('TRUNCATE audit_logs')), /append-only/)
  })
  it('log ids cannot be chosen by the client', () => refused(asApp((c) => c.query(`INSERT INTO audit_logs(id,action,entity_type,entity_id,request_id) VALUES (1,'x','x','x','x')`)), /non-DEFAULT value/))
  it('refuses unknown severities and bad setting keys', async () => {
    await refused(asApp((c) => c.query(`INSERT INTO security_events(kind,severity) VALUES ('x','MEH')`)), /check constraint/)
    await refused(asApp((c) => c.query(`INSERT INTO store_settings(key,value) VALUES ('Bad Key','1')`)), /check constraint/)
  })
  it('stops a runaway query', () => refused(asApp(async (c) => { await c.query(`SET statement_timeout='300ms'`); await c.query('SELECT pg_sleep(5)') }), /statement timeout/))
  it('the role has a default time limit', () => asApp(async (c) => expect((await c.query('SHOW statement_timeout')).rows[0].statement_timeout).toBe('10s')))
})
