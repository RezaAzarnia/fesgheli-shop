import type { AuditService } from '../audit/audit.service.js'
import type { PrismaService } from '../infra/prisma.service.js'
import { insertEntry, type ListName, lockList } from './base-lists.js'
import { ATTRIBUTES, CATEGORIES, COLORS, SIZE_SYSTEMS } from './starter-data.js'

const ACTION = 'catalog.starter_data'

/** Once in the life of a shop; the audit trail remembers it. All or nothing: an entry already made by hand with the same name stops it. */
export function fillStarterData(db: PrismaService, audit: AuditService): Promise<boolean> {
  return db.$transaction(async (tx) => {
    for (const l of ['category', 'color', 'filterValue', 'size', 'sizeSystem'] satisfies ListName[]) await lockList(tx, l) // the same order for everyone who takes more than one
    if (await tx.auditLog.count({ where: { action: ACTION } })) return false
    for (const [slug, name, children = []] of CATEGORIES) {
      const { id } = await insertEntry(tx, 'category', { slug, name }, { parentId: null })
      for (const [s, n] of children) await insertEntry(tx, 'category', { slug: s, name: n }, { parentId: id })
    }
    for (const [code, name, hex, family] of COLORS) await insertEntry(tx, 'color', { code, name, hex, family })
    for (const { sizes, ...system } of SIZE_SYSTEMS) {
      const { id } = await insertEntry(tx, 'sizeSystem', system)
      for (const [code, label, minAgeMonths, maxAgeMonths] of sizes) await insertEntry(tx, 'size', { code, label, minAgeMonths, maxAgeMonths }, { systemId: id })
    }
    for (const [groupCode, code, label] of ATTRIBUTES) await insertEntry(tx, 'filterValue', { code, label }, { groupCode })
    await audit.staff(tx, null, { requestId: 'server-command', ip: null, userAgent: null }, { action: ACTION, entityType: 'catalog', entityId: 'all', after: { categories: CATEGORIES.length, colors: COLORS.length, sizeSystems: SIZE_SYSTEMS.length, attributes: ATTRIBUTES.length } })
    return true
  }, { timeout: 30_000 })
}
