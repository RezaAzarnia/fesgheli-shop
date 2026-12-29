import 'reflect-metadata'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { AuditService } from '../audit/audit.service.js'
import { redactText } from '../common/redact.js'
import { parseEnv } from '../config/env.js'
import { PrismaService } from '../infra/prisma.service.js'
import { JobQueue } from '../jobs/job-queue.js'
import { MediaService } from '../media/media.service.js'
import { FolderStorage } from '../media/storage.js'
import { importFile, importProducts } from './import.js'

// node dist/products/import-cli.js --file products.json --pictures <folder>
// Drafts only; products that exist are not touched. The worker makes the sizes of the pictures. Needs the starter data.
try {
  const { values } = parseArgs({ options: { file: { type: 'string' }, pictures: { type: 'string' } } })
  if (!values.file || !values.pictures) throw new Error('--file and --pictures are needed')
  const env = parseEnv({ ...process.env, LOG_LEVEL: 'silent' }), folder = values.pictures
  if (!env.MEDIA_ROOT) throw new Error('MEDIA_ROOT is not set: there is no place for the pictures')
  const list = importFile.safeParse(JSON.parse(await readFile(values.file, 'utf8')))
  if (!list.success) throw new Error(`the file is not valid: ${list.error.issues.slice(0, 5).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`)
  const db = new PrismaService(env), audit = new AuditService(), jobs = new JobQueue(env)
  try {
    await db.check()
    const r = await importProducts({ db, audit, media: new MediaService(db, audit, jobs, new FolderStorage(env.MEDIA_ROOT), env) }, list.data, (name) => readFile(join(folder, name)))
    process.stdout.write(`${[`${r.created} products, ${r.variants} variants and ${r.pictures} pictures written as drafts; ${r.existed.length} products were there before and stay as they are`, ...r.notes].join('\n')}\n`)
  } finally { await jobs.onApplicationShutdown(); await db.$disconnect() }
} catch (err) {
  process.stderr.write(`${redactText(err instanceof Error ? err.message : String(err))}\n`)
  process.exitCode = 1
}
