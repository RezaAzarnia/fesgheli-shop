// A workflow step must not be able to fail unseen. Checks every file in .github/workflows; "--self-test" proves that each rule works.
import { readdirSync, readFileSync } from 'node:fs'

const CANARY = '      - id: canary\n        continue-on-error: true\n'
/** Places where a non-zero exit is an expected answer, or where a step may be left out. Each one is written out in full; anything else is reported. */
const EXPECTED = [
  "grep -v '\\.env\\.example$' || true)",
  '[ -n "$a" ] && [ "$a" = "$b" ] || exit 1',
  'npx vite --host 127.0.0.1 --port 3102 --strictPort > vite.log 2>&1 &', // the browser tests need it and fail without it
  'conrelid::regclass || pg_get_constraintdef(oid)', 'tgrelid::regclass || pg_get_triggerdef(oid)', // joins texts in SQL
  "if grep -E '^ *Tests .*(skipped|todo)'",
  'if git fetch -q --depth 1 origin ci-results; then',
  "timeout 60 sh -c 'until curl -sf http://127.0.0.1:3102/ >/dev/null; do", // ends with an error after 60 seconds
  '<(sed ',
  '-f /tmp/b.dump && createdb -U postgres -T template0 --locale-provider=builtin --builtin-locale=C.UTF-8 --locale=C restored && pg_restore', // last command of sh -c
]
/** Each condition belongs to one place: the text that must stand on the line before or after it. */
const CONDITIONS = {
  'always()': /uses: actions\/upload-artifact@/,
  "github.ref != 'refs/heads/master' && contains(github.event.head_commit.message, '[gate-proof]')": /name: Proof on request/,
  "always() && github.event_name == 'push'": /needs: \[secrets, static-analysis, api, storefront, docker, windows-scripts\]/,
}

export function problems(source) {
  const text = source.replace(/\r\n/g, '\n').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n')
  const out = []
  const jobsAt = text.search(/^jobs:$/m)
  if (!/^defaults: \{ run: \{ shell: bash \} \}$/m.test(text.slice(0, jobsAt))) out.push('the workflow has no default "shell: bash"')
  const jobs = [...text.slice(jobsAt).matchAll(/^ {2}([\w-]+):[ \t]*(?:#.*)?\n((?:(?: {4}.*)?\n)+)/gm)]
  // A job this file cannot read would otherwise pass unseen.
  if (jobs.length === 0 || jobs.length !== (text.slice(jobsAt).match(/^ {1,3}\S/gm) ?? []).length) out.push('a job is written in a form this check cannot read')
  for (const m of jobs) {
    const [, job, body] = m
    const own = /^ {4}defaults:(.*)$/m.exec(body)
    if (own && !own[1].includes('shell: bash')) out.push(`${job}: its defaults drop "shell: bash", so pipefail is off`)
    if (/\| *tee\b/.test(body.replace(CANARY, '')) && job !== 'report' && !(body.includes(CANARY) && body.includes('test "${{ steps.canary.outcome }}" = failure'))) out.push(`${job}: uses tee without the canary`)
    if ((body.match(/continue-on-error/g) ?? []).length > (body.includes(CANARY) ? 1 : 0)) out.push(`${job}: continue-on-error`)
    const lines = body.split('\n')
    for (const [n, line] of lines.entries()) {
      let rest = line
      for (const e of EXPECTED) rest = rest.replace(e, '')
      const condition = /^\s*(?:- )?["']?if["']?\s*:\s*(.*?)\s*$/.exec(line)?.[1]
      if (condition !== undefined) { if (!CONDITIONS[condition]?.test(`${lines[n - 1] ?? ''}\n${lines[n + 1] ?? ''}`)) out.push(`${job}: a condition that is not on the list: ${condition}`); continue }
      const shell = rest.replace(/\$\{\{.*?\}\}/g, '')
      // "a && b" fails unseen when another command follows; in brackets, or as the last command, it is seen.
      const last = (lines[n + 1] ?? '').search(/\S|$/) < line.search(/\S|$/) || /^\s*(?:- )?run: [^|>]/.test(line)
      if (!last && shell.replace(/\([^()]*\)/g, '').includes('&&')) out.push(`${job}: a failure before "&&" is not seen: ${line.trim().slice(0, 100)}`)
      if (/\|\||(?<![&>|<])&(?![&>\d])|(?:^|[\s;('"])(?:if|while|until|!)\s|\bset\s.*\+\w*[eo]|\btrap\b|\bexit 0\b|;\s*true\s*$|<\(|\b(?:echo|printf)\b.*(?:\$\(|`)/.test(shell)) out.push(`${job}: hides an exit code: ${line.trim().slice(0, 100)}`)
      if (/^\s*["']?shell["']?\s*:/.test(line) && !/shell: (bash|powershell)$/.test(line)) out.push(`${job}: a shell without pipefail: ${line.trim()}`)
      if (/--(passWithNoTests|exit-zero|no-error-on-unmatched-pattern)|--exit-code 0/.test(line)) out.push(`${job}: a tool told not to fail: ${line.trim().slice(0, 100)}`)
    }
  }
  return out
}

const dir = new URL('../.github/workflows/', import.meta.url)
const files = readdirSync(dir).filter((f) => /\.ya?ml$/.test(f))
if (process.argv.includes('--self-test')) {
  const good = readFileSync(new URL('ci.yml', dir), 'utf8').replace(/\r\n/g, '\n')
  const broken = {
    'job defaults without bash': good.replace('{ shell: bash, working-directory: front }', '{ working-directory: front }'),
    'no workflow default': good.replace('defaults: { run: { shell: bash } }', ''),
    'no canary': good.replace(CANARY, ''),
    'continue-on-error': good.replace('    timeout-minutes: 15\n', '    timeout-minutes: 15\n    continue-on-error: true\n'),
    '|| true': good.replace('npm run check:schema 2>&1', '(npm run check:schema || true) 2>&1'),
    'set +e': good.replace('          mkdir out\n', '          set +e\n          mkdir out\n'),
    'shell without pipefail': good.replace('        shell: powershell\n', '        shell: sh\n'),
    '|| true in the middle of a line': good.replace('npm run check:schema 2>&1', '(npm run check:schema || true; echo done) 2>&1'),
    '|| /bin/true': good.replace('npm run check:schema 2>&1', '(npm run check:schema || /bin/true) 2>&1'),
    '|| printf': good.replace('npm run check:schema 2>&1', '(npm run check:schema || printf x) 2>&1'),
    'a command in the background': good.replace('          mkdir out\n', '          mkdir out\n          npm test & wait\n'),
    'a command as a condition': good.replace('          mkdir out\n', '          mkdir out\n          if npm test; then echo fine; fi\n'),
    'a step switched off': good.replace('      - name: No test was skipped\n', '      - name: No test was skipped\n        if: false\n'),
    'a job switched off': good.replace('  api:\n', '  api:\n    if: false\n'),
    'a fault in a job with a comment': good.replace('  api:\n', '  api: # x\n').replace('npm run check:schema 2>&1', '(npm run check:schema || true) 2>&1'),
    'a job in another form': good.replace('  api:\n', '  "api":\n'),
    'a failure before &&': good.replace('          mkdir out\n', '          mkdir out\n          npm test && echo fine\n          echo end\n'),
    'a failure inside echo': good.replace('          mkdir out\n', '          mkdir out\n          echo "$(npm test)"\n'),
    'a failure inside <( )': good.replace('          mkdir out\n', '          mkdir out\n          cat <(npm test)\n'),
    'a quoted command': good.replace('          mkdir out\n', "          mkdir out\n          bash -c 'npm test || true'\n"),
    'set +ue': good.replace('          mkdir out\n', '          set +ue\n          mkdir out\n'),
    'trap': good.replace('          mkdir out\n', "          trap 'exit 0' EXIT\n          mkdir out\n"),
    'a quoted key': good.replace('      - name: No test was skipped\n', '      - name: No test was skipped\n        "if": false\n'),
    'a known condition in another place': good.replace('      - name: No test was skipped\n', "      - name: No test was skipped\n        if: github.ref != 'refs/heads/master' && contains(github.event.head_commit.message, '[gate-proof]')\n"),
    'a scan that never fails': good.replace('--exit-code 1', '--exit-code 0'),
  }
  let bad = problems(good).length
  for (const [name, text] of Object.entries(broken)) { const ok = text !== good && problems(text).length > 0; if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'} notices: ${name}`) }
  if (bad) { console.error('the check itself does not work'); process.exit(1) }
} else {
  const found = files.flatMap((f) => problems(readFileSync(new URL(f, dir), 'utf8')).map((p) => `${f}: ${p}`))
  if (found.length) { console.error(found.join('\n')); process.exit(1) }
  console.log(`no step can hide a failure in ${files.length} workflow file(s)`)
}
