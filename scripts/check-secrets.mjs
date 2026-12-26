// Fails if a credential is in any commit, in the staged files or in the working tree.
// 1) known shapes of keys, 2) the real values from the local configuration folder, when it exists.
// CI runs gitleaks as well; this one also knows the actual local passwords.
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 30 })
const root = git('rev-parse', '--show-toplevel').trim()
const shapes = [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\bAGE-SECRET-KEY-(?:PQ-)?1[0-9A-Z]{50,}/, /\bAKIA[0-9A-Z]{16}\b/, /\bgh[pousr]_[A-Za-z0-9]{36}\b/, /\bservice\.[0-9a-f]{32}\b/, /\b(?:postgres(?:ql)?|redis|mysql):\/\/[^\s:/@]*:[0-9a-f]{32,}@/]
const dir = join(process.env.FESGHELI_DEV_ROOT ?? 'D:\\fesgheli-dev', 'config')
const values = new Set()
if (existsSync(dir)) for (const f of readdirSync(dir)) for (const m of readFileSync(join(dir, f), 'utf8').matchAll(/[0-9a-f]{64}/g)) values.add(m[0])

const history = git('-C', root, 'log', '--all', '--no-textconv', '--no-ext-diff', '-p', '--no-color', '--format=commit %h')
const files = git('-C', root, 'ls-files', '-co', '--exclude-standard').split('\n').filter(Boolean)
const found = []
const scan = (where, text) => {
  for (const re of shapes) if (re.test(text)) found.push(`${where}: looks like ${re.source.slice(0, 28)}`)
  for (const v of values) if (text.includes(v)) found.push(`${where}: contains a real local password`)
}
scan('git history', history)
for (const f of files) {
  if (/(^|\/)\.env(\.|$)/.test(f) && !f.endsWith('.env.example')) found.push(`${f}: environment files do not belong in Git`)
  if (existsSync(join(root, f))) scan(f, readFileSync(join(root, f), 'latin1'))
}
if (found.length) { console.error(found.join('\n')); process.exit(1) }
console.log(`no secrets in ${files.length} files and the full history (${values.size} local values checked)`)
