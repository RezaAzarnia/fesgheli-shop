import { Injectable } from '@nestjs/common'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import { stale } from '../catalog/base-lists.js'
import type { Prisma } from '../generated/prisma/client.js'
import { PrismaService } from '../infra/prisma.service.js'
import { ShopDb } from '../shop/shop-db.js'
import type { AdminShopTextsDto, ShopTextsDto, ShopTextsUpdateDto } from './shop-texts.dto.js'

const KEY = 'shop.texts'
/** Nothing is claimed before somebody records it: docs/modules/shop-texts.md. */
const NOTHING: ShopTextsDto = { announcement: null, heroBadge: null, heroText: null, benefits: [], services: [], productNote: null, footerAbout: null, phone: null, phoneHours: null, email: null, instagram: null, telegram: null, shippingTerms: null, returnTerms: null, seoTitle: null, seoDescription: null, faqs: [], banners: [] }

@Injectable()
export class ShopTexts {
  constructor(private readonly db: PrismaService, private readonly shop: ShopDb, private readonly audit: AuditService) {}

  async forShop(): Promise<ShopTextsDto> { const { version: _version, ...texts } = await read(this.shop); return texts } // of the connections for everybody, not of those for sign-in and staff
  forPanel(): Promise<AdminShopTextsDto> { return read(this.db) }

  save(me: StaffActor, { version, ...b }: ShopTextsUpdateDto, info: RequestInfo): Promise<AdminShopTextsDto> {
    // Only the known fields, so that an emptied box is written as empty.
    const value = Object.fromEntries(Object.entries(NOTHING).map(([k, none]) => [k, b[k as keyof typeof b] ?? none])) as unknown as Prisma.InputJsonObject
    return this.db.change(async (tx) => {
      const { version: _version, ...before } = await read(tx), who = { value, updatedBy: me.id }
      const { count } = version === 0
        ? await tx.storeSetting.createMany({ data: { key: KEY, ...who }, skipDuplicates: true })
        : await tx.storeSetting.updateMany({ where: { key: KEY, version }, data: { ...who, version: { increment: 1 }, updatedAt: new Date() } })
      if (!count) throw stale()
      await this.audit.staff(tx, me, info, { action: 'settings.shop_texts.update', entityType: 'setting', entityId: KEY, before: before as unknown as Prisma.InputJsonObject, after: value })
      return read(tx)
    })
  }
}

async function read(db: Pick<Prisma.TransactionClient, 'storeSetting'>): Promise<AdminShopTextsDto> {
  const row = await db.storeSetting.findUnique({ where: { key: KEY }, select: { value: true, version: true } })
  return { ...NOTHING, ...(row?.value as Partial<ShopTextsDto> | undefined), version: row?.version ?? 0 }
}
