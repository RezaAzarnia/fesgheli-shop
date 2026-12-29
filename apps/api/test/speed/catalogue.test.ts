import { randomBytes } from 'node:crypto'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { parseEnv } from '../../src/config/env.js'
import { renewAll } from '../../src/search/search-text.js'
import { withDb } from '../helpers/app.js'
import { type Client, World } from '../helpers/auth.js'

// A-07: 5,000 published products with 25,000 variants; 95 % of the answers in less than 200 ms, through HTTP, for 8 customers at once who
// never pause and mix lists, filters, search and products. No single kind of question may be slow behind the others: twice that is its end.
const PRODUCTS = 5_000, CUSTOMERS = 8, ROUNDS = 40, LIMIT_MS = 200
const u = randomBytes(2).toString('hex'), t = (s: string) => encodeURIComponent(s)
let w: World, renewMs: number

beforeAll(async () => {
  w = await World.start()
  await withDb(process.env.DATABASE_URL!, async (c) => {
    if ((await c.query('SELECT count(*)::int AS n FROM products')).rows[0].n > 1_000) throw new Error('the goods of an earlier run are still here and would be measured too: empty the test database first (fesgheli.ps1 reset-test-db)')
    await c.query('BEGIN')
    const q = (sql: string, values: unknown[] = [u]) => c.query(sql, values)
    await q(`INSERT INTO categories (slug, name, sort_order) SELECT 'sp-'||$1||'-'||n, 'دسته '||$1||' '||n, n FROM generate_series(1, 12) n`)
    await q(`INSERT INTO brands (slug, name) SELECT 'sp-'||$1||'-'||n, 'برند '||$1||' '||n FROM generate_series(1, 20) n`)
    await q(`INSERT INTO colors (code, name, hex, family, sort_order) SELECT upper($1)||n, 'رنگ '||$1||' '||n, '#AABBCC', 'گروه '||(n % 8), n FROM generate_series(1, 24) n`)
    await q(`INSERT INTO filter_values (group_code, code, label, sort_order) SELECT (ARRAY['FABRIC','SEASON','OCCASION'])[1 + n % 3], 'sp-'||$1||'-'||n, 'ویژگی '||$1||' '||n, n FROM generate_series(1, 24) n`)
    const system = (await q(`INSERT INTO size_systems (name, kind, sort_order) VALUES ('سرعت '||$1, 'AGE', 0) RETURNING id`)).rows[0].id as string
    await q(`INSERT INTO sizes (system_id, code, label, min_age_months, max_age_months, sort_order) SELECT $1::uuid, 'S'||n, 'سایز '||n, n * 3, n * 3 + 3, n FROM generate_series(0, 9) n`, [system])
    await q(`INSERT INTO products (slug, name, subtitle, gender, size_system_id, brand_id) SELECT 'sp-'||$1||'-'||n, (ARRAY['رامپر','نیم‌تنه','پیراهن','شلوار','کاپشن'])[1 + n % 5]||' '||(ARRAY['نوزادی','بهاره','گرم','ساده'])[1 + n % 4]||' '||n, 'زیرنویس کالا', (ARRAY['GIRLS','BOYS','UNISEX'])[1 + n % 3], $2::uuid,
      (SELECT id FROM brands WHERE slug = 'sp-'||$1||'-'||(1 + n % 20)) FROM generate_series(1, ${PRODUCTS}) n`, [u, system])
    const mine = `(SELECT id, split_part(slug, '-', 3)::int AS n FROM products WHERE slug LIKE 'sp-'||$1||'-%') p`
    await q(`INSERT INTO product_categories SELECT p.id, c.id FROM ${mine} JOIN categories c ON c.slug IN ('sp-'||$1||'-'||(1 + p.n % 12), 'sp-'||$1||'-'||(1 + p.n % 7))`)
    await q(`INSERT INTO product_filter_values SELECT p.id, f.id FROM ${mine} JOIN filter_values f ON f.code IN ('sp-'||$1||'-'||(1 + p.n % 24), 'sp-'||$1||'-'||(1 + p.n % 11), 'sp-'||$1||'-'||(1 + p.n % 5))`)
    await q(`INSERT INTO product_variants (product_id, color_id, size_id, size_system_id, sku, price_irr, compare_at_irr) SELECT p.id, c.id, s.id, s.system_id, upper('SP-'||$1||'-'||p.n||'-'||k), 1000 * (1 + (p.n * 7 + k) % 90), CASE WHEN p.n % 4 = 0 THEN 100000 END
      FROM ${mine} CROSS JOIN generate_series(0, 4) k JOIN colors c ON c.code = upper($1)||(1 + (p.n + k / 3) % 24) JOIN sizes s ON s.system_id = $2::uuid AND s.sort_order = (p.n + k) % 10`, [u, system])
    await q(`INSERT INTO inventory_movements (variant_id, delta, reason, operation_id) SELECT id, 1 + length(sku) % 9, 'INITIAL', gen_random_uuid() FROM product_variants WHERE sku LIKE upper('SP-'||$1||'-%') AND right(sku, 1) <> '0'`)
    await q(`WITH m AS (INSERT INTO media_assets (status, mime, bytes, width, height, widths) SELECT 'READY', 'image/webp', 1, 800, 1000, '{320,640}' FROM generate_series(1, ${PRODUCTS}) RETURNING id), n AS (SELECT id, row_number() OVER () AS n FROM m)
      INSERT INTO product_media (product_id, media_id, sort_order) SELECT p.id, n.id, 0 FROM ${mine} JOIN n ON n.n = p.n`)
    await q(`UPDATE products p SET primary_category_id = (SELECT category_id FROM product_categories WHERE product_id = p.id LIMIT 1), status = 'PUBLISHED', published_at = now() - split_part(slug, '-', 3)::int * interval '1 minute' WHERE slug LIKE 'sp-'||$1||'-%'`)
    await c.query('COMMIT')
  })
  const start = performance.now(); expect(await renewAll(w.db)).toBeGreaterThanOrEqual(PRODUCTS); renewMs = performance.now() - start
  // Outside the test the database does this by itself, some time after so many new rows.
  await withDb(process.env.MIGRATE_DATABASE_URL!, (c) => c.query('ANALYZE'))
})
afterAll(() => w.app.close())

it('writes the search text of 5,000 products in a few seconds', () => { process.stdout.write(`all search texts: ${Math.round(renewMs)} ms\n`); expect(renewMs).toBeLessThan(4_000) }) // it ends after 5 s

/** "#": another number each time, so that no question is asked twice. */
const KINDS: [string, string][] = [
  ['first page', ''], ['next page', 'page=40'], ['first page with all counts', 'facets=true'],
  ['every customer another wide question, with all counts', 'gender=GIRLS&facets=true&minPriceIrr=#'], ['search', `q=${t('نيم تنه گرم')}`], ['search that finds nothing', `q=${t('کالای ناموجود')}`], ['search with all counts', `q=${t('رامپر نوزادی')}&facets=true&minPriceIrr=#`],
  ['colour, size, price, stock', `color=${t('گروه 3')}&size=${t('سایز 4')}&minPriceIrr=20000&inStock=true&sort=cheap`],
  ['many filters with all counts', `category=sp-${u}-3&category=sp-${u}-4&gender=GIRLS&color=${t('گروه 3')}&color=${t('گروه 4')}&age=3-6&age=6-12&attribute=FABRIC:sp-${u}-3&inStock=true&sort=discount&facets=true&minPriceIrr=#`],
  ['one product', `/sp-${u}-77`], ['related goods', `/sp-${u}-77/related`], ['categories', '//categories'],
]
it('answers 95 % of all questions in less than 200 ms', async () => {
  const times = KINDS.map((): number[] => []), shops = Array.from({ length: CUSTOMERS }, () => w.shop()); let asked = 0
  const ask = async (k: number, shop = shops[0]!) => { const query = KINDS[k]![1].replace('#', String(++asked)), start = performance.now(), r = await shop.get(query.startsWith('//') ? query.slice(1) : query.startsWith('/') ? `/products${query}` : `/products?${query}`); if (r.status !== 200) throw new Error(`${KINDS[k]![0]}: ${r.status} ${r.text}`); return performance.now() - start }
  for (const [k] of KINDS.entries()) await ask(k)
  // Beside the times: how many questions the database gets, the busiest moment of each pool, and the memory of this process, which is API and customers in one.
  const work = async () => (await w.db.$queryRaw<{ n: number }[]>`SELECT (xact_commit + xact_rollback)::int AS n FROM pg_stat_database WHERE datname = current_database()`)[0]!.n, mb = () => Math.round(process.memoryUsage().rss / 1e6)
  const busiest = { api: 0, shop: 0 }, before = { work: await work(), mb: mb(), cpu: process.cpuUsage(), at: performance.now() }; let most = before.mb
  let ended = false; const watch = withDb(process.env.DATABASE_URL!, async (c) => { while (!ended) { for (const { pool, n } of (await c.query(`SELECT split_part(application_name, '-', 2) AS pool, count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND state = 'active' AND application_name IN ('fesgheli-api-test', 'fesgheli-shop-test') GROUP BY 1`)).rows as { pool: 'api' | 'shop'; n: number }[]) busiest[pool] = Math.max(busiest[pool], n); most = Math.max(most, mb()); await new Promise((r) => setTimeout(r, 50)) } })
  // Each customer begins with another kind (5 has no factor in common with their number), so all kinds are always asked at the same time.
  await Promise.all(Array.from({ length: CUSTOMERS }, async (_, c) => { for (let i = 0; i < ROUNDS * KINDS.length; i++) { const k = (i + c * 5) % KINDS.length; times[k]!.push(await ask(k, shops[c])) } }))
  ended = true; await watch; const cpu = process.cpuUsage(before.cpu), seconds = (performance.now() - before.at) / 1000; await new Promise((r) => setTimeout(r, 1_500)) // PostgreSQL reports its numbers about once a second
  process.stdout.write(`questions to the database: ${((await work() - before.work) / times.flat().length).toFixed(1)} for each answer; busiest moment: ${busiest.shop} of 6 connections of the shop, ${busiest.api} of the others; memory: ${before.mb} MB before, at most ${most} MB; processor of this process: ${((cpu.user + cpu.system) / 1e6 / seconds).toFixed(1)} cores\n`)
  const at = (list: number[], p: number) => Math.round([...list].sort((a, b) => a - b)[Math.floor(list.length * p)]!), show = (name: string, l: number[]) => process.stdout.write(`${name}: half ${at(l, 0.5)} ms, 95 % ${at(l, 0.95)} ms, 99 % ${at(l, 0.99)} ms, slowest ${at(l, 0.9999)} ms\n`)
  KINDS.forEach(([name], k) => show(name, times[k]!)); show(`all ${times.flat().length} answers`, times.flat()); show('without the categories, as before they were added', times.slice(0, -1).flat())
  expect(at(times.flat(), 0.95)).toBeLessThan(LIMIT_MS); for (const [k, [name]] of KINDS.entries()) expect(at(times[k]!, 0.95), name).toBeLessThan(2 * LIMIT_MS)
})

// One address that uses its whole budget of reading (SHOP_READS_PER_10_SECONDS), all at once and with the heaviest questions, while others shop:
// a new visitor every 60 ms, about 16 questions a second. The number of the setting comes from here (docs/SECURITY_ARCHITECTURE.md, section 8).
// A-07 is about ordinary days; during such an attack no more is promised than the end of a slow kind of question above.
const BUDGETS = (process.env.BUDGETS ?? String(parseEnv({ ...process.env, MIGRATE_DATABASE_URL: undefined, SHOP_READS_PER_10_SECONDS: undefined }).SHOP_READS_PER_10_SECONDS)).split(',').map(Number), ATTACKERS = Number(process.env.ATTACKERS ?? 1)
it.each(BUDGETS.flatMap((n) => [[n, 'waits for the answers'], [n, 'hangs up at once']] as const))('customers hardly notice one address that spends its %i questions at once and %s', async (budget, how) => {
  // The attacker has an address of its own, or it would wait in the same line as the others.
  const bad = Array.from({ length: ATTACKERS }, () => w.shop()), heavy = KINDS.map(([, q]) => q).filter((q) => q.includes('#')); let asked = 1_000_000
  const get = async (q: string, shop = w.shop()) => { const start = performance.now(), r = await shop.get(`/products?${q.replace('#', String(++asked))}`); if (r.status !== 200) throw new Error(`${r.status} ${r.text}`); return performance.now() - start }
  // Whoever hangs up leaves the work to the server all the same.
  const drop = async (q: string, from: Client) => { await fetch(`${w.url}/api/v1/products?${q.replace('#', String(++asked))}`, { headers: { 'X-Forwarded-For': from.ip }, signal: AbortSignal.timeout(15) }).then((r) => r.text(), () => '') }
  const all: Promise<number>[] = []; let spent = 0
  for (let round = 0; round < 2; round++) { // two windows one after the other: the end of one and the beginning of the next are the worst moment
    const start = performance.now(); const left = bad.map(() => budget)
    const flood = Promise.all(bad.flatMap((from, n) => Array.from({ length: Math.min(50, Math.ceil(100 / ATTACKERS)) }, async () => { while (left[n]!-- > 0) await (how === 'hangs up at once' ? drop : get)(heavy[left[n]! % heavy.length]!, from) }))).then(() => { spent = Math.max(spent, performance.now() - start) })
    while (performance.now() - start < 10_000) { const [, q] = KINDS[all.length % 4]!; all.push(get(q)); await new Promise((r) => setTimeout(r, 60)) }
    await flood
  }
  const times = (await Promise.all(all)).sort((a, b) => a - b), at = (p: number) => Math.round(times[Math.floor(times.length * p)]!)
  process.stdout.write(`${ATTACKERS} address(es) with ${budget} at once, ${how}: done after ${Math.round(spent)} ms; the other ${times.length} answers: half ${at(0.5)} ms, 95 % ${at(0.95)} ms, slowest ${at(0.9999)} ms\n`)
  expect(at(0.95)).toBeLessThan(2 * LIMIT_MS)
})
