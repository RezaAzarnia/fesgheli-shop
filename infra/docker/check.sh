#!/usr/bin/env bash
# Builds and starts the whole stack with one-off passwords, then checks how it behaves. Used by CI; needs Docker.
set -euo pipefail
cd "$(dirname "$0")/../.."
envfile=$(mktemp); chmod 600 "$envfile"
for v in POSTGRES_ADMIN_PASSWORD APP_DB_PASSWORD MIGRATOR_DB_PASSWORD REDIS_PASSWORD AUTH_SECRET DATA_ENCRYPTION_KEY; do echo "$v=$(openssl rand -hex 32)"; done > "$envfile"
dc() { docker compose --env-file "$envfile" -f infra/docker/compose.yml "$@"; }
finish() { code=$?; if [ $code -ne 0 ]; then dc ps -a; dc logs --tail 60; fi; dc down -v --timeout 10 >/dev/null 2>&1 || true; rm -f "$envfile"; exit $code; }
trap finish EXIT
ok() { echo "PASS $1"; }
fail() { echo "FAIL $1"; exit 1; }
ready() { curl -fsS --max-time 5 http://127.0.0.1:3100/health/ready >/dev/null; }

# A probe that itself fails must not count as a good answer, so every check below waits for an exact one.
not_root() { local u; u=$(dc exec -T "$1" id -u); [[ $u =~ ^[1-9][0-9]*$ ]] || fail "$1 runs as root (uid: ${u:-unknown})"; }

dc build api migrate
dc up --wait --wait-timeout 240 api worker
# "x && ok" alone would pass over a failure: set -e ignores the left side.
ready || fail 'the API is not ready'; ok 'image builds, migrations run, API and worker are healthy'
for s in api worker; do
  not_root "$s"
  [ "$(docker inspect "$(dc ps -q $s)" --format '{{.HostConfig.ReadonlyRootfs}}')" = true ] || fail "$s has a writable file system"
  w=$(dc exec -T "$s" sh -c 'if touch /tmp/x 2>/dev/null; then echo writable; else echo read-only; fi'); [ "$w" = read-only ] || fail "$s can write to its image"
done
not_root redis; ok 'not root, read-only file system'
dc exec -T api sh -c '! command -v npm && for p in src test prisma .env node_modules/prisma node_modules/typescript; do [ ! -e /app/$p ] || { echo $p; exit 1; }; done' || fail 'development files are in the image'
envs=$(docker inspect fesgheli-api:local --format '{{range .Config.Env}}{{println .}}{{end}}'); [[ $envs == *PATH=* ]] || fail 'the environment of the image cannot be read'
if grep -qiE 'password|secret|_url=|key=' <<< "$envs"; then fail 'the image has secrets in its environment'; fi
layers=$(docker history --no-trunc fesgheli-api:local); [[ $layers == *COPY* ]] || fail 'the layers of the image cannot be read'
while IFS== read -r _ v; do [ -n "$v" ] || fail 'an empty password'; [[ $layers != *"$v"* ]] || fail 'a password is in an image layer'; done < "$envfile"
ok 'no development files or secrets in the image'
published=$(dc ps -q | xargs docker inspect --format '{{range .NetworkSettings.Ports}}{{range .}}{{.HostIp}}:{{.HostPort}} {{end}}{{end}}' | tr -d ' \n')
[ "$published" = 127.0.0.1:3100 ] || fail "published ports: $published"; ok 'only the API has a port, on localhost'
reach() { dc exec -T postgres bash -c "if timeout 5 bash -c '</dev/tcp/$1' 2>/dev/null; then echo open; else echo closed; fi"; }
r=$(reach 127.0.0.1/5432); [ "$r" = open ] || fail 'the network probe itself does not work'
r=$(dc exec -T api node -e "const s=require('net').connect(443,'1.1.1.1');const say=(x)=>{console.log(x);process.exit()};s.on('connect',()=>say('open')).on('error',()=>say('closed'));setTimeout(()=>say('closed'),5000)"); [ "$r" = open ] || fail 'the address used for the next check cannot be reached from anywhere'
r=$(reach 1.1.1.1/443); [ "$r" = closed ] || fail 'the database can reach the internet'; ok 'the database network is closed'

sql() { dc exec -T postgres psql -U postgres -At -d fesgheli_dev -c "$1"; }
sql "INSERT INTO store_settings(key,value) VALUES ('check.marker','1')" >/dev/null
dc stop redis >/dev/null; curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3100/health/ready | grep -q 503 || fail 'ready without Redis'
dc start redis >/dev/null; timeout 60 bash -c 'until curl -fsS http://127.0.0.1:3100/health/ready >/dev/null 2>&1; do sleep 1; done'; ok 'recovers after Redis was down'
start=$(date +%s); dc stop api worker >/dev/null; took=$(( $(date +%s) - start ))
for s in api worker; do c=$(docker inspect "$(dc ps -aq $s)" --format '{{.State.ExitCode}}'); [ "$c" = 0 ] || [ "$c" = 143 ] || fail "$s did not stop by itself (exit: ${c:-unknown})"; done; ok "graceful stop (${took}s)"
dc down --timeout 60 >/dev/null; dc up --wait --wait-timeout 180 api worker >/dev/null
[ "$(sql "SELECT value FROM store_settings WHERE key='check.marker'")" = 1 ] || fail 'data was lost with the containers'; ok 'data survives new containers'
docker image inspect fesgheli-api:local --format 'image size: {{.Size}} bytes'
