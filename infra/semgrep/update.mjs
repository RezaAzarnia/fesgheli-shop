// Renews rules.txt: the exact Semgrep rules that CI runs. Read the difference and the new findings before you commit it (docs/GIT_WORKFLOW.md).
// Usage: node infra/semgrep/update.mjs <clone of github.com/semgrep/semgrep-rules at the wanted commit>
// Takes the rules that the packs below contain today, and names their files in that commit. Only names are stored here: the licence of the rules
// does not allow handing them on.
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const PACKS = ['typescript', 'nodejs', 'secrets']
const clone = process.argv[2]
if (!clone) throw new Error('say where the clone of semgrep-rules is')
const wanted = new Set()
for (const p of PACKS) {
  const r = await fetch(`https://semgrep.dev/c/p/${p}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(60_000) })
  if (!r.ok) throw new Error(`${p}: ${r.status}`)
  const ids = (await r.json()).rules.map((x) => x.id)
  if (ids.length < 20) throw new Error(`${p}: only ${ids.length} rules, the format may have changed`)
  for (const id of ids) wanted.add(id)
}
const files = new Set(), found = new Set()
for (const f of readdirSync(clone, { recursive: true }).map((x) => x.replaceAll('\\', '/')).filter((x) => /\.ya?ml$/.test(x) && !/\.test\.ya?ml$|^\.git/.test(x))) {
  for (const [, id] of readFileSync(join(clone, f), 'utf8').matchAll(/^\s*-?\s*id:\s*([\w.-]+)/gm)) {
    const full = `${f.replace(/\.ya?ml$/, '').replaceAll('/', '.')}.${id}`
    if (wanted.has(full)) { files.add(f); found.add(full) }
  }
}
const missing = [...wanted].filter((id) => !found.has(id))
if (missing.length) throw new Error(`not in this commit, take a newer one: ${missing.join(', ')}`)
const commit = execFileSync('git', ['-C', clone, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
writeFileSync(new URL('rules.txt', import.meta.url), `${commit}\n${[...files].sort().join('\n')}\n`)
console.log(`${wanted.size} rules in ${files.size} files, commit ${commit}`)
