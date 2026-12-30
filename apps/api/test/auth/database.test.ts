import { describe, expect, it } from 'vitest'
import { DEFAULT_ROLES } from '../../src/access/permissions.js'
import { asApp, asMigrator } from '../helpers/app.js'

const refused = (sql: string, re: RegExp) => expect(asMigrator((c) => c.query(sql))).rejects.toThrow(re)
const staff = (cols: string, vals: string) => `INSERT INTO staff_users(email, full_name, role_code${cols}) VALUES (gen_random_uuid() || '@x.test', 'ab', 'support'${vals})`
const tx = (fn: (q: (sql: string) => Promise<unknown>) => Promise<void>) => asMigrator(async (c) => { await c.query('BEGIN'); try { await fn((s) => c.query(s)) } finally { await c.query('ROLLBACK') } })

describe('rules the database keeps, whatever the code does', () => {
  it('starting rights equal the list in the code', () => asApp(async (c) => {
    const { rows } = await c.query('SELECT r.code, array_remove(array_agg(p.permission_code ORDER BY p.permission_code), NULL) p FROM roles r LEFT JOIN role_permissions p ON p.role_code=r.code GROUP BY 1')
    const got = Object.fromEntries(rows.map((r) => [r.code, r.p]))
    for (const [role, list] of Object.entries(DEFAULT_ROLES)) if (role !== 'content') expect(got[role], role).toEqual([...list].sort()) // "content" is changed by another test file
    expect(Object.keys(got).sort()).toEqual([...Object.keys(DEFAULT_ROLES), 'owner'].sort())
    expect(got['owner']).toEqual([])
  }))
  it('no active staff without a password; no second factor without a secret', async () => { await refused(staff(', status', `, 'ACTIVE'`), /active_needs_password/); await refused(staff(', mfa_enrolled_at', `, now()`), /second_factor_needs_secret/) })
  it('no readable or weaker password hash', () => refused(staff(', password_hash', `, 'hunter2'`), /check constraint/))
  it('one account per email, always in small letters', async () => { await refused(`INSERT INTO staff_users(email, full_name, role_code) VALUES ('A@x.test','ab','support')`, /check constraint/); await refused(`INSERT INTO staff_users(email, full_name, role_code) VALUES ('d@x.test','ab','support'),('d@x.test','ab','support')`, /staff_users_email_key/) })
  it('no unknown role; the owner has no list', async () => { await refused(staff('', '').replace("'support'", "'god'"), /foreign key/); await refused(`INSERT INTO role_permissions VALUES ('owner','audit.read')`, /check constraint/) })
  it('no malformed number', async () => { for (const p of ['09123456789', '+98912345678', '+1202555']) await refused(`INSERT INTO customers(phone) VALUES ('${p}')`, /check constraint/) })
  it('only a closed account may have no number', () => tx(async (q) => {
    await q('SAVEPOINT a'); await expect(q('INSERT INTO customers(phone) VALUES (NULL)')).rejects.toThrow(/only_closed_accounts/)
    await q('ROLLBACK TO a'); await q(`INSERT INTO customers(phone, status) VALUES (NULL, 'ANONYMIZED')`)
  }))
  it('an ended session cannot be revived, prolonged or given a new token', () => tx(async (q) => {
    await q(`INSERT INTO customers(id, phone) VALUES ('11111111-1111-4111-8111-111111111111', '+989000000001')`)
    await q(`INSERT INTO customer_sessions(customer_id, token_hash, expires_at, revoked_at, revoked_reason) VALUES ('11111111-1111-4111-8111-111111111111', sha256('a'), now() + interval '1 day', now(), 'LOGOUT')`)
    for (const [i, sql] of ['revoked_at=NULL, revoked_reason=NULL', `expires_at=expires_at + interval '1 day'`, `token_hash=sha256('b')`].entries()) {
      await q(`SAVEPOINT s${i}`)
      await expect(q(`UPDATE customer_sessions SET ${sql} WHERE customer_id='11111111-1111-4111-8111-111111111111'`)).rejects.toThrow(/an ended session|a session cannot/)
      await q(`ROLLBACK TO s${i}`)
    }
  }))
  it('a session never exists without the time of a proof', () => refused(`INSERT INTO staff_sessions(staff_id, token_hash, expires_at) VALUES (gen_random_uuid(), sha256('x'), now() + interval '1 hour')`, /mfa_verified_at/))
})
