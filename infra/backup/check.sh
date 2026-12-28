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
node -e 'const [a,b]=process.argv.slice(1).map((f)=>JSON.parse(require("fs").readFileSync(f,"utf8")));console.log(JSON.stringify({...a,identity:b.identity}))' "$t/key.json" "$t/other.json" > "$t/mixed.json"
tool check-key < "$t/key.json"
notkey() { tool check-key < "$1"; }
refused 'does not open the backups' notkey "$t/mixed.json"
f="$t/out/ci.dump.age"
export PGDATABASE=fesgheli_test; tool create "$f"; tool verify "$f"
[ "$(head -c 21 "$f")" = age-encryption.org/v1 ] || fail 'not encrypted'
if grep -qa PGDMP "$f"; then fail 'readable dump'; fi
[ "$(find "$t/out" -type f | wc -l)" = 2 ] || fail 'something else was left behind'; echo 'PASS encrypted, nothing readable left behind'

sql postgres 'CREATE DATABASE nothing' >/dev/null; empty() { PGDATABASE=nothing tool create "$t/bad.dump.age"; }
refused 'nothing to back up' empty

sql postgres "CREATE DATABASE restored TEMPLATE template0 LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C.UTF-8' LOCALE 'C'" >/dev/null
export PGDATABASE=restored
back() { tool restore "$1" < "$2"; }
refused 'the key pack has no private key' back "$f" <(echo '{}')
refused 'no identity matched' back "$f" "$t/mixed.json"   # everything fits but the private key: age itself refuses
refused 'the description was changed' back "$f" "$t/other.json"
mkdir "$t/bad"; cp "$f" "$f.json" "$t/bad/"; printf 'damaged!' | dd of="$t/bad/ci.dump.age" bs=1 seek=5000 conv=notrunc status=none
refused 'the checksum does not match' back "$t/bad/ci.dump.age" "$t/key.json"
[ "$(sql restored "SELECT count(*) FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema')")" = 0 ] || fail 'a refused backup left something in the database'
back "$f" "$t/key.json"
refused 'the target database is not empty' back "$f" "$t/key.json"
shape="SELECT md5(string_agg(x, '|' ORDER BY x COLLATE \"C\")) FROM (SELECT conrelid::regclass || pg_get_constraintdef(oid) x FROM pg_constraint WHERE connamespace IN ('public'::regnamespace,'pgboss'::regnamespace) UNION ALL SELECT indexdef FROM pg_indexes WHERE schemaname IN ('public','pgboss') UNION ALL SELECT tgrelid::regclass || pg_get_triggerdef(oid) FROM pg_trigger WHERE NOT tgisinternal) t"
# Right by right: after a restore PostgreSQL writes default rights as NULL, which means the same.
mine="('public'::regnamespace,'pgboss'::regnamespace)"
rights="SELECT count(*) || ' ' || md5(string_agg(x, '|' ORDER BY x COLLATE \"C\")) FROM (
  SELECT concat_ws(' ', c.oid::regclass, c.relowner::regrole, a.grantor::regrole, a.grantee::regrole, a.privilege_type, a.is_grantable) x FROM pg_class c LEFT JOIN LATERAL aclexplode(coalesce(c.relacl, acldefault(CASE WHEN c.relkind = 'S' THEN 's' ELSE 'r' END::\"char\", c.relowner))) a ON true WHERE c.relnamespace IN $mine
  UNION ALL SELECT concat_ws(' ', p.oid::regprocedure, p.proowner::regrole, a.grantor::regrole, a.grantee::regrole, a.privilege_type, a.is_grantable) FROM pg_proc p LEFT JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a ON true WHERE p.pronamespace IN $mine
  UNION ALL SELECT concat_ws(' ', n.nspname, n.nspowner::regrole, a.grantor::regrole, a.grantee::regrole, a.privilege_type, a.is_grantable) FROM pg_namespace n LEFT JOIN LATERAL aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) a ON true WHERE n.oid IN $mine) t"
for q in "$shape" "$rights" 'SELECT count(*) FROM audit_logs' 'SELECT count(*) FROM customers'; do
  a=$(sql fesgheli_test "$q"); b=$(sql restored "$q"); echo "original $a, restored $b"
  if [ -z "$a" ] || [ "$a" != "$b" ]; then fail 'the restored database differs'; fi
done
# The comparison must be able to find a difference.
sql restored 'REVOKE SELECT ON customers FROM fesgheli_runtime' >/dev/null
[ "$(sql fesgheli_test "$rights")" != "$(sql restored "$rights")" ] || fail 'a missing right is not noticed'
echo 'PASS the restored database is the same: rows, constraints, indexes, triggers, owners, rights'

# The pictures: the same guarantees for the folder.
id=00000000-0000-4000-8000-000000000001; export MEDIA_ROOT="$t/media"
mkdir -p "$MEDIA_ROOT/products/$id" "$MEDIA_ROOT/incoming"
head -c 300000 /dev/urandom > "$MEDIA_ROOT/products/$id/320.webp"; echo READABLE-PICTURE > "$MEDIA_ROOT/products/$id/master.webp"; : > "$MEDIA_ROOT/incoming/$id"
echo x > "$MEDIA_ROOT/note.txt"; refused 'do not belong there' tool create-media "$t/out/ci.media.age"; rm "$MEDIA_ROOT/note.txt"
g="$t/out/ci.media.age"; tool create-media "$g"; tool verify "$g"
if grep -qa READABLE-PICTURE "$g"; then fail 'readable pictures'; fi
into() { MEDIA_ROOT="$1" tool restore-media "$2" < "$3"; }
refused 'the description was changed' into "$t/back" "$g" "$t/other.json"
refused 'no identity matched' into "$t/back" "$g" "$t/mixed.json"
refused 'not empty' into "$MEDIA_ROOT" "$g" "$t/key.json"
refused 'not a backup of pictures' into "$t/back" "$f" "$t/key.json"
refused 'not a backup of a database' back "$g" "$t/key.json"
cp "$g" "$g.json" "$t/bad/"; printf 'damaged!' | dd of="$t/bad/ci.media.age" bs=1 seek=5000 conv=notrunc status=none
refused 'the checksum does not match' into "$t/back" "$t/bad/ci.media.age" "$t/key.json"
if [ -e "$t/back" ]; then fail 'a refused backup left files behind'; fi
into "$t/back" "$g" "$t/key.json"; diff -r "$MEDIA_ROOT" "$t/back" || fail 'the restored pictures differ'
MEDIA_ROOT="$t/none" refused 'is not there' tool create-media "$t/out/none.media.age"; mkdir "$t/none"; MEDIA_ROOT="$t/none" tool create-media "$t/out/none.media.age"; into "$t/back-none" "$t/out/none.media.age" "$t/key.json"
[ -d "$t/back-none" ] || fail 'no folder for no pictures'
echo 'PASS the pictures come back byte for byte, only with the key, and never over others'
