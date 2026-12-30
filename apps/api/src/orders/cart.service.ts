import { Injectable, Logger } from '@nestjs/common'
import { AppError } from '../common/problem.js'
import { isToken, newToken, sha256 } from '../common/tokens.js'
import type { Prisma } from '../generated/prisma/client.js'
import { PrismaService } from '../infra/prisma.service.js'
import { MediaService, mediaSelect } from '../media/media.service.js'
import type { PictureDto } from '../shop/shop.dto.js'
import type { CartDto, CartLineDto, LineState } from './cart.dto.js'

export const CART = { lines: 30, qty: 10, guestDays: 30, customerDays: 180 }
/** Whose cart: the customer's, or the one of the browser that has this token. */
export interface Visitor { customerId: string | null; token: string | undefined }

export interface Line {
  variantId: string; productId: string; slug: string; name: string; colorId: string; colorName: string; sizeLabel: string; sku: string
  qty: number; seen: bigint; price: bigint; former: bigint | null; cost: bigint | null; free: number; forSale: boolean
}
/** Read afresh every time, from the tables themselves: what is sold and for how much is never taken from the browser or a memory. */
export const readLines = (tx: Prisma.TransactionClient, cartId: string) => tx.$queryRaw<Line[]>`
  SELECT i.variant_id AS "variantId", p.id AS "productId", p.slug, p.name, c.id AS "colorId", c.name AS "colorName", z.label AS "sizeLabel", v.sku, i.qty, i.seen_price_irr AS seen, v.price_irr AS price, v.compare_at_irr AS former, v.cost_irr AS cost,
    greatest(s.on_hand - s.reserved, 0) AS free, p.status = 'PUBLISHED' AND v.is_active AS "forSale"
  FROM cart_items i JOIN product_variants v ON v.id = i.variant_id JOIN products p ON p.id = v.product_id JOIN colors c ON c.id = v.color_id JOIN sizes z ON z.id = v.size_id JOIN stock_levels s ON s.variant_id = v.id
  WHERE i.cart_id = ${cartId}::uuid ORDER BY i.added_at, i.variant_id`
export const stateOf = (l: Pick<Line, 'forSale' | 'free' | 'qty'>): LineState => (!l.forSale ? 'GONE' : l.free <= 0 ? 'OUT' : l.free < l.qty ? 'FEWER' : 'OK')
/** The goods that count: what is gone or sold out is shown, but nobody pays for it. */
export function sums(lines: Line[]) {
  let gross = 0n, total = 0n
  for (const l of lines) if (['OK', 'FEWER'].includes(stateOf(l))) { gross += (l.former ?? l.price) * BigInt(l.qty); total += l.price * BigInt(l.qty) }
  return { gross, total, discount: gross - total }
}

@Injectable()
export class CartService {
  private readonly log = new Logger('Cart')
  constructor(private readonly db: PrismaService, private readonly media: MediaService) {}

  async show(v: Visitor): Promise<CartDto> {
    const id = await this.find(v)
    return this.view(id ? await readLines(this.db, id) : [])
  }

  /** Sets the quantity, so the same request twice is the same cart. Answers with the token of a new guest cart, if one was begun. */
  async put(v: Visitor, variantId: string, qty: number): Promise<{ cart: CartDto; token: string | null }> {
    const token = v.customerId || isToken(v.token) ? null : newToken(), owner = token ? { ...v, token } : v
    await this.db.change(async (tx) => {
      const [g] = await tx.$queryRaw<{ price: bigint; free: number }[]>`SELECT v.price_irr AS price, s.on_hand - s.reserved AS free FROM product_variants v JOIN products p ON p.id = v.product_id JOIN stock_levels s ON s.variant_id = v.id WHERE v.id = ${variantId}::uuid AND v.is_active AND p.status = 'PUBLISHED'`
      if (!g) throw new AppError(409, 'NOT_FOR_SALE', 'This is not for sale any more')
      if (g.free <= 0) throw new AppError(409, 'OUT_OF_STOCK', 'Sold out')
      if (g.free < qty) throw new AppError(409, 'NOT_ENOUGH_STOCK', 'There are fewer than that', undefined, undefined, { most: g.free })
      const cartId = await this.open(tx, owner)
      const others = await tx.cartItem.count({ where: { cartId, NOT: { variantId } } })
      if (others >= CART.lines) throw new AppError(409, 'CART_FULL', 'The cart has too many lines')
      await tx.$executeRaw`INSERT INTO cart_items (cart_id, variant_id, qty, seen_price_irr) VALUES (${cartId}::uuid, ${variantId}::uuid, ${qty}, ${g.price}) ON CONFLICT (cart_id, variant_id) DO UPDATE SET qty = excluded.qty, seen_price_irr = excluded.seen_price_irr`
    })
    return { cart: await this.show(owner), token }
  }

  async remove(v: Visitor, variantId: string): Promise<CartDto> {
    const cartId = await this.find(v)
    if (cartId) await this.db.change(async (tx) => { await tx.cart.updateMany({ where: { id: cartId }, data: { updatedAt: new Date() } }); await tx.cartItem.deleteMany({ where: { cartId, variantId } }) }) // the cart first, as everywhere
    return this.show(v)
  }

  /**
   * What a browser collected before signing in goes into the cart of the customer: the larger quantity of a line counts, the customer's own
   * lines first, then the newest of the guest. The guest's cart ends in the same transaction, so a second request finds none.
   * true: the browser may forget its token. A failure must not keep anybody from their cart, so it is only written down.
   */
  async takeOver(customerId: string, token: string): Promise<boolean> {
    if (!isToken(token)) return true
    try {
      await this.db.change(async (tx) => {
        const cartId = await this.open(tx, { customerId, token: undefined })
        const [guest] = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM carts WHERE guest_token_hash = ${sha256(token)} FOR UPDATE`
        if (!guest) return
        await tx.$executeRaw`UPDATE cart_items own SET qty = greatest(own.qty, g.qty) FROM cart_items g WHERE own.cart_id = ${cartId}::uuid AND g.cart_id = ${guest.id}::uuid AND g.variant_id = own.variant_id`
        const room = CART.lines - (await tx.cartItem.count({ where: { cartId } }))
        await tx.$executeRaw`INSERT INTO cart_items (cart_id, variant_id, qty, seen_price_irr, added_at) SELECT ${cartId}::uuid, variant_id, qty, seen_price_irr, added_at FROM cart_items g WHERE cart_id = ${guest.id}::uuid AND NOT EXISTS (SELECT 1 FROM cart_items o WHERE o.cart_id = ${cartId}::uuid AND o.variant_id = g.variant_id) ORDER BY added_at DESC, variant_id LIMIT ${Math.max(0, room)}`
        await tx.cart.delete({ where: { id: guest.id } })
      })
      return true
    } catch (err) { this.log.error({ err }, 'the cart of a guest could not be taken over; it is tried again with the next request'); return false }
  }

  /** Locks the cart, and begins one if there is none. A guest whose cart was cleaned away gets a new one with the same token. */
  private async open(tx: Prisma.TransactionClient, v: Visitor): Promise<string> {
    const [c] = v.customerId
      ? await tx.$queryRaw<{ id: string }[]>`INSERT INTO carts (customer_id) VALUES (${v.customerId}::uuid) ON CONFLICT (customer_id) DO UPDATE SET updated_at = now() RETURNING id`
      : await tx.$queryRaw<{ id: string }[]>`INSERT INTO carts (guest_token_hash) VALUES (${sha256(v.token!)}) ON CONFLICT (guest_token_hash) DO UPDATE SET updated_at = now() RETURNING id`
    return c!.id
  }
  private async find(v: Visitor): Promise<string | null> {
    if (!v.customerId && !isToken(v.token)) return null
    return (await this.db.cart.findUnique({ where: v.customerId ? { customerId: v.customerId } : { guestTokenHash: sha256(v.token!) }, select: { id: true } }))?.id ?? null
  }

  async view(lines: Line[]): Promise<CartDto> {
    const pictures = await this.pictures(lines), { gross, total, discount } = sums(lines)
    return {
      count: lines.reduce((n, l) => n + l.qty, 0), grossIrr: String(gross), discountIrr: String(discount), totalIrr: String(total), ready: lines.length > 0 && lines.every((l) => stateOf(l) === 'OK'),
      lines: lines.map((l): CartLineDto => ({
        variantId: l.variantId, slug: l.slug, name: l.name, colorName: l.colorName, sizeLabel: l.sizeLabel, qty: l.qty, state: stateOf(l), most: l.forSale ? Math.min(CART.qty, l.free) : 0,
        priceIrr: String(l.price), compareAtIrr: l.former === null ? null : String(l.former), earlierPriceIrr: l.seen === l.price ? null : String(l.seen), picture: pictures(l.productId, l.colorId),
      })),
    }
  }

  /** The first picture of the colour, or of the product if the colour has none. */
  async pictures(of: { productId: string }[]): Promise<(productId: string, colorId: string | null) => PictureDto | null> {
    const rows = await this.db.productMedia.findMany({ where: { productId: { in: [...new Set(of.map((l) => l.productId))] }, asset: { status: 'READY' } }, orderBy: { sortOrder: 'asc' }, select: { productId: true, colorId: true, altText: true, color: { select: { code: true } }, asset: { select: mediaSelect } } })
    return (productId, colorId) => {
      const all = rows.filter((r) => r.productId === productId), m = all.find((r) => r.colorId === colorId) ?? all.find((r) => r.colorId === null) ?? all[0]
      if (!m) return null
      const { width, height, sources } = this.media.view(m.asset)
      return { altText: m.altText, color: m.color?.code ?? null, width: width!, height: height!, sources }
    }
  }
}
