import { Controller, Get, Param, ParseUUIDPipe, Post, Req, Res, StreamableFile } from '@nestjs/common'
import { ApiBody, ApiConsumes, ApiCookieAuth, ApiCreatedResponse, ApiDefaultResponse, ApiOkResponse, ApiProduces, ApiTags } from '@nestjs/swagger'
import type { Request, Response } from 'express'
import { Info, MeStaff, Public, type RequestInfo, Staff, type StaffActor } from '../access/access.js'
import { SMALL } from '../catalog/catalog.controller.js'
import { AppError } from '../common/problem.js'
import { ProblemDto } from '../common/problem.dto.js'
import { RateLimit } from '../rate-limit/rate-limit.guard.js'
import { MediaDto } from './media.dto.js'
import { MediaService } from './media.service.js'
import { MASTER, WIDTHS } from './storage.js'

/** Rules, states and errors: docs/modules/media.md. */
@ApiTags('media')
@ApiCookieAuth()
@ApiDefaultResponse({ type: ProblemDto })
@Controller({ path: 'admin/media', version: '1' })
export class MediaController {
  constructor(private readonly media: MediaService) {}

  /** The body is the file itself. The answer comes before the picture is ready: ask for it again until it is. */
  @Post() @Staff('catalog.write') @RateLimit({ name: 'media-upload', limit: 60, windowMs: 60_000 }) @ApiConsumes('image/jpeg', 'image/png', 'image/webp') @ApiBody({ schema: { type: 'string', format: 'binary' } }) @ApiCreatedResponse({ type: MediaDto })
  upload(@MeStaff() me: StaffActor, @Req() req: Request, @Info() info: RequestInfo): Promise<MediaDto> { return this.media.upload(me, req, info) }
  @Get(':id') @Staff('catalog.read') @ApiOkResponse({ type: MediaDto })
  get(@Param('id', ParseUUIDPipe, SMALL) id: string): Promise<MediaDto> { return this.media.get(id) }
}

const NAMES: ReadonlySet<string> = new Set([...WIDTHS, MASTER].map((n) => `${n}.webp`))

/** The files themselves, for development. On a server a web server or an object store answers under MEDIA_BASE_URL. */
@ApiTags('media')
@ApiDefaultResponse({ type: ProblemDto })
@Controller({ path: 'media/products', version: '1' })
export class MediaFilesController {
  constructor(private readonly media: MediaService) {}

  @Get(':id/:file') @Public() @ApiProduces('image/webp') @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  async file(@Param('id', ParseUUIDPipe, SMALL) id: string, @Param('file') file: string, @Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
    if (!NAMES.has(file)) throw new AppError(404, 'NOT_FOUND', 'Not found')
    const data = await this.media.file(id, file.slice(0, -5))
    res.set({ 'Cache-Control': 'public, max-age=31536000, immutable', 'Cross-Origin-Resource-Policy': 'cross-origin' }) // the shop has another address than the API
    return new StreamableFile(data, { type: 'image/webp', length: data.length })
  }
}
