import { readFileSync, writeFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { ALL_PERMISSIONS, DEFAULT_ROLES, isSensitive, OWNER_ONLY, PERMISSIONS } from '../../src/access/permissions.js'

const FILE = new URL('../../../../docs/PERMISSION_MATRIX.md', import.meta.url)
const roles = Object.keys(DEFAULT_ROLES)
const text = `# Permission matrix

Made from \`apps/api/src/access/permissions.ts\`; a test fails if this file differs. To renew it: \`UPDATE_DOCS=1 npm run test:unit\` in \`apps/api\`.
These are the starting rights. The owner can change them in the panel, except the ones marked "owner only".

🔒 also needs a proof of identity (password, or code where the second factor is on) from the last 10 minutes when something is changed. Everything not marked is refused.
A right in this table is only a name until its module exists: today only \`staff.manage\`, \`roles.manage\`, \`customers.manage\`, \`audit.read\`, \`catalog.read\`, \`catalog.write\`, \`catalog.publish\`, \`prices.write\`, \`costs.read\` and \`costs.write\` have routes.

| Permission | Kind | Allows | owner | ${roles.join(' | ')} |
|---|---|---|${':-:|'.repeat(roles.length + 1)}
${ALL_PERMISSIONS.map((p) => `| \`${p}\`${isSensitive(p) ? ' 🔒' : ''}${OWNER_ONLY.has(p) ? ' (owner only)' : ''} | ${PERMISSIONS[p].action} | ${PERMISSIONS[p].text} | ✔ | ${roles.map((r) => (DEFAULT_ROLES[r]!.includes(p) ? '✔' : '')).join(' | ')} |`).join('\n')}

Delete exists for nobody: things are archived, voided or suspended. Customers are not in this table; they reach only their own data.
`
it('docs/PERMISSION_MATRIX.md is the list in the code', () => {
  if (process.env['UPDATE_DOCS']) writeFileSync(FILE, text)
  expect(readFileSync(FILE, 'utf8').replaceAll('\r\n', '\n')).toBe(text)
})
