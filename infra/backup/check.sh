#!/usr/bin/env bash
# Proves the encrypted backup on a throw-away server: it opens only with its key, unchanged, and gives back the same database.
# Used by CI after the tests, so the database holds rows. Needs Docker, and PGPORT and PGPASSWORD of the administrator.
set -euo pipefail
cd "$(dirname "$0")/../.."
SERVER=postgres:18.7-bookworm@sha256:d010eedf02d9fddccef1645e12d6ea4154b2b412606e130bc2149740613fcbc0
t=$(mktemp -d); mkdir "$t/bin" "$t/out"
curl -fsSL --max-time 120 -o "$t/age.tgz" https://github.com/FiloSottile/age/releases/download/v1.4.0/age-v1.4.0-linux-amd64.tar.gz
echo "63d2f666efd5456eff86c956449ecb322f2b6eb6c5a5af4714ebb318650867cd  $t/age.tgz" | sha256sum -c -
tar -xzf "$t/age.tgz" -C "$t"
# The programs of the server's own version; the runner has older ones.
for p in pg_dump pg_restore; do printf '#!/bin/sh\nexec docker run --rm -i --network host -e PGHOST -e PGPORT -e PGUSER -e PGPASSWORD -e PGDATABASE %s %s "$@"\n' "$SERVER" "$p" > "$t/bin/$p"; chmod +x "$t/bin/$p"; done
export PGHOST=127.0.0.1 PGUSER=postgres AGE="$t/age/age" PG_BIN="$t/bin"
tool() { node infra/backup/backup.mjs "$@"; }
sql() { PGDATABASE=$1 psql -X -At -v ON_ERROR_STOP=1 -c "$2"; }
fail() { echo "FAIL $1"; exit 1; }
# The tool must fail, and for the right reason.
refused() { local want=$1 log; shift; if log=$("$@" 2>&1); then fail "not refused: $want"; fi; [[ $log == *"$want"* ]] || fail "refused for another reason: $log"; echo "PASS refused: $want"; }
field() { node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))[process.argv[2]])' "$1" "$2"; }

(umask 077; tool keygen > "$t/key.json"; tool keygen > "$t/other.json")
BACKUP_RECIPIENT=$(field "$t/key.json" recipient); BACKUP_MAC_KEY=$(field "$t/key.json" macKey); export BACKUP_RECIPIENT BACKUP_MAC_KEY
f="$t/out/ci.dump.age"
export PGDATABASE=fesgheli_test; tool create "$f"; tool verify "$f"
[ "$(head -c 21 "$f")" = age-encryption.org/v1 ] || fail 'not encrypted'
if grep -qa PGDMP "$f"; then fail 'readable dump'; fi
[ "$(find "$t/out" -type f | wc -l)" = 2 ] || fail 'something else was left behind'; echo 'PASS encrypted, nothing readable left behind'

sql postgres "CREATE DATABASE restored TEMPLATE template0 LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C.UTF-8' LOCALE 'C'" >/dev/null
export PGDATABASE=restored
back() { tool restore "$1" < "$2"; }
refused 'the key pack has no private key' back "$f" <(echo '{}')
refused 'the description was changed' back "$f" "$t/other.json"
mkdir "$t/bad"; cp "$f" "$f.json" "$t/bad/"; printf 'damaged!' | dd of="$t/bad/ci.dump.age" bs=1 seek=5000 conv=notrunc status=none
refused 'the checksum does not match' back "$t/bad/ci.dump.age" "$t/key.json"
[ "$(sql restored "SELECT count(*) FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema')")" = 0 ] || fail 'a refused backup left something in the database'
back "$f" "$t/key.json"
refused 'the target database is not empty' back "$f" "$t/key.json"
shape="SELECT md5(string_agg(x, '|' ORDER BY x COLLATE \"C\")) FROM (SELECT conrelid::regclass || pg_get_constraintdef(oid) x FROM pg_constraint WHERE connamespace IN ('public'::regnamespace,'pgboss'::regnamespace) UNION ALL SELECT indexdef FROM pg_indexes WHERE schemaname IN ('public','pgboss') UNION ALL SELECT tgrelid::regclass || pg_get_triggerdef(oid) FROM pg_trigger WHERE NOT tgisinternal UNION ALL SELECT oid::regclass || relowner::regrole::text || coalesce(relacl::text, '') FROM pg_class WHERE relnamespace IN ('public'::regnamespace,'pgboss'::regnamespace)) t"
for q in "$shape" 'SELECT count(*) FROM audit_logs' 'SELECT count(*) FROM customers'; do
  a=$(sql fesgheli_test "$q"); b=$(sql restored "$q"); echo "original $a, restored $b"
  if [ -z "$a" ] || [ "$a" != "$b" ]; then fail 'the restored database differs'; fi
done
echo 'PASS the restored database is the same: rows, constraints, indexes, triggers, owners, rights'
