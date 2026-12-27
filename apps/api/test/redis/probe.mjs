// Finds out what the configured server really supports. Run: npm run probe:redis   (REDIS_URL from the environment)
// Behaviour the backend relies on is asserted in contract.test.ts; this prints the wider picture.
// Garnet lacks some of it (ADR 0003). With --strict, as in CI on real Redis, a single NO fails the run.
import { randomUUID } from 'node:crypto'
import { Redis } from 'ioredis'

const url = process.env.REDIS_URL
process.on('unhandledRejection', () => {}) // every probe reports its own failure
const prefix = `fes:probe:${randomUUID().slice(0, 8)}`
const opts = { connectTimeout: 3000, maxRetriesPerRequest: 1 }
// A stuck connection is replaced, so that one unsupported command cannot hide the rest.
const fresh = () => { const c = new Redis(url, opts); c.on('error', () => {}); return c }
let r = fresh()
const k = (n) => `${prefix}:${n}`
const within = (p, ms = 8000) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`no result in ${ms} ms`)), ms).unref())])
const eq = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`) }
const out = []
const probe = async (area, name, fn) => { if (process.env.PROBE_TRACE) console.error(Date.now() % 1e6, name); try { await within(fn(), 3000); out.push([area, name, 'yes', '']) } catch (e) { if (/no result/.test(e.message)) { r.disconnect(); r = fresh() } out.push([area, name, 'NO', String(e.message).split('\n')[0].slice(0, 130)]) } }

const info = await r.info('server')
console.log(info.split('\r\n').filter((l) => /^(redis_version|garnet_version|valkey_version|server_name)/.test(l)).join('  '))

const cmds = {
  strings: ['SET a 1 NX PX 5000', 'SET a 2 XX KEEPTTL', 'SET a 3 GET', 'GETDEL a', 'GETEX a EX 5', 'INCRBY n 5', 'SETRANGE s 0 x', 'MSETNX m1 1 m2 2'],
  expiry: ['PEXPIRE n 5000', 'EXPIRE n 50 GT', 'EXPIRE n 50 NX', 'PTTL n', 'EXPIRETIME n', 'PERSIST n', 'EXPIREAT n 4102444800'],
  hashes: ['HSET h f 1 g 2', 'HINCRBY h f 2', 'HGETALL h', 'HRANDFIELD h', 'HEXPIRE h 10 FIELDS 1 f'],
  lists: ['RPUSH l a b c', 'LPOS l b', 'LMOVE l l2 LEFT RIGHT', 'RPOPLPUSH l l2', 'BLMOVE l l2 LEFT RIGHT 1', 'LTRIM l 0 1', 'LINSERT l2 BEFORE a z'],
  sorted_sets: ['ZADD z 1 a 2 b', 'ZADD z GT CH 5 a', 'ZRANGE z 0 -1 REV WITHSCORES', 'ZRANGEBYSCORE z 0 10 LIMIT 0 1', 'ZPOPMIN z', 'BZPOPMIN z 1', 'ZREMRANGEBYSCORE z 0 1', 'ZRANGESTORE z3 z 0 -1'],
  streams: ['XADD x * f 1', 'XADD x MAXLEN ~ 100 * f 2', 'XLEN x', 'XRANGE x - +', 'XTRIM x MAXLEN 1', 'XREAD COUNT 1 STREAMS x 0', 'XGROUP CREATE x g 0 MKSTREAM', 'XREADGROUP GROUP g c COUNT 1 STREAMS x >', 'XAUTOCLAIM x g c 0 0', 'XINFO GROUPS x'],
  server: ['SCAN 0 MATCH q COUNT 10', 'OBJECT ENCODING n', 'MEMORY USAGE n', 'CLIENT SETNAME probe', 'CONFIG GET maxmemory-policy', 'COPY n n2', 'WAIT 0 10', 'TYPE n'],
}
for (const [area, list] of Object.entries(cmds)) for (const line of list) {
  const [c, ...a] = line.split(' ')
  const keyless = ['SCAN', 'CLIENT', 'CONFIG', 'WAIT'].includes(c)
  const fix = a.map((v, i) => {
    if (keyless) return v
    const isKey = c === 'MSETNX' ? i % 2 === 0 : ['OBJECT', 'MEMORY', 'XGROUP', 'XINFO'].includes(c) ? i === 1 : ['XREAD', 'XREADGROUP'].includes(c) ? a[i - 1] === 'STREAMS' : ['LMOVE', 'RPOPLPUSH', 'BLMOVE', 'ZRANGESTORE', 'COPY'].includes(c) ? i < 2 : i === 0
    return isKey ? k(v) : v
  })
  await probe(area, line, () => r.call(c, ...fix))
}

await probe('lua', 'cjson, cmsgpack, struct', async () => eq(await r.eval("local o=cjson.decode(ARGV[1]) local p=cmsgpack.unpack(cmsgpack.pack({1,o.a})) return {p[2], cjson.encode({x=1}), struct.pack('>I2',1)}", 0, '{"a":7}'), [7, '{"x":1}', '\u0000\u0001']))
await probe('lua', 'redis.call TIME, error_reply, pcall', async () => { await r.eval("local t=redis.call('TIME') local e=redis.pcall('INCR') if not e.err then return redis.error_reply('x') end return t[1]", 0) })
await probe('lua', 'EVALSHA and NOSCRIPT', async () => { const s = `return '${prefix}'`; const sha = await r.script('LOAD', s); eq(await r.evalsha(sha, 0), prefix); await r.evalsha('f'.repeat(40), 0).then(() => { throw new Error('accepted') }, (e) => { if (!/NOSCRIPT/.test(e.message)) throw e }) })
await probe('lua', 'writes keys not declared in KEYS', async () => { await r.eval("redis.call('SET', ARGV[1], '1') return 1", 0, k('undeclared')) })
await probe('lua', 'keyspace commands inside a script (EXISTS, TYPE, RENAME)', async () => { await r.eval("redis.call('SET',KEYS[1],1) redis.call('RENAME',KEYS[1],KEYS[2]) return {redis.call('EXISTS',KEYS[2]), redis.call('TYPE',KEYS[2])}", 2, k('t1'), k('t2')) })
await probe('pubsub', 'publish and subscribe', async () => { const s = r.duplicate(); await s.subscribe(k('ch')); const got = new Promise((res) => s.on('message', (_c, m) => res(m))); await r.publish(k('ch'), 'hi'); eq(await got, 'hi'); s.disconnect() })
await probe('pubsub', 'keyspace notifications', async () => { await r.config('SET', 'notify-keyspace-events', 'Ex'); eq((await r.config('GET', 'notify-keyspace-events'))[1].includes('x'), true) })

for (const area of new Set(out.map((o) => o[0]))) { const rows = out.filter((o) => o[0] === area); console.log(`${area}: ${rows.filter((o) => o[2] === 'yes').length}/${rows.length}`); rows.filter((o) => o[2] === 'NO').forEach((o) => console.log(`   NO  ${o[1]}  -> ${o[3]}`)) }
let cursor = '0', removed = 0
do { const [c, keys] = await r.scan(cursor, 'MATCH', `${prefix}*`, 'COUNT', 500); cursor = c; if (keys.length) removed += await r.del(...keys) } while (cursor !== '0')
console.log(`cleaned ${removed} probe keys`)
process.exit(process.argv.includes('--strict') && out.some((o) => o[2] === 'NO') ? 1 : 0)
