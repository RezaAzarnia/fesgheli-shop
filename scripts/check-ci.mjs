// A workflow step must not be able to fail unseen. Checks every file in .github/workflows and the scripts they start;
// "--self-test" proves that each rule works. It knows the usual ways, not every trick: a change of ci.yml is also read by a person.
import { readdirSync, readFileSync } from 'node:fs'

const CANARY = '      - id: canary\n        continue-on-error: true\n'
/** Places where a non-zero exit is an expected answer, or where a step may be left out. Each one is written out in full; anything else is reported. */
const EXPECTED = [
  "grep -v '\\.env\\.example$' || true)",
  "if grep -E '^ *Tests .*(skipped|todo)'",
  'if git fetch -q --depth 1 origin ci-results; then',
  '<(sed ',
  "find /tmp/logs -name '*.log' -exec cp --parents {} \"$d\" \\; ;", // the job "report" only copies
]
/** The checks themselves, word for word: a step that was replaced by something harmless would otherwise look fine. */
const REQUIRED = {
  secrets: ['git /repo --redact --no-banner 2>&1 | tee', 'node scripts/check-secrets.mjs 2>&1 | tee', '[ -z "$bad" ]'],
  'static-analysis': ['bash infra/semgrep/scan.sh 2>&1 | tee', '(node scripts/check-ci.mjs --self-test && node scripts/check-ci.mjs) 2>&1 | tee', 'rhysd/actionlint:', 'config --exit-code 1 --severity HIGH,CRITICAL'],
  api: ['(npm run build && npm run lint && npm run typecheck) 2>&1 | tee', '(npm run migrate && npm run migrate) 2>&1 | tee', 'run: npm run check:schema 2>&1 | tee', 'run: npm run probe:redis -- --strict 2>&1 | tee', 'run: npx vitest run --reporter=verbose 2>&1 | tee', "grep -E '^ *Tests .*(skipped|todo)'", 'run: bash infra/backup/check.sh 2>&1 | tee', 'run: npx vitest run --config test/speed/vitest.config.ts 2>&1 | tee', 'npm run openapi && git diff --exit-code openapi.json', '          npm audit --audit-level=high 2>&1 | tee'],
  storefront: ['(npm run lint && npm run build && npm audit --audit-level=high) 2>&1 | tee', '(npm ci --no-fund && npm run build && npm run migrate) 2>&1 | tee', 'run: npm run test:browser 2>&1 | tee'],
  panel: ['(npm run lint && npm run build && npm run test:unit && npm audit --audit-level=high) 2>&1 | tee', '(npm ci --no-fund && npm run build && npm run migrate) 2>&1 | tee', 'run: npm run test:browser 2>&1 | tee'],
  docker: ['run: bash infra/docker/check.sh 2>&1 | tee', '--severity HIGH,CRITICAL --ignore-unfixed --exit-code 1'],
  'windows-scripts': ['-File infra/windows/test-run-scope.ps1 2>&1 | tee', 'exit $bad'],
}
/** In the scripts: the lines that may drop an exit code, in full, and why. */
const IN_SCRIPTS = [
  'dc down -v --timeout 10 >/dev/null 2>&1 || true;', 'dcp down -v --timeout 10 >/dev/null 2>&1 || true;', // cleaning up; the code of the check is kept
  'if timeout 5 bash -c', // a probe of the network: it answers "open" or "closed", and both answers are demanded further down
  'trap finish EXIT', 'trap finish_proxy EXIT', // both end with the code they found
  'code=0; scan "$bad" --no-git-ignore . > "$bad.log" 2>&1 || code=$?', // the next line demands 1
]
/** What each script must still do and say. Without this, one cut down to "echo PASS" would look fine. */
const REQUIRED_IN_SCRIPTS = {
  'infra/backup/check.sh': ['tool create "$f"; tool verify "$f"', 'tool create-media "$g"; tool verify "$g"', 'diff -r "$MEDIA_ROOT" "$t/back" || fail', "refused 'not a backup of pictures'", "refused 'the checksum does not match' into", "refused 'no identity matched'", "refused 'the description was changed'", "refused 'the checksum does not match'", "refused 'nothing to back up'", '\nback "$f" "$t/key.json"\n', "fail 'the restored database differs'", "fail 'a missing right is not noticed'"],
  'infra/semgrep/scan.sh': ['checkout -q FETCH_HEAD', '--error', 'grep -q detect-child-process', 'grep -q bypass-tls-verification', 'apps infra scripts front/src 2>&1 | tee', '-ge 120'],
  'infra/docker/check.sh': ['up --wait --wait-timeout 240 api worker', "fail 'the image has secrets", "fail 'the database can reach the internet'", "fail 'ready without Redis'", "fail 'data was lost with the containers'", 'fail "going around the proxy is not refused', "= '20 10' ]"],
}
/** The command "exit" may only end with a written fault or with the code that was kept. Bare, or with 0, $? or $((0)), it can turn a failure green. */
const EXIT = /(?:^|[;&|({)]|\b(?:then|do|else|run:|builtin|command|eval)|\b\w+=\S*\s)\s*\\?(?:exec\s+(?:true|:)|exit)(?![\w:-])(?!\s+(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d?|"?\$(?:code|bad)"?)\s*(?:[;)}#]|$))|\bexit\s+["']?0|\bexit\s*(?:;|$)/
export function scriptProblems(name, source) {
  const lines = source.replace(/\r\n/g, '\n').split('\n').filter((l) => !/^\s*#/.test(l)), out = []
  const plain = /^#!\/bin\/sh\b/.test(source) && lines[0]?.trim() === 'set -eu' && !lines.some((l) => /[^|]\|[^|]/.test(l)) // no pipes, so nothing for pipefail to do
  if (lines[0]?.trim() !== 'set -euo pipefail' && !plain) out.push(`${name}: does not begin with "set -euo pipefail"`)
  const text = `\n${lines.join('\n')}\n`
  for (const t of REQUIRED_IN_SCRIPTS[name] ?? []) if (!text.includes(t)) out.push(`${name}: the check is missing: ${t.trim()}`)
  for (const line of lines) {
    let rest = line
    for (const e of IN_SCRIPTS) rest = rest.replace(e, '')
    // Commands inside quotes run elsewhere and give their answer as text; what is outside must not swallow an exit code.
    const bare = rest.replace(/'[^']*'/g, "''")
    if (/\b(?:if|while|until)\s+(?!\[|(?:IFS==\s+)?read\b|grep -q|log=)|(?:^|[;\s])!\s|\becho\s+"?\$\(|\[\s-[nz]\s"\$\(|(?<![&>|<])&(?![&>\d])|(?<!done < )<\((?!echo )|-exec\s/.test(bare) || EXIT.test(bare) || (bare.includes('&&') && !/\|\|\s*(?:fail\b|\{)/.test(bare))) out.push(`${name}: may hide an exit code: ${line.trim().slice(0, 100)}`)
    if (/\|\|(?!\s*(?:\{.*;\s*exit\s+1;\s*\}|fail\b|exit\s+1\b|pg_get_\w+\(oid\)|' '|md5\())|\bset\s.*\+\w*[eo]|\btrap\b|\bexit\s+0\b|;\s*(?:true|:)\s*$|\b(?:export|local|declare|readonly)\s[^;]*=["']?\$\(/.test(rest.replace(/\] \|\| \[/g, ''))) out.push(`${name}: hides an exit code: ${line.trim().slice(0, 100)}`)
  }
  return out
}
/** Each condition belongs to one place: the text that must stand on the line before or after it. */
const CONDITIONS = {
  'always()': /uses: actions\/upload-artifact@/,
  "github.ref != 'refs/heads/master' && contains(github.event.head_commit.message, '[gate-proof]')": /name: Proof on request/,
  "always() && github.event_name == 'push'": /needs: \[secrets, static-analysis, api, storefront, panel, docker, windows-scripts\]/,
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
      const loops = /^\s*(?:done|fi|esac|\}|;;)/.test(lines[n + 1] ?? '')
      if ((!last || loops) && shell.replace(/\([^()]*\)/g, '').includes('&&')) out.push(`${job}: a failure before "&&" is not seen: ${line.trim().slice(0, 100)}`)
      if (/\|\||(?<![&>|<])&(?![&>\d])|(?:^|[\s;('"])(?:if|while|until|!)\s|\bset\s.*\+\w*[eo]|\btrap\b|\bexit\s+0\b|-exec\s|\bcase\s[^;]*\$\(|\b(?:export|local|declare|readonly|test)\s[^;]*\$\(|\[\s[^\]]*\$\(|\bsh\s+-c\s[^|]*;|;\s*true\s*$|<\(|\b(?:echo|printf)\b.*(?:\$\(|`)/.test(shell) || EXIT.test(shell)) out.push(`${job}: hides an exit code: ${line.trim().slice(0, 100)}`)
      if (/^\s*["']?shell["']?\s*:/.test(line) && !/shell: (bash|powershell)$/.test(line)) out.push(`${job}: a shell without pipefail: ${line.trim()}`)
      if (/--(passWithNoTests|exit-zero|no-error-on-unmatched-pattern)|--exit-code 0/.test(line)) out.push(`${job}: a tool told not to fail: ${line.trim().slice(0, 100)}`)
    }
  }
  for (const [job, texts] of Object.entries(REQUIRED)) {
    const body = jobs.find((m) => m[1] === job)?.[2] ?? ''
    for (const t of texts) if (!body.includes(t)) out.push(`${job}: the check is missing: ${t.trim()}`)
  }
  return out
}

const dir = new URL('../.github/workflows/', import.meta.url)
const root = new URL('../', import.meta.url)
/** Every shell script in infra: the workflow starts them, and they hold most of the checks. */
const scripts = readdirSync(new URL('infra/', root), { recursive: true }).map((f) => `infra/${f.replaceAll('\\', '/')}`).filter((f) => f.endsWith('.sh'))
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
  const add = (line) => good.replace('          mkdir out\n', `          mkdir out\n          ${line}\n`)
  Object.assign(broken, {
    'a failure inside [ ]': add('[ -z "$(npm test)" ]'), 'a failure inside export': add('export A=$(npm test)'), 'a failure inside case': add('case $(npm test) in *) echo x;; esac'),
    'a failure before && at the end of a loop': add('for i in 1; do\n            npm test && npm run x\n          done\n          echo end'),
    'find -exec': add('find . -exec npm test \\;'), 'sh -c with two commands': add('sh -c "npm test; echo x"'), 'exit 0 with more spaces': add('npm test; exit  0'), 'a bare exit': add('exit'), 'exit with a quoted 0': add('exit "0"'), 'exit with a sum': add('exit $((0))'), 'exec true': add('exec true'),
    'tests only listed': good.replace('npx vitest run --reporter', 'npx vitest list --reporter'), 'a check replaced by echo': good.replace('bash infra/backup/check.sh', 'echo fine'), 'a Redis check that no longer fails': good.replace(' -- --strict', ''),
  })
  let bad = problems(good).length
  const sh = readFileSync(new URL('infra/backup/check.sh', root), 'utf8').replace(/\r\n/g, '\n')
  for (const [name, text] of Object.entries({ '|| true': `${sh}tool verify x || true\n`, '|| :': `${sh}tool verify x || :\n`, 'set +e': `${sh}set +e\n`, 'no pipefail': sh.replace('set -euo pipefail', 'set -eu'), 'exit 0': `${sh}exit 0\n`, 'exit': sh.replace('t=$(mktemp -d)', 'exit\nt=$(mktemp -d)'), 'exit # done': `${sh}exit # done\n`, 'exit $?': `${sh}exit $?\n`, "exit '0'": `${sh}exit '0'\n`, 'exit > file': `${sh}exit 2>/dev/null\n`, 'exec true': `${sh}exec true\n`, 'exit in case': `${sh}case $x in a) exit;; esac\n`, 'exit $? in case': `${sh}case $x in a) exit $?;; esac\n`, 'exit "0" in case': `${sh}case $x in\na) exit "0";;\nesac\n`, 'builtin exit': `${sh}builtin exit\n`, 'command exit $?': `${sh}command exit $?\n`, 'eval exit': `${sh}eval exit\n`, '\\exit': `${sh}\\exit\n`, 'exit 256': `${sh}exit 256\n`, 'A=1 exit': `${sh}A=1 exit\n`, 'x && echo': `${sh}tool verify x && echo fine\n`, 'if x': `${sh}if tool verify x; then echo fine; fi\n`, '! x': `${sh}! tool verify x\n`, 'while x': `${sh}while tool verify x; do echo; done\n`, 'echo $( )': `${sh}echo "$(tool verify x)"\n`, '[ -z $( ) ]': `${sh}[ -z "$(tool verify x)" ]\n`, 'x &': `${sh}tool verify x & wait\n`, '<( )': `${sh}cat <(tool verify x)\n`, '-exec': `${sh}find . -exec false \\;\n`, 'local x=$( )': `${sh}f() { local x=$(false); }\n` })) {
    const ok = scriptProblems('infra/backup/check.sh', sh).length === 0 && scriptProblems('x', text).length > 0; if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'} notices in a script: ${name}`)
  }
  for (const [name, text] of Object.entries(broken)) { const ok = text !== good && problems(text).length > 0; if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'} notices: ${name}`) }
  { const ok = scriptProblems('infra/backup/check.sh', 'set -euo pipefail\necho PASS\n').length > 0; if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'} notices a script that checks nothing any more`) }
  if (bad) { console.error('the check itself does not work'); process.exit(1) }
} else {
  const found = files.flatMap((f) => problems(readFileSync(new URL(f, dir), 'utf8')).map((p) => `${f}: ${p}`))
  for (const f of scripts) found.push(...scriptProblems(f, readFileSync(new URL(f, root), 'utf8')))
  if (found.length) { console.error(found.join('\n')); process.exit(1) }
  console.log(`every check is in place, and no known way to hide a failure was found: ${files.length} workflow file(s), ${scripts.length} scripts`)
}
