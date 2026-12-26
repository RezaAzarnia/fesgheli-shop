#!/usr/bin/env bash
# Security rules for the code, always the same ones: tool by digest, rules by commit and name (rules.txt). Needs Docker. Used by CI.
set -euo pipefail
cd "$(dirname "$0")/../.."
IMAGE=semgrep/semgrep:1.190.0@sha256:2408c330d17e5454690bb878ecbe48161ca20dca131c763128f0dc4b01e27d40
commit=$(head -n 1 infra/semgrep/rules.txt); [[ $commit =~ ^[0-9a-f]{40}$ ]] || { echo 'rules.txt has no commit'; exit 1; }
rules=$(mktemp -d)
git init -q "$rules"
git -C "$rules" fetch -q --depth 1 https://github.com/semgrep/semgrep-rules "$commit"   # git checks the content against the commit id
git -C "$rules" checkout -q FETCH_HEAD
[ "$(git -C "$rules" rev-parse HEAD)" = "$commit" ] || { echo 'another commit was delivered'; exit 1; }
configs=()
while read -r f; do [ -f "$rules/$f" ] || { echo "missing rule file: $f"; exit 1; }; configs+=(--config "/rules/$f"); done < <(tail -n +2 infra/semgrep/rules.txt)
FILES=116   # changed on purpose, together with rules.txt
[ "${#configs[@]}" = $((2 * FILES)) ] || { echo "rules.txt names $((${#configs[@]} / 2)) files, expected $FILES"; exit 1; }
chmod -R a+rX "$rules"
scan() { docker run --rm --network none -v "$1:/src:ro" -v "$rules:/rules:ro" -w /src "$IMAGE" semgrep scan "${configs[@]}" --metrics off --disable-version-check --error "${@:2}"; }
# A scan that finds nothing is only worth something if it can find something.
# One fault for JavaScript, one for TypeScript, each written the way its rule describes it.
bad=$(mktemp -d); chmod a+rx "$bad"
printf '%s\n' "const cp = require('child_process')" 'exports.handler = async (event) => { cp.exec(`ls ${event.file}`) }' > "$bad/bad.js"
printf '%s\n' "import https from 'node:https'" 'export const agent = new https.Agent({ rejectUnauthorized: false })' > "$bad/bad.ts"
code=0; scan "$bad" --no-git-ignore . > "$bad.log" 2>&1 || code=$?
[ "$code" = 1 ] && grep -q detect-child-process "$bad.log" && grep -q bypass-tls-verification "$bad.log" || { cat "$bad.log"; echo "the planted faults were not both found (exit $code)"; exit 1; }
echo 'PASS planted faults are found'
all=$(mktemp); scan "$PWD" --verbose --exclude prototypes --exclude back apps infra scripts front/src 2>&1 | tee "$all"   # --verbose names every file that was skipped
seen=$(sed 's/\x1b\[[0-9;]*m//g' "$all" | sed -n 's/.*Targets scanned: \([0-9]*\).*/\1/p' | tail -n 1)
[ "${seen:-0}" -ge 120 ] || { echo "only ${seen:-0} files were scanned"; exit 1; }
echo "rules of commit $commit"
