import { Controller, Get, Header, HttpCode, Post, Query, Req, StreamableFile } from '@nestjs/common'
import { ApiBody, ApiConsumes, ApiCookieAuth, ApiDefaultResponse, ApiOkResponse, ApiProduces, ApiTags } from '@nestjs/swagger'
import type { Request } from 'express'
import { Info, MeStaff, type RequestInfo, Staff, type StaffActor } from '../access/access.js'
import { ProblemDto } from '../common/problem.dto.js'
import { readBody } from '../common/read-body.js'
import { RateLimit } from '../rate-limit/rate-limit.guard.js'
import { ExcelApplyDto, ExcelQueryDto, ExcelReportDto } from './excel.dto.js'
import { ExcelService } from './excel.service.js'
import { MAX_FILE, XLSX } from './workbook.js'

const fileOf = (req: Request) => readBody(req, { types: [XLSX], expected: 'Send the Excel file itself (.xlsx)', max: MAX_FILE })

/** Rules, faults and rights of each column: docs/modules/excel-and-count.md. */
@ApiTags('excel')
@ApiCookieAuth()
@ApiDefaultResponse({ type: ProblemDto })
@Controller({ path: 'admin/excel/products', version: '1' })
export class ExcelController {
  constructor(private readonly excel: ExcelService) {}

  @Get() @Staff('catalog.import') @RateLimit({ name: 'excel', limit: 20, windowMs: 60_000 }) @Header('Content-Disposition', 'attachment; filename="products.xlsx"') @ApiProduces(XLSX) @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  async export(@MeStaff() me: StaffActor, @Query() q: ExcelQueryDto): Promise<StreamableFile> { return new StreamableFile(await this.excel.export(me, q.categoryId), { type: XLSX }) }
  /** Writes nothing. */
  @Post('check') @HttpCode(200) @Staff('catalog.import') @RateLimit({ name: 'excel', limit: 20, windowMs: 60_000 }) @ApiConsumes(XLSX) @ApiBody({ schema: { type: 'string', format: 'binary' } }) @ApiOkResponse({ type: ExcelReportDto })
  async check(@MeStaff() me: StaffActor, @Req() req: Request): Promise<ExcelReportDto> { return this.excel.check(me, await fileOf(req)) }
  /** All changes of the check, or none and the new report. One file can change the whole shop, so it needs a recent second factor. */
  @Post('apply') @HttpCode(200) @Staff('catalog.import', { recentProof: true }) @RateLimit({ name: 'excel', limit: 20, windowMs: 60_000 }) @ApiConsumes(XLSX) @ApiBody({ schema: { type: 'string', format: 'binary' } }) @ApiOkResponse({ type: ExcelReportDto })
  async apply(@MeStaff() me: StaffActor, @Query() q: ExcelApplyDto, @Req() req: Request, @Info() info: RequestInfo): Promise<ExcelReportDto> { return this.excel.apply(me, await fileOf(req), q.mark, info, () => req.res?.writableEnded ?? false) }
}
