import { Logger } from '@nestjs/common'
import { z } from 'zod'
import type { PrismaService } from '../infra/prisma.service.js'
import { defineJob } from '../jobs/job.js'
import type { JobContext } from '../jobs/job-worker.js'
import { PictureError, remake } from './picture.js'
import { incomingKey, type MediaStorage, pictureKey, pictureOf } from './storage.js'

const DAY = 86_400_000
export const mediaProcess = defineJob({ name: 'media.process', payload: z.strictObject({ mediaId: z.uuid() }), afterFailure: 'again', decidedBy: 'catalog.write', retryLimit: 4, retryDelaySeconds: 10, timeoutSeconds: 180 })
export const mediaCleanup = defineJob({ name: 'media.cleanup', payload: z.strictObject({}), afterFailure: 'again', decidedBy: 'settings.write', retryLimit: 3, retryDelaySeconds: 60, timeoutSeconds: 1_800, schedule: { cron: '0 4 * * *', timeZone: 'Asia/Tehran', payload: {} } })

/**
 * Twice gives the same files under the same names. The upload stays until the daily cleaning: a backup that saw the row as pending while the
 * work was going on needs it.
 */
export async function processMedia(db: PrismaService, storage: MediaStorage, id: string): Promise<void> {
  const row = await db.mediaAsset.findUnique({ where: { id }, select: { status: true } })
  if (row?.status !== 'PENDING') return
  const upload = await storage.get(incomingKey(id))
  if (!upload) throw new Error('the uploaded file is not there')
  let done
  try {
    const made = await remake(upload)
    for (const f of made.files) await storage.put(pictureKey(id, f.name), f.data)
    done = { status: 'READY', width: made.width, height: made.height, widths: made.widths }
  } catch (e) {
    if (!(e instanceof PictureError)) throw e
    done = { status: 'FAILED', failure: e.fault }
  }
  await db.mediaAsset.updateMany({ where: { id, status: 'PENDING' }, data: done })
}

/** Files without a row first, rows that nothing uses second: the files of those go tomorrow, so every row in a backup of today has its files. */
export async function cleanMedia(db: PrismaService, storage: MediaStorage, ctx: Pick<JobContext, 'signal'>, now = Date.now()): Promise<{ files: number; rows: number }> {
  const before = new Date(now - DAY), log = new Logger('Media')
  let files = 0, unknown = 0, batch: { key: string; id: string }[] = []
  const flush = async () => {
    const rows = new Map((await db.mediaAsset.findMany({ where: { id: { in: [...new Set(batch.map((f) => f.id))] } }, select: { id: true, status: true } })).map((r) => [r.id, r.status]))
    for (const f of batch) {
      const status = rows.get(f.id)
      if (status && (f.key !== incomingKey(f.id) || status === 'PENDING')) continue
      await storage.delete(f.key); files++
    }
    batch = []
  }
  for await (const f of storage.list()) {
    if (ctx.signal.aborted) return { files, rows: 0 }
    if (f.modifiedAt >= before) continue
    const id = pictureOf(f.key)
    if (!id) { unknown++; continue } // not made by this program, or left by a stopped write: a person decides
    if (batch.push({ key: f.key, id }) === 500) await flush()
  }
  await flush()
  if (unknown) log.warn({ files: unknown }, 'the media folder holds files with unknown names')
  await db.mediaAsset.updateMany({ where: { status: 'PENDING', createdAt: { lt: before } }, data: { status: 'FAILED', failure: 'NOT_PROCESSED' } })
  // The very last step: if anything after it failed, the repetition would delete the files of these rows today instead of tomorrow.
  const rows = await db.$executeRaw`DELETE FROM media_assets m WHERE m.unused_since < ${before} AND NOT EXISTS (SELECT 1 FROM product_media p WHERE p.media_id = m.id)`
  return { files, rows }
}
