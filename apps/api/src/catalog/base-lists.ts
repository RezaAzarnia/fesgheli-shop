import { Injectable } from '@nestjs/common'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import { AppError } from '../common/problem.js'
import { Prisma } from '../generated/prisma/client.js'
import { PrismaService } from '../infra/prisma.service.js'
import { type NamedList, renewUsersOf } from '../search/search-text.js'

/** The panel shows these lists whole, so they have an end. */
export const MAX_LIST = 500
export type ListName = 'brand' | 'color' | 'sizeGuide' | 'sizeSystem' | 'size' | 'filterValue' | 'category'
type Tx = Prisma.TransactionClient
type Data = Record<string, unknown>
type Row = Data & { id: string; version: number }
/** The few calls that are the same for each of the seven tables. Prisma has no common type for them. */
interface Table {
  findUnique(q: { where: { id: string } }): Promise<Row | null>
  findMany(q: { where: Data; select: Data; orderBy?: Data }): Promise<Row[]>
  aggregate(q: { where: Data; _count: true; _max?: { sortOrder: true } }): Promise<{ _count: number; _max?: { sortOrder: number | null } }>
  create(q: { data: Data }): Promise<Row>
  update(q: { where: { id: string }; data: Data }): Promise<Row>
}
const table = (tx: Tx, list: ListName) => tx[list] as unknown as Table
/** The table of each list that has an order of its own. The others are shown by name. */
const ORDERED: Partial<Record<ListName, string>> = { color: 'colors', sizeSystem: 'size_systems', size: 'sizes', filterValue: 'filter_values', category: 'categories' }

export const invalid = (field: string, code: string) => new AppError(422, 'VALIDATION_FAILED', 'Some fields are not valid', [{ field, code }])
export const stale = () => new AppError(409, 'VERSION_CONFLICT', 'The list or entry has changed meanwhile')
export const notFound = () => new AppError(404, 'NOT_FOUND', 'Not found')

/** The field of each list that is part of the search text of the products. */
const SEARCHED: Partial<Record<ListName, string>> & Record<NamedList, string> = { brand: 'name', color: 'name', category: 'name', filterValue: 'label' }

/** What is written in the audit trail: the entry without its id and version. */
const facts = ({ id: _id, version: _version, ...rest }: Data) => rest as Prisma.InputJsonObject

/**
 * Create, change and order, once for all base lists (docs/modules/catalog-basics.md).
 * Writers of one list wait for each other: these are rare edits by a few people, and the rules look at the whole list.
 */
@Injectable()
export class BaseLists {
  constructor(private readonly db: PrismaService, private readonly audit: AuditService) {}

  /** "group" names the part of the list that is ordered together: the sizes of one system, the children of one category. */
  create<T>(actor: StaffActor, info: RequestInfo, list: ListName, data: Data, group: Data = {}, check?: (tx: Tx) => Promise<void>): Promise<T> {
    return this.write(list, async (tx) => {
      await check?.(tx)
      const row = await insertEntry(tx, list, data, group)
      await this.audit.staff(tx, actor, info, { action: `catalog.${list}.create`, entityType: list, entityId: row.id, after: facts(row) })
      return row as T
    })
  }

  /** "decide" sees the entry as it is now and may refuse or add to the change. */
  update<T>(actor: StaffActor, info: RequestInfo, list: ListName, id: string, version: number, data: Data, decide?: (tx: Tx, now: Row) => Promise<Data | void>): Promise<T> {
    return this.write(list, async (tx) => {
      const now = await table(tx, list).findUnique({ where: { id } })
      if (!now) throw notFound()
      if (now.version !== version) throw stale()
      const more = await decide?.(tx, now)
      const row = await table(tx, list).update({ where: { id }, data: { ...data, ...more, version: { increment: 1 } } }), searched = SEARCHED[list]
      if (searched && (now[searched] !== row[searched] || now['parentId'] !== row['parentId'] || now['isVisible'] !== row['isVisible'])) await renewUsersOf(tx, list as NamedList, id)
      await this.audit.staff(tx, actor, info, { action: `catalog.${list}.update`, entityType: list, entityId: id, before: facts(now), after: facts(row) })
      return row as T
    })
  }

  order(actor: StaffActor, info: RequestInfo, list: ListName, ids: string[], group: Data = {}, groupId = 'all'): Promise<void> {
    return this.write(list, async (tx) => {
      const before = (await table(tx, list).findMany({ where: group, select: { id: true }, orderBy: { sortOrder: 'asc' } })).map((r) => r.id)
      if (before.length !== ids.length || !before.every((id) => ids.includes(id))) throw stale()
      await tx.$executeRaw`UPDATE ${Prisma.raw(ORDERED[list]!)} t SET sort_order = p.place - 1 FROM unnest(${ids}::uuid[]) WITH ORDINALITY p(id, place) WHERE t.id = p.id`
      await this.audit.staff(tx, actor, info, { action: `catalog.${list}.order`, entityType: list, entityId: groupId, before: { ids: before }, after: { ids } })
    })
  }

  private async write<T>(list: ListName, work: (tx: Tx) => Promise<T>): Promise<T> {
    try {
      return await this.db.change(async (tx) => { await lockList(tx, list); return work(tx) }, 14_000) // a new name may have to be written into thousands of goods
    } catch (e) {
      throw orDuplicate(e)
    }
  }
}

export const lockList = (tx: Tx, list: ListName) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`catalog-${list}`}))`

/** At the end of its group. The caller holds the lock of the list. */
export async function insertEntry(tx: Tx, list: ListName, data: Data, group: Data = {}): Promise<Row> {
  return table(tx, list).create({ data: { ...data, ...group, ...(await lastPlace(tx, list, group)) } })
}
/** For a new or moved entry. Refuses a group that is full. */
export async function lastPlace(tx: Tx, list: ListName, group: Data): Promise<{ sortOrder?: number }> {
  const ordered = list in ORDERED, a = await table(tx, list).aggregate({ where: group, _count: true, ...(ordered ? { _max: { sortOrder: true } } : {}) })
  if (a._count >= MAX_LIST) throw new AppError(409, 'LIST_FULL', `A list has at most ${MAX_LIST} entries`)
  return ordered ? { sortOrder: (a._max?.sortOrder ?? -1) + 1 } : {}
}

/** From the name of the unique rule, such as sizes_system_id_code_key: the last column is what the person typed. */
function takenField(e: unknown): string {
  const rule = (e as { meta?: { driverAdapterError?: { cause?: { constraint?: { index?: string } } } } }).meta?.driverAdapterError?.cause?.constraint?.index
  return /_(slug|code|label|name|sku|barcode)_key$/.exec(rule ?? '')?.[1] ?? 'name'
}
/** A broken unique rule becomes 409 with the field; any other error stays what it is. */
export const orDuplicate = (e: unknown) => ((e as { code?: string }).code === 'P2002' ? new AppError(409, 'DUPLICATE', 'This name or code is in use', [{ field: takenField(e), code: 'DUPLICATE' }]) : e)
