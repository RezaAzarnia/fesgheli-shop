// Encrypted backups of a PostgreSQL database. Used by infra/windows/fesgheli.ps1 and by CI; the same tool is meant for the server.
//   backup.mjs keygen                 prints a new key pack as JSON: { identity, recipient, macKey }
//   backup.mjs create <file.dump.age> writes the file and <file>.json beside it
//   backup.mjs create-media <file.media.age>  the pictures of MEDIA_ROOT, with a description of the same kind
//   backup.mjs restore-media <file>   into MEDIA_ROOT, which must be empty or missing; every checksum is compared. Key pack on stdin
//   backup.mjs verify <file>          checksum and origin; needs no private key
//   backup.mjs check-key              the key pack on stdin really opens what BACKUP_RECIPIENT closes
//   backup.mjs restore <file>         decrypts into the database of PG*, which must be empty, and compares every row count. Key pack on stdin
// Settings come from the environment, never from arguments, which every program on the computer can read:
//   PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE, PG_BIN (folder of pg_dump), AGE (path of age), BACKUP_RECIPIENT, BACKUP_MAC_KEY
//   DATA_ENCRYPTION_KEY (optional): only its fingerprint is written down, to notice later that a backup needs another one
// The readable dump never touches a disk: pg_dump writes into age, age writes into pg_restore.
// Pictures: for each file one line of JSON { name, bytes, sha256 }, then its bytes; at the end the line { end: number of files }.
import { spawn } from 'node:child_process'
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { closeSync, createReadStream, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, dirname, join, relative, sep } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { text } from 'node:stream/consumers'

const need = (name) => { const v = process.env[name]; if (!v) throw new Error(`${name} is not set`); return v }
const exe = process.platform === 'win32' ? '.exe' : ''
const age = () => need('AGE'), pg = (tool) => join(need('PG_BIN'), tool + exe)
/** Secrets of this tool are not handed on to the programs it starts. */
const quietEnv = () => { const { BACKUP_MAC_KEY: _m, BACKUP_RECIPIENT: _r, DATA_ENCRYPTION_KEY: _d, ...rest } = process.env; return rest }

/** Starts a program. "done" fails on any exit code but 0, with the program's own words. */
function run(file, args, stdio) {
  const p = spawn(file, args, { stdio: [stdio[0], stdio[1], 'pipe'], env: quietEnv(), windowsHide: true })
  const said = text(p.stderr)
  const done = new Promise((ok, no) => { p.once('error', no); p.once('close', async (code) => (code === 0 ? ok() : no(new Error(`${basename(file)} failed (${code}): ${(await said).trim().slice(0, 1500)}`)))) })
  done.catch(() => undefined) // awaited below, together with the others
  return { p, done }
}
/** Every part must succeed. The first real reason is reported, not the broken pipe it causes. */
async function all(...parts) {
  const failed = (await Promise.allSettled(parts)).filter((r) => r.status === 'rejected').map((r) => r.reason)
  const real = failed.find((e) => !/EPIPE|ERR_STREAM_PREMATURE_CLOSE|EOF/.test(`${e.code} ${e.message}`)) ?? failed[0]
  if (real) throw real
}

const sha256 = async (file) => { const h = createHash('sha256'); await pipeline(createReadStream(file), h); return h.digest('hex') }
const macKey = () => { const k = need('BACKUP_MAC_KEY'); if (!/^[0-9a-f]{64}$/.test(k)) throw new Error('BACKUP_MAC_KEY needs 64 hexadecimal characters'); return Buffer.from(k, 'hex') }
/** Anyone who knows the public recipient could write a file that decrypts. The MAC shows that it is one of ours. */
const seal = (m) => createHmac('sha256', macKey()).update(JSON.stringify(m)).digest('hex')

/** Parts of the database are encrypted with this key (second factors of the staff). Random 256 bits, so a hash gives nothing away. */
const dataKey = () => (process.env.DATA_ENCRYPTION_KEY ? createHash('sha256').update(`fesgheli-data-key:${process.env.DATA_ENCRYPTION_KEY}`).digest('hex').slice(0, 16) : null)
/** Really on the disk, also if the power fails a moment later. */
const flush = (file) => { const f = openSync(file, 'r+'); try { fsyncSync(f) } finally { closeSync(f) } }

async function connect() {
  const { Client } = createRequire(new URL('../../apps/api/package.json', import.meta.url))('pg')
  const c = new Client({ host: need('PGHOST'), port: Number(need('PGPORT')), user: need('PGUSER'), password: need('PGPASSWORD'), database: need('PGDATABASE') })
  await c.connect()
  return c
}
async function rowCounts(c) {
  const { rows } = await c.query("SELECT n.nspname AS s, t.relname AS t FROM pg_class t JOIN pg_namespace n ON n.oid = t.relnamespace WHERE t.relkind = 'r' AND n.nspname NOT LIKE 'pg\\_%' AND n.nspname <> 'information_schema' ORDER BY n.nspname COLLATE \"C\", t.relname COLLATE \"C\"")
  const out = {}
  for (const { s, t } of rows) out[`${s}.${t}`] = Number((await c.query(`SELECT count(*) AS n FROM ${c.escapeIdentifier(s)}.${c.escapeIdentifier(t)}`)).rows[0].n)
  return out
}

async function create(file) {
  if (!/\.dump\.age$/.test(file)) throw new Error('the name must end with .dump.age')
  if (existsSync(file) || existsSync(`${file}.json`)) throw new Error('this file exists already')
  const recipient = need('BACKUP_RECIPIENT'), part = `${file}.part`
  if (!/^age1[0-9a-z]{58,4000}$/.test(recipient)) throw new Error('BACKUP_RECIPIENT is not an age public key')
  macKey() // before the work, not after it
  const c = await connect()
  let mine = false, described = false
  try {
    // The dump and the row counts see the same moment, whatever is written meanwhile.
    await c.query("SET lock_timeout = '30s'") // a table locked by something else must not hold the backup up for ever
    await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
    const { rows: [s] } = await c.query("SELECT pg_export_snapshot() AS id, now() AS at, current_setting('server_version') AS version")
    const rows = await rowCounts(c)
    if (!rows['public._prisma_migrations']) throw new Error('this database is empty: there is nothing to back up')
    if (existsSync(part)) throw new Error(`${part} exists already`)
    mine = true
    const dump = run(pg('pg_dump'), ['-Fc', '--lock-wait-timeout=30000', `--snapshot=${s.id}`], ['ignore', 'pipe']), sealed = run(age(), ['-r', recipient, '-o', part], ['pipe', 'ignore'])
    await all(dump.done, sealed.done, pipeline(dump.p.stdout, sealed.p.stdin))
    await c.query('COMMIT')
    flush(part)
    const m = { format: 1, file: basename(file), created: s.at.toISOString(), database: process.env.PGDATABASE, server: s.version, bytes: statSync(part).size, sha256: await sha256(part), recipient, dataKey: dataKey(), rows }
    writeFileSync(`${file}.json`, `${JSON.stringify({ ...m, mac: seal(m) }, null, 1)}\n`, { flag: 'wx', mode: 0o600 })
    described = true; flush(`${file}.json`)
    renameSync(part, file) // the file appears only when it is complete
    return m
  } catch (e) { if (mine) rmSync(part, { force: true }); if (described) rmSync(`${file}.json`, { force: true }); throw e } finally { await c.end().catch(() => undefined) }
}

/** The names that the program itself makes (storage.ts). Nothing else is taken along, and nothing else is ever written back. */
const PICTURE = /^(?:incoming\/[0-9a-f-]{36}|products\/[0-9a-f-]{36}\/[a-z0-9]{1,12}\.webp)$/
const hash = (b) => createHash('sha256').update(b).digest('hex')
const isEmpty = (dir) => !existsSync(dir) || readdirSync(dir).length === 0

/** Made after the backup of the database: a picture the database knows is then in the folder. An upload stays there for a day after it was processed (media-jobs.ts). */
async function createMedia(file) {
  if (!/\.media\.age$/.test(file)) throw new Error('the name must end with .media.age')
  if (existsSync(file) || existsSync(`${file}.json`)) throw new Error('this file exists already')
  const recipient = need('BACKUP_RECIPIENT'), part = `${file}.part`, root = need('MEDIA_ROOT')
  if (!/^age1[0-9a-z]{58,4000}$/.test(recipient)) throw new Error('BACKUP_RECIPIENT is not an age public key')
  macKey()
  if (existsSync(part)) throw new Error(`${part} exists already`)
  if (!existsSync(root)) throw new Error('the folder of the pictures is not there. Nothing was backed up') // an empty one is fine, a lost one is not
  const names = readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => relative(root, join(f.parentPath, f.name)).split(sep).join('/')).sort()
  const left = names.filter((n) => !PICTURE.test(n) && !n.endsWith('.part'))
  if (left.length) throw new Error(`${left.length} file(s) in the folder of the pictures do not belong there, the first is ${left[0]}. Nothing was backed up`)
  let files = 0, described = false
  async function* content() {
    for (const name of names) {
      if (!PICTURE.test(name)) continue // a file that is being written this moment
      let data
      try { data = readFileSync(join(root, ...name.split('/'))) } catch (e) { if (e.code === 'ENOENT') continue; throw e } // removed since the list was made
      files++
      yield Buffer.from(`${JSON.stringify({ name, bytes: data.length, sha256: hash(data) })}\n`)
      yield data
    }
    yield Buffer.from(`${JSON.stringify({ end: files })}\n`)
  }
  try {
    const sealed = run(age(), ['-r', recipient, '-o', part], ['pipe', 'ignore'])
    await all(sealed.done, pipeline(Readable.from(content()), sealed.p.stdin))
    flush(part)
    const m = { format: 1, file: basename(file), created: new Date().toISOString(), bytes: statSync(part).size, sha256: await sha256(part), recipient, dataKey: null, rows: { pictures: files } }
    writeFileSync(`${file}.json`, `${JSON.stringify({ ...m, mac: seal(m) }, null, 1)}\n`, { flag: 'wx', mode: 0o600 })
    described = true; flush(`${file}.json`)
    renameSync(part, file)
    return m
  } catch (e) { rmSync(part, { force: true }); if (described) rmSync(`${file}.json`, { force: true }); throw e }
}

/** Exact pieces out of a stream: a line, or a number of bytes. */
function reader(stream) {
  const it = stream[Symbol.asyncIterator](); let held = Buffer.alloc(0)
  const more = async () => { const { value, done } = await it.next(); if (done) throw new Error('refused: the backup of the pictures ends too early'); held = Buffer.concat([held, value]) }
  return {
    async line() { let at; while ((at = held.indexOf(10)) < 0) { if (held.length > 1000) throw new Error('refused: this is not a backup of pictures'); await more() } const l = held.subarray(0, at).toString(); held = held.subarray(at + 1); return JSON.parse(l) },
    async bytes(n) { const parts = [held]; let have = held.length; while (have < n) { held = Buffer.alloc(0); await more(); parts.push(held); have += held.length } const whole = Buffer.concat(parts); held = whole.subarray(n); return whole.subarray(0, n) },
    async over() { if (held.length || !(await it.next()).done) throw new Error('refused: something follows after the last picture') },
  }
}

async function restoreMedia(file) {
  const pack = await readPack(), root = need('MEDIA_ROOT')
  process.env.BACKUP_MAC_KEY = pack.macKey
  const m = await verify(file)
  if (!/\.media\.age$/.test(m.file)) throw new Error('refused: this is not a backup of pictures')
  if (m.recipient !== pack.recipient) throw new Error('refused: this backup was made for another key')
  if (!isEmpty(root)) throw new Error('refused: the target folder is not empty')
  const open = run(age(), ['-d', '-i', '-', file], ['pipe', 'pipe'])
  open.p.stdin.on('error', () => undefined).end(`${pack.identity}\n`)
  const unpack = async () => {
    const from = reader(open.p.stdout)
    for (let n = 0; ; n++) {
      const h = await from.line()
      if ('end' in h) { await from.over(); if (h.end !== n || n !== m.rows.pictures) throw new Error(`the number of pictures differs from the backup: ${m.rows.pictures} -> ${n}`); return }
      if (!PICTURE.test(h.name) || !Number.isSafeInteger(h.bytes) || h.bytes < 0) throw new Error('refused: a name in the backup is not one of a picture')
      const data = await from.bytes(h.bytes), to = join(root, ...h.name.split('/'))
      if (hash(data) !== h.sha256) throw new Error(`refused: ${h.name} is damaged`)
      mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, data, { flag: 'wx' })
    }
  }
  try { await all(open.done, unpack().catch((e) => { open.p.kill(); throw e })) } catch (e) { throw e instanceof SyntaxError ? new Error('refused: this is not a backup of pictures') : e }
  mkdirSync(root, { recursive: true }) // also when there were no pictures
  return m
}

async function verify(file) {
  if (!existsSync(`${file}.json`)) throw new Error(`no description beside ${file}`)
  const { mac, ...m } = JSON.parse(readFileSync(`${file}.json`, 'utf8'))
  const [a, b] = [Buffer.from(String(mac)), Buffer.from(seal(m))]
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new Error('refused: the description was changed, or comes from somewhere else')
  if (m.format !== 1) throw new Error(`refused: unknown format ${m.format}`)
  if (m.file !== basename(file)) throw new Error(`refused: this is the description of ${m.file}`)
  if (statSync(file).size !== m.bytes || (await sha256(file)) !== m.sha256) throw new Error('refused: the checksum does not match, the backup is damaged or was changed')
  return m
}

async function readPack() {
  let pack
  try { pack = JSON.parse(await text(process.stdin)) } catch { throw new Error('the key pack is damaged') } // without the text: it holds the key
  if (!/^AGE-SECRET-KEY-[0-9A-Z-]+$/.test(pack.identity ?? '')) throw new Error('the key pack has no private key')
  return pack
}
async function checkKey() {
  macKey() // its form too: a backup would only fail later
  const pack = await readPack(), g = run(join(dirname(age()), `age-keygen${exe}`), ['-y'], ['pipe', 'pipe']), out = text(g.p.stdout)
  g.p.stdin.on('error', () => undefined).end(`${pack.identity}\n`)
  await g.done
  if ((await out).trim() !== need('BACKUP_RECIPIENT') || pack.macKey !== need('BACKUP_MAC_KEY')) throw new Error('this key does not open the backups that are made here')
  return { file: 'key', rows: {} }
}

async function restore(file) {
  const pack = await readPack()
  process.env.BACKUP_MAC_KEY = pack.macKey // the key of the pack, so that it also works on another computer
  const m = await verify(file)
  if (!/\.dump\.age$/.test(m.file)) throw new Error('refused: this is not a backup of a database')
  if (m.recipient !== pack.recipient) throw new Error('refused: this backup was made for another key')
  const c = await connect()
  try {
    if (Object.keys(await rowCounts(c)).length) throw new Error('refused: the target database is not empty')
    const open = run(age(), ['-d', '-i', '-', file], ['pipe', 'pipe']), into = run(pg('pg_restore'), ['-d', need('PGDATABASE'), '--exit-on-error', '--single-transaction'], ['pipe', 'ignore'])
    open.p.stdin.on('error', () => undefined).end(`${pack.identity}\n`) // the key goes through the pipe, not into a file or an argument
    await all(open.done, into.done, pipeline(open.p.stdout, into.p.stdin))
    const now = await rowCounts(c), different = [...new Set([...Object.keys(m.rows), ...Object.keys(now)])].filter((t) => m.rows[t] !== now[t])
    if (different.length) throw new Error(`the restored rows differ from the backup: ${different.map((t) => `${t} ${m.rows[t]} -> ${now[t]}`).join(', ')}`)
    return m
  } finally { await c.end().catch(() => undefined) }
}

async function keygen() {
  const g = run(join(dirname(age()), `age-keygen${exe}`), [], ['ignore', 'pipe']), out = text(g.p.stdout)
  await g.done
  const identity = /^AGE-SECRET-KEY-\S+$/m.exec(await out)?.[0], recipient = /public key: (age1\S+)/.exec(await out)?.[1]
  if (!identity || !recipient) throw new Error('age-keygen gave no key')
  return { identity, recipient, macKey: randomBytes(32).toString('hex') }
}

const [command, file] = process.argv.slice(2)
try {
  const commands = { keygen, create, verify, restore, 'create-media': createMedia, 'restore-media': restoreMedia, 'check-key': checkKey }
  if (!Object.hasOwn(commands, command ?? '') || (!['keygen', 'check-key'].includes(command) && !file)) throw new Error('usage: backup.mjs keygen | check-key | create <file> | create-media <file> | verify <file> | restore <file> | restore-media <file>')
  const r = await commands[command](file)
  console.log(JSON.stringify(command === 'keygen' ? r : { ok: command, file: r.file, created: r.created, bytes: r.bytes, dataMark: r.dataKey, tables: Object.keys(r.rows).length, rows: Object.values(r.rows).reduce((a, b) => a + b, 0) }))
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e)) // messages of PostgreSQL and age: neither prints a password or a key
  process.exitCode = 1
}
