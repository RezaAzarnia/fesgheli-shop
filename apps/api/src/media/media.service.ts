import { randomUUID } from 'node:crypto'
import { Inject, Injectable } from '@nestjs/common'
import type { Request } from 'express'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import { AppError } from '../common/problem.js'
import { ENV, type Env } from '../config/env.js'
import type { Prisma } from '../generated/prisma/client.js'
import { PrismaService } from '../infra/prisma.service.js'
import { JobQueue } from '../jobs/job-queue.js'
import { mediaProcess } from './media-jobs.js'
import type { MediaDto } from './media.dto.js'
import { inspect, MAX_BYTES, PictureError } from './picture.js'
import { incomingKey, MASTER, MEDIA_STORAGE, type MediaStorage, pictureKey } from './storage.js'

export const mediaSelect = { id: true, status: true, failure: true, width: true, height: true, widths: true } as const
export interface MediaRow { id: string; status: string; failure: string | null; width: number | null; height: number | null; widths: number[] }
export interface KeptFile { id: string; mime: string; bytes: number }
/** Each one is held in memory whole. */
export const MAX_AT_ONCE = 6
const none = () => new AppError(404, 'NOT_FOUND', 'Not found')

@Injectable()
export class MediaService {
  private uploading = 0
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
    this.place()
    if (this.uploading >= MAX_AT_ONCE) throw new AppError(503, 'BUSY', 'Too many pictures at once', undefined, 2)
    this.uploading++
    try { return await this.receive(me, req, info) } finally { this.uploading-- }
  }
  private async receive(me: StaffActor, req: Request, info: RequestInfo): Promise<MediaDto> {
    const file = await this.keep(await readBody(req)).catch((e: unknown) => { throw e instanceof PictureError ? new AppError(422, 'VALIDATION_FAILED', 'Some fields are not valid', [{ field: 'file', code: e.fault }]) : e })
    if (req.res?.writableEnded) throw new AppError(503, 'REQUEST_TIMEOUT', 'The request took too long') // the person was told that it failed, so it must not appear later
    return this.db.$transaction(async (tx) => this.view(await this.record(tx, me, file, info)))
  }

  /** Looks at the picture and stores its file; the row follows with record(). */
  async keep(data: Buffer): Promise<KeptFile> {
    const { mime } = await inspect(data), id = randomUUID()
    await this.place().put(incomingKey(id), data)
    return { id, mime, bytes: data.length }
  }

  /** me: null for a command on the server. */
  async record(tx: Prisma.TransactionClient, me: StaffActor | null, f: KeptFile, info: RequestInfo): Promise<MediaRow> {
    const row = await tx.mediaAsset.create({ data: { ...f, uploadedBy: me?.id ?? null }, select: mediaSelect })
    await this.jobs.enqueue(tx, mediaProcess, { mediaId: f.id }, { requestId: info.requestId, dedupeKey: f.id })
    await this.audit.staff(tx, me, info, { action: 'media.upload', entityType: 'media', entityId: f.id, after: { mime: f.mime, bytes: f.bytes } })
    return row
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
