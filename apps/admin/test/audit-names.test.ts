import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { actName } from '../src/lib/audit-names.ts'

test('everything the server writes into the audit trail has a name in words', () => {
  const api = fileURLToPath(new URL('../../api/src/', import.meta.url)), files = globSync('**/*.ts', { cwd: api }).filter((f) => !/generated|permissions\.ts$/.test(f)), rights = readFileSync(`${api}access/permissions.ts`, 'utf8'), found = new Set<string>()
  for (const f of files) {
    const text = readFileSync(api + f, 'utf8')
    if (!/audit/i.test(text)) continue
    for (const m of text.matchAll(/'((?:access|job|catalog|collection|customer|inventory|media|order|product|role|settings|shipping|staff|variant|supplier|purchase|expense|in_store|return|refund|coupon|sms)\.[a-z_.]+)'/g)) if (!rights.includes(`'${m[1]}'`)) found.add(m[1]!)
  }
  for (const list of /ListName = (.*)/.exec(readFileSync(`${api}catalog/base-lists.ts`, 'utf8'))![1]!.matchAll(/'(\w+)'/g)) for (const what of ['create', 'update', 'order']) found.add(`catalog.${list[1]}.${what}`)
  assert.ok(found.size > 50, `only ${found.size} found: the search is broken`)
  assert.deepEqual([...found].filter((a) => actName(a) === a), [])
})
