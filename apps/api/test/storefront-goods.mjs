// Puts the 35 goods of the storefront's sample into the TEST database and publishes them, for the browser tests:
//   node test/storefront-goods.mjs            (after `npm run build`; variables as for the other tests, and MEDIA_ROOT)
// Real goods never come this way: there every product is a draft until a person has looked at it.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { processMedia } from '../dist/media/media-jobs.js'
import { FolderStorage } from '../dist/media/storage.js'
import { parseEnv } from '../dist/config/env.js'
import { PrismaService } from '../dist/infra/prisma.service.js'

const api = fileURLToPath(new URL('..', import.meta.url)), repo = join(api, '..', '..'), root = process.env.MEDIA_ROOT
if (process.env.NODE_ENV !== 'test' || !new URL(process.env.DATABASE_URL ?? 'x:').pathname.endsWith('_test')) throw new Error('only for the test database')
if (!root) throw new Error('MEDIA_ROOT is not set')
const run = (...args) => { const r = spawnSync(process.execPath, args, { cwd: api, encoding: 'utf8', maxBuffer: 1e8 }); if (r.status) throw new Error(`${args[0]}: ${r.stderr}`); return r.stdout }

const list = run(join(repo, 'scripts', 'storefront-products.mjs')), slugs = JSON.parse(list).map((p) => p.slug)
const db = new pg.Client({ connectionString: process.env.DATABASE_URL }); await db.connect()
try {
  if ((await db.query('SELECT 1 FROM products LIMIT 1')).rowCount) throw new Error('there are goods in this test database. Empty it first: fesgheli.ps1 reset-test-db')
  process.stdout.write(run('dist/catalog/starter-cli.js'))
  const dir = mkdtempSync(join(root, 'import-')), file = join(dir, 'products.json')
  try { writeFileSync(file, list); process.stdout.write(run('dist/products/import-cli.js', '--file', file, '--pictures', join(repo, 'front/public/assets/images/products'))) } finally { rmSync(dir, { recursive: true }) }

  const prisma = new PrismaService(parseEnv({ ...process.env, LOG_LEVEL: 'silent' })), storage = new FolderStorage(root)
  try { for (const { id } of (await db.query(`SELECT id FROM media_assets WHERE status = 'PENDING'`)).rows) await processMedia(prisma, storage, id) } finally { await prisma.$disconnect() }
  // One pair is sold out, one costs more and one product had another address, so that the browser tests can look at all three. One has a size guide.
  await db.query('BEGIN')
  await db.query(`INSERT INTO inventory_movements (variant_id, delta, reason, operation_id) SELECT v.id, 20, 'INITIAL', gen_random_uuid() FROM product_variants v JOIN products p ON p.id = v.product_id
    JOIN sizes z ON z.id = v.size_id JOIN colors c ON c.id = v.color_id WHERE p.status = 'DRAFT' AND NOT (p.slug = 'wooden-button-waffle-romper' AND c.code = 'SND' AND z.code = '0912')`)
  await db.query(`UPDATE product_variants v SET price_irr = price_irr + 100000 FROM products p, sizes z WHERE p.id = v.product_id AND z.id = v.size_id AND p.status = 'DRAFT' AND p.slug = 'hazelnut-bear-romper' AND z.code = '0612'`)
  await db.query(`UPDATE products p SET size_checked = true, status = 'PUBLISHED', published_at = now() - x.place * interval '1 hour' FROM unnest($1::text[]) WITH ORDINALITY x(slug, place) WHERE p.slug = x.slug AND p.status = 'DRAFT'`, [slugs])
  await db.query(`INSERT INTO url_redirects (from_path, to_path) VALUES ('/product/old-mellow-romper', '/product/mellow-bear-romper')`)
  const guide = (await db.query(`INSERT INTO size_guides (name, columns, rows, note) VALUES ('راهنمای سایز آزمایشی', $1, $2, 'فقط برای آزمون') RETURNING id`, [JSON.stringify(['سایز', 'قد']), JSON.stringify([['۰ تا ۳ ماه', '۵۶ آزمایشی'], ['۳ تا ۶ ماه', '۶۱ آزمایشی']])])).rows[0].id
  await db.query(`UPDATE products SET size_guide_id = $1 WHERE slug = 'mellow-bear-romper'`, [guide])
  await db.query(`INSERT INTO shipping_methods (name, note, price_irr, free_over_irr, sort_order) VALUES ('پست آزمایشی', 'فقط برای آزمون', 450000, NULL, 1), ('ارسال رایگان آزمایشی', NULL, 900000, 10, 2)`)
  await db.query('COMMIT')
  process.stdout.write(`${(await db.query(`SELECT count(*)::int AS n FROM products WHERE status = 'PUBLISHED'`)).rows[0].n} goods are published in the test database\n`)
} finally { await db.end() }
