import { Injectable } from '@nestjs/common'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { AppError } from '../common/problem.js'
import { cleanName } from '../common/persian.js'
import type { FilterValue, Prisma } from '../generated/prisma/client.js'
import { PrismaService } from '../infra/prisma.service.js'
import { BaseLists, invalid, lastPlace } from './base-lists.js'
import type {
  AttributeCreateDto, AttributeDto, AttributeOrderDto, AttributeUpdateDto, BrandCreateDto, BrandDto, BrandUpdateDto, CategoryCreateDto, CategoryDto, CategoryOrderDto, CategoryUpdateDto,
  ColorCreateDto, ColorDto, ColorUpdateDto, SizeCreateDto, SizeDto, SizeGuideCreateDto, SizeGuideDto, SizeGuideUpdateDto, SizeSystemCreateDto, SizeSystemDto, SizeSystemUpdateDto, SizeSystemWithSizesDto, SizeUpdateDto,
} from './catalog.dto.js'

type Tx = Prisma.TransactionClient
const byPlace = { orderBy: { sortOrder: 'asc' } } as const
/** The database sorts by letter number, which puts پ چ گ ی after every other letter. */
const byName = <T extends { name: string }>(rows: T[]) => rows.sort((a, b) => a.name.localeCompare(b.name, 'fa'))
const toAttribute = ({ groupCode, ...r }: FilterValue): AttributeDto => ({ ...r, group: groupCode })
const without = <T extends object, K extends keyof T>(o: T, ...keys: K[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !(keys as string[]).includes(k)))

@Injectable()
export class CatalogService {
  constructor(private readonly db: PrismaService, private readonly lists: BaseLists) {}

  async brands(): Promise<BrandDto[]> { return byName(await this.db.brand.findMany()) }
  createBrand(me: StaffActor, b: BrandCreateDto, info: RequestInfo) { return this.lists.create<BrandDto>(me, info, 'brand', { ...b }) }
  updateBrand(me: StaffActor, id: string, b: BrandUpdateDto, info: RequestInfo) { return this.lists.update<BrandDto>(me, info, 'brand', id, b.version, without(b, 'version')) }

  colors(): Promise<ColorDto[]> { return this.db.color.findMany(byPlace) }
  createColor(me: StaffActor, b: ColorCreateDto, info: RequestInfo) { return this.lists.create<ColorDto>(me, info, 'color', { ...b }) }
  updateColor(me: StaffActor, id: string, b: ColorUpdateDto, info: RequestInfo) { return this.lists.update<ColorDto>(me, info, 'color', id, b.version, without(b, 'version')) }
  orderColors(me: StaffActor, ids: string[], info: RequestInfo) { return this.lists.order(me, info, 'color', ids) }

  async sizeGuides(): Promise<SizeGuideDto[]> { return byName(await this.db.sizeGuide.findMany()) as unknown as SizeGuideDto[] }
  createSizeGuide(me: StaffActor, b: SizeGuideCreateDto, info: RequestInfo) { return this.lists.create<SizeGuideDto>(me, info, 'sizeGuide', { ...b, ...guideCells(b) }) }
  updateSizeGuide(me: StaffActor, id: string, b: SizeGuideUpdateDto, info: RequestInfo) {
    return this.lists.update<SizeGuideDto>(me, info, 'sizeGuide', id, b.version, { ...without(b, 'version'), note: b.note ?? null, ...guideCells(b) })
  }

  async sizeSystems(): Promise<SizeSystemWithSizesDto[]> { return this.db.sizeSystem.findMany({ ...byPlace, include: { sizes: byPlace } }) }
  createSizeSystem(me: StaffActor, b: SizeSystemCreateDto, info: RequestInfo) {
    return this.lists.create<SizeSystemDto>(me, info, 'sizeSystem', { ...b }, {}, async (tx) => {
      if (b.brandId && !(await tx.brand.count({ where: { id: b.brandId } }))) throw invalid('brandId', 'UNKNOWN')
      await guideExists(tx, b.sizeGuideId)
    })
  }
  updateSizeSystem(me: StaffActor, id: string, b: SizeSystemUpdateDto, info: RequestInfo) {
    return this.lists.update<SizeSystemDto>(me, info, 'sizeSystem', id, b.version, { ...without(b, 'version'), sizeGuideId: b.sizeGuideId ?? null }, (tx) => guideExists(tx, b.sizeGuideId))
  }
  orderSizeSystems(me: StaffActor, ids: string[], info: RequestInfo) { return this.lists.order(me, info, 'sizeSystem', ids) }

  createSize(me: StaffActor, systemId: string, b: SizeCreateDto, info: RequestInfo) {
    return this.lists.create<SizeDto>(me, info, 'size', { ...b, ...ranges(b) }, { systemId }, async (tx) => {
      if (!(await tx.sizeSystem.count({ where: { id: systemId } }))) throw new AppError(404, 'NOT_FOUND', 'Not found')
    })
  }
  updateSize(me: StaffActor, id: string, b: SizeUpdateDto, info: RequestInfo) { return this.lists.update<SizeDto>(me, info, 'size', id, b.version, { ...without(b, 'version'), ...ranges(b) }) }
  orderSizes(me: StaffActor, systemId: string, ids: string[], info: RequestInfo) { return this.lists.order(me, info, 'size', ids, { systemId }, systemId) }

  async attributes(): Promise<AttributeDto[]> { return (await this.db.filterValue.findMany({ orderBy: [{ groupCode: 'asc' }, { sortOrder: 'asc' }] })).map(toAttribute) }
  async createAttribute(me: StaffActor, { group, ...b }: AttributeCreateDto, info: RequestInfo) { return toAttribute(await this.lists.create<FilterValue>(me, info, 'filterValue', b, { groupCode: group })) }
  async updateAttribute(me: StaffActor, id: string, b: AttributeUpdateDto, info: RequestInfo) { return toAttribute(await this.lists.update<FilterValue>(me, info, 'filterValue', id, b.version, without(b, 'version'))) }
  orderAttributes(me: StaffActor, b: AttributeOrderDto, info: RequestInfo) { return this.lists.order(me, info, 'filterValue', b.ids, { groupCode: b.group }, b.group) }

  categories(): Promise<CategoryDto[]> { return this.db.category.findMany(byPlace) }
  createCategory(me: StaffActor, { parentId, ...b }: CategoryCreateDto, info: RequestInfo) {
    return this.lists.create<CategoryDto>(me, info, 'category', b, { parentId: parentId ?? null }, (tx) => parentFits(tx, parentId))
  }
  updateCategory(me: StaffActor, id: string, b: CategoryUpdateDto, info: RequestInfo) {
    const parentId = b.parentId ?? null
    return this.lists.update<CategoryDto>(me, info, 'category', id, b.version, { ...without(b, 'version'), parentId, seoTitle: b.seoTitle ?? null, seoDescription: b.seoDescription ?? null }, async (tx, now) => {
      if (now['parentId'] === parentId) return
      await parentFits(tx, parentId, id)
      return lastPlace(tx, 'category', { parentId })
    })
  }
  orderCategories(me: StaffActor, b: CategoryOrderDto, info: RequestInfo) { return this.lists.order(me, info, 'category', b.ids, { parentId: b.parentId ?? null }, b.parentId ?? 'top') }
}

const guideExists = async (tx: Tx, id: string | null | undefined) => { if (id && !(await tx.sizeGuide.count({ where: { id } }))) throw invalid('sizeGuideId', 'UNKNOWN') }

/** Two levels at most. The trigger category_two_levels keeps the same rule. */
async function parentFits(tx: Tx, parentId: string | null | undefined, id?: string) {
  if (!parentId) return
  const parent = await tx.category.findUnique({ where: { id: parentId } })
  if (!parent) throw invalid('parentId', 'UNKNOWN')
  if (parent.parentId || parentId === id || (id && (await tx.category.count({ where: { parentId: id } })))) throw new AppError(409, 'CATEGORY_LEVELS', 'Categories have two levels at most')
}

function ranges(b: SizeCreateDto | SizeUpdateDto) {
  const pair = (from: number | null | undefined, to: number | null | undefined, field: string, fits: (a: number, z: number) => boolean) => {
    if ((from ?? null) === null && (to ?? null) === null) return
    if (typeof from !== 'number' || typeof to !== 'number' || !fits(from, to)) throw invalid(field, 'RANGE')
  }
  pair(b.minAgeMonths, b.maxAgeMonths, 'maxAgeMonths', (a, z) => z > a)
  pair(b.minHeightCm, b.maxHeightCm, 'maxHeightCm', (a, z) => z >= a)
  return { minAgeMonths: b.minAgeMonths ?? null, maxAgeMonths: b.maxAgeMonths ?? null, minHeightCm: b.minHeightCm ?? null, maxHeightCm: b.maxHeightCm ?? null }
}

function guideCells(b: SizeGuideCreateDto) {
  const columns = b.columns.map(cleanName)
  if (columns.some((c) => !c)) throw invalid('columns', 'LENGTH')
  const rows = b.rows.map((row) => {
    if (row.length !== columns.length || row.some((c) => typeof c !== 'string' || c.length > 40)) throw invalid('rows', 'SHAPE')
    return row.map(cleanName)
  })
  return { columns, rows }
}
