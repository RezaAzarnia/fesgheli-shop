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
[ "${#configs[@]}" -ge 100 ] || { echo 'too few rules'; exit 1; }
chmod -R a+rX "$rules"
scan() { docker run --rm --network none -v "$1:/src:ro" -v "$rules:/rules:ro" -w /src "$IMAGE" semgrep scan "${configs[@]}" --metrics off --disable-version-check --error "${@:2}"; }
# A scan that finds nothing is only worth something if it can find something.
bad=$(mktemp -d); chmod a+rx "$bad"; printf '%s\n' "const cp = require('child_process')" 'module.exports = function (input) { cp.exec("ls " + input) }' > "$bad/bad.js"
code=0; scan "$bad" --no-git-ignore . > "$bad.log" 2>&1 || code=$?
[ "$code" = 1 ] || { cat "$bad.log"; echo "the planted fault was not found (exit $code)"; exit 1; }
echo 'PASS a planted fault is found'
scan "$PWD" --exclude prototypes --exclude back apps infra scripts front/src
echo "rules of commit $commit"
