import { randomUUID } from 'node:crypto'
import { Inject, Injectable } from '@nestjs/common'
import type { Request } from 'express'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import { AppError } from '../common/problem.js'
import { ENV, type Env } from '../config/env.js'
import { PrismaService } from '../infra/prisma.service.js'
import { JobQueue } from '../jobs/job-queue.js'
import { mediaProcess } from './media-jobs.js'
import type { MediaDto } from './media.dto.js'
import { inspect, MAX_BYTES, PictureError } from './picture.js'
import { incomingKey, MASTER, MEDIA_STORAGE, type MediaStorage, pictureKey } from './storage.js'

export const mediaSelect = { id: true, status: true, failure: true, width: true, height: true, widths: true } as const
export interface MediaRow { id: string; status: string; failure: string | null; width: number | null; height: number | null; widths: number[] }
const none = () => new AppError(404, 'NOT_FOUND', 'Not found')

@Injectable()
export class MediaService {
  constructor(private readonly db: PrismaService, private readonly audit: AuditService, private readonly jobs: JobQueue, @Inject(MEDIA_STORAGE) private readonly storage: MediaStorage | null, @Inject(ENV) private readonly env: Env) {}

  view(m: MediaRow): MediaDto {
    const url = (name: number | string) => this.env.MEDIA_BASE_URL + pictureKey(m.id, name)
    return { id: m.id, status: m.status, failure: m.failure, width: m.width, height: m.height, sources: m.status === 'READY' ? [...[...m.widths].sort((a, b) => a - b).map((w) => ({ width: w, url: url(w) })), { width: m.width!, url: url(MASTER) }] : [] }
  }

  async get(id: string): Promise<MediaDto> {
    const m = await this.db.mediaAsset.findUnique({ where: { id }, select: mediaSelect })
    if (!m) throw none()
    return this.view(m)
  }

  /** The file first, the row and its job second: what is stored without a row is deleted a day later. */
  async upload(me: StaffActor, req: Request, info: RequestInfo): Promise<MediaDto> {
    const storage = this.place(), file = await readBody(req), id = randomUUID()
    const { mime } = await inspect(file).catch((e: unknown) => { throw e instanceof PictureError ? new AppError(422, 'VALIDATION_FAILED', 'Some fields are not valid', [{ field: 'file', code: e.fault }]) : e })
    await storage.put(incomingKey(id), file)
    return this.db.$transaction(async (tx) => {
      const row = await tx.mediaAsset.create({ data: { id, mime, bytes: file.length, uploadedBy: me.id }, select: mediaSelect })
      await this.jobs.enqueue(tx, mediaProcess, { mediaId: id }, { requestId: info.requestId, dedupeKey: id })
      await this.audit.staff(tx, me, info, { action: 'media.upload', entityType: 'media', entityId: id, after: { mime, bytes: file.length } })
      return this.view(row)
    })
  }

  async file(id: string, name: string): Promise<Buffer> {
    const f = await this.place().get(pictureKey(id, name))
    if (!f) throw none()
    return f
  }

  private place(): MediaStorage {
    if (!this.storage) throw new AppError(503, 'MEDIA_UNAVAILABLE', 'No place for pictures is set')
    return this.storage
  }
}

/** A file somewhat too large is received to its end and thrown away: a browser that is still sending would show a broken connection, not the answer. */
const IGNORED_BYTES = 5 * MAX_BYTES

/** Read only here, after the guard: a stranger cannot make the server hold ten megabytes. */
function readBody(req: Request): Promise<Buffer> {
  const large = () => new AppError(413, 'BODY_TOO_LARGE', 'The request body is too large')
  if (!req.is(['image/jpeg', 'image/png', 'image/webp'])) throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Send the picture itself: JPEG, PNG or WebP')
  if (Number(req.headers['content-length'] ?? 0) > IGNORED_BYTES) throw large()
  return new Promise((done, fail) => {
    const parts: Buffer[] = []
    let size = 0
    const take = (b: Buffer) => { size += b.length; if (size <= MAX_BYTES) parts.push(b); else parts.length = 0; if (size > IGNORED_BYTES) { req.off('data', take); req.resume(); fail(large()) } }
    req.on('data', take).once('end', () => (size > MAX_BYTES ? fail(large()) : done(Buffer.concat(parts)))).once('error', fail).once('close', () => fail(new AppError(400, 'BAD_REQUEST', 'The upload was interrupted')))
  })
}
