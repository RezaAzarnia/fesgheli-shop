# Local development

## Everyday commands (Windows)

| Task | Command |
|---|---|
| Start everything | `D:\fesgheli-dev\scripts\start.cmd` |
| Stop, restart | `stop.cmd`, `restart.cmd` in the same folder |
| What runs, is it healthy | `status.cmd`, `health.cmd` |
| All tests | `test.cmd`; with the storefront and the panel: `test.cmd -Frontend` |
| Account of the owner | `owner.cmd`: asks for e-mail and name, then opens the page that sets the password. Password or phone lost: `owner.cmd -Reset` |
| The shop with the 35 sample goods | `reset-test-db`, then `$env:FESGHELI_TEST_ENV='D:\fesgheli-dev\config\api.test.env'; node front/e2e/with-api.mjs --stay`: http://127.0.0.1:3112 until Ctrl+C. It uses the test database; the shop on 3102 shows only goods that were really published |
| Backup, restore | `backup.cmd` (encrypted); `restore.cmd` restores the newest one into a **separate** database. Copies elsewhere, the key, cleaning up: [BACKUP_AND_DISASTER_RECOVERY.md](BACKUP_AND_DISASTER_RECOVERY.md) |
| Copy of the backup key | `backup-key.cmd -File <path on a USB disk>`. **Do this once**, or a lost PC means lost backups |
| New password for Garnet | `rotate-redis.cmd`: changes it in every file, restarts Garnet, API and worker, proves that the old one is refused and the data is still there |
| Which settings exist | `settings.cmd`: names only. **Never print the files in `config` themselves**, not even filtered: on 2026-12-27 a filter for `NAME=value` let the password in `garnet.conf`, a JSON file, through |
| Self-test of all commands | `powershell -ExecutionPolicy Bypass -File infra\windows\test-environment.ps1`, in an environment of its own under `D:\fesgheli-dev\selftest`. With `-ApiTests`: the test suites there. One runs at a time on this PC: a second one says so and waits. Every command, its time and its answer are in `commands.log` of the run |
| Runs left behind | The same script with `-List`, then `-Remove <run id>`. A failed run is kept as evidence |
| One service only | add `-Only postgres`, `redis`, `api`, `worker`, `storefront`, `admin` or `infra` |

`restore.cmd -File <backup> -IntoDev` replaces the development database. Stop the API first. It takes a backup and keeps the old database under another name.
First setup, or after a clean clone: `powershell -ExecutionPolicy Bypass -File infra\windows\fesgheli.ps1 setup`. It is safe to repeat.

| Service | Address (this PC only) |
|---|---|
| PostgreSQL | `127.0.0.1:5434` |
| Garnet (Redis protocol) | `127.0.0.1:6381` |
| API; Swagger in development | http://127.0.0.1:3100, `/docs` |
| Worker (background jobs) | no port; `status` and `health` show it |
| Panel | http://localhost:3101. Write `localhost`, not the number: only there does a browser keep the sign-in without TLS |
| Storefront | http://127.0.0.1:3102 |

If a port is taken, the script refuses and names the process; it never stops it. Change the number in `D:\fesgheli-dev\config\ports.json` and run `setup` again.

## Where things are

The source is in `D:\FESGHELI\fesgheli-shop`. If it is moved, run `setup` once: it rewrites the commands. `D:\fesgheli-dev` holds everything that is not source code: `postgres`, `redis` (each with `bin`, `data`, `logs`), `backups`, `media` (pictures of the goods), `config`, `downloads`, `logs`, `scripts`, `cache`, `tmp`. Nothing is installed in Windows: no service, no PATH or registry change.
Passwords are random and only in `config`, readable by your Windows user. Never copy them into the repository.

## Verified downloads

| Program | Version | Source and check |
|---|---|---|
| PostgreSQL | 18.7 | EDB zip, linked from postgresql.org; valid EDB signature |
| Microsoft Garnet | 2.2.15 | github.com/microsoft/garnet release; digest matches; valid Microsoft signature |
| age, in `tools\age` | 1.4.0 | github.com/FiloSottile/age release; published digest matches |
| gitleaks, in `tools\gitleaks` | 8.30.1 | github.com/gitleaks/gitleaks release; checksum file matches |
| .NET runtime (portable, needed by Garnet) | 10.0.16 | Microsoft feed; published SHA-512 matches |

Fingerprints: `D:\fesgheli-dev\downloads\SHA256SUMS`. PostgreSQL and Garnet limits: [ADR 0003](adr/0003-garnet-in-development.md).

## Working on the API

In `apps/api`: `npm run lint`, `typecheck`, `build`, `test`, `openapi` (rewrites `openapi.json`), `probe:redis` (which Redis commands the running server supports; Garnet lacks some).
Tests use only `fesgheli_test`, with a role that cannot open the development database.

**Signing in locally.** `SMS_PROVIDER=sandbox` sends nothing: codes are written to `D:\fesgheli-dev\config\sms-sandbox.log`. First owner: `owner.cmd`. The configuration refuses the sandbox in production.

**Paying locally.** `PAYMENT_PROVIDER=sandbox` leads to a page of our own on which one chooses how the payment ends; no money moves. `none` closes the checkout. The configuration refuses the sandbox in production. Expiry and lost returns need a running worker. The checkout also stays closed until a way of sending is made in the panel.

**The sample goods.** Only on request, and only as drafts: `node scripts/storefront-products.mjs > products.json` in the repository, then in `apps/api` `node --env-file=D:\fesgheli-dev\config\api.dev.env dist/products/import-cli.js --file <products.json> --pictures ..\..\front\public\assets\images\products`. Needs the starter data (`dist/catalog/starter-cli.js`) and a running worker for the pictures. A second run changes nothing.
**Starter data.** Categories, colours, sizes and attributes for an empty shop, once: `node --env-file=D:\fesgheli-dev\config\api.dev.env dist/catalog/starter-cli.js` in `apps/api`. A second run changes nothing.
After an update that needs new settings, run `setup`: it adds the missing ones and keeps the others.

A schema change: edit `prisma/schema.prisma`, write the SQL migration **with its grants**, run `setup`, run the tests. The drift test compares both.

## Map keys

`setup` creates `D:\fesgheli-dev\config\map.env` with two empty lines. Fill in what you have and restart the storefront.

| Name | Used for | Secret |
|---|---|---|
| `NESHAN_SERVICE_API_KEY` | Address search, in the development server only | Yes: never in Git, never with the prefix `VITE_` |
| `VITE_NESHAN_MAP_KEY` | Map tiles in the browser | No, every visitor can read it. Limit it to your domain in the Neshan panel |

## Docker

Docker is not installed on this PC. `infra/docker/check.sh` builds and checks the whole stack; the CI job `docker` runs it. State: [ENGINEERING_COMPLIANCE_MATRIX.md](ENGINEERING_COMPLIANCE_MATRIX.md), OPS-05.

## Remove everything

Take a backup elsewhere if needed, run `stop.cmd`, delete `D:\fesgheli-dev` and, once no backup is needed any more, the key in `%LOCALAPPDATA%\Fesgheli`. Nothing else remains.
