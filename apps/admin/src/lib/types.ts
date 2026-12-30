/** The answers of the server (apps/api/openapi.json), only what the panel uses. Prices are rials, as text. */
export type Me = { id: string; email: string; fullName: string; role: string; permissions: string[]; csrfToken: string; mfaEnabled: boolean; mfaFreshUntil: string }
export type Page<T> = { items: T[]; total: number }
export type Status = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'
export type Gender = 'GIRLS' | 'BOYS' | 'UNISEX'
export type Brand = { id: string; slug: string; name: string; isActive: boolean; version: number }
export type Color = { id: string; code: string; name: string; hex: string; family: string; isActive: boolean; version: number }
export type Guide = { id: string; name: string; columns: string[]; rows: string[][]; note: string | null; isActive: boolean; version: number }
export type Size = { id: string; systemId: string; code: string; label: string; minAgeMonths: number | null; maxAgeMonths: number | null; minHeightCm: number | null; maxHeightCm: number | null; isActive: boolean; version: number }
export type SizeKind = 'AGE' | 'NUMBER' | 'TEXT' | 'HEIGHT' | 'FREE'
export type SizeSystem = { id: string; name: string; kind: SizeKind; brandId: string | null; sizeGuideId: string | null; isActive: boolean; version: number; sizes: Size[] }
export type AttributeGroup = 'FABRIC' | 'SEASON' | 'OCCASION'
export type Attribute = { id: string; group: AttributeGroup; code: string; label: string; isActive: boolean; version: number }
export type Category = { id: string; slug: string; name: string; parentId: string | null; seoTitle: string | null; seoDescription: string | null; isVisible: boolean; version: number }
export type Summary = { id: string; number: number; slug: string; name: string; status: Status; gender: Gender | null; brandId: string | null; primaryCategoryId: string | null; imageUrl: string | null; variantCount: number; minPriceIrr: string | null; maxPriceIrr: string | null; onHand?: number; updatedAt: string; version: number }
/** costIrr is missing without the right to see it, and null when nobody knows it. */
export type Variant = { id: string; colorId: string; colorName: string; sizeId: string; sizeLabel: string; sku: string; barcode: string | null; barcodeSuspicious: boolean; priceIrr: string; compareAtIrr: string | null; costIrr?: string | null; weightG: number | null; isActive: boolean; version: number }
export type Media = { id: string; status: 'PENDING' | 'READY' | 'FAILED'; failure: 'NOT_AN_IMAGE' | 'TOO_LARGE' | 'NOT_PROCESSED' | null; sources: { width: number; url: string }[] }
export type ProductMedia = Media & { colorId: string | null; altText: string | null }
export type Spec = { label: string; value: string }
export type Product = {
  id: string; number: number; slug: string; name: string; subtitle: string | null; description: string | null; status: Status; publishedAt: string | null; gender: Gender | null
  brandId: string | null; sizeSystemId: string | null; sizeGuideId: string | null; primaryCategoryId: string | null; categoryIds: string[]; attributeIds: string[]; specs: Spec[]
  seoTitle: string | null; seoDescription: string | null; searchExtra: string | null; updatedAt: string; version: number; variants: Variant[]; media: ProductMedia[]; sizeChecked: boolean; missing: string[]
}
export type PriceChange = { at: string; staffName: string | null; reason: string; priceIrr: string; compareAtIrr: string | null; costIrr?: string | null }
export type Stock = { variantId: string; productId: string; productName: string; productStatus: Status; colorName: string; sizeLabel: string; sku: string; barcode: string | null; isActive: boolean; onHand: number; reserved: number; available: number; lowStockThreshold: number; state: 'IN_STOCK' | 'LOW' | 'OUT'; counted: boolean }
export type Reason = 'INITIAL' | 'RECEIPT' | 'ADJUSTMENT' | 'DAMAGE' | 'SALE' | 'RETURN' | 'COUNT'
export type Movement = { id: string; variantId: string; sku: string; productName: string; delta: number; reason: Reason; balanceAfter: number; note: string | null; staffName: string | null; createdAt: string }
export type Rules = { gender?: Gender | null; minAgeMonths?: number | null; maxAgeMonths?: number | null; categoryId?: string | null; brandId?: string | null; attributeIds: string[] }
export type Collection = { id: string; slug: string; name: string; status: Status; isAutomatic: boolean; startsAt: string | null; endsAt: string | null; rules: Rules | null; seoTitle: string | null; seoDescription: string | null; version: number }
export type ExcelLine = { row: number; sku: string; productName: string | null; changes: { field: string; before: string | null; after: string | null; jump: boolean }[]; faults: { column: string; code: string }[] }
export type ExcelReport = { mark: string; applied: boolean; repeated: boolean; rows: number; changed: number; faulty: number; ignoredColumns: string[]; lines: ExcelLine[] }
export type Staff = { id: string; email: string; fullName: string; roleCode: string; status: 'INVITED' | 'ACTIVE' | 'SUSPENDED'; version: number; createdAt: string }
export type Role = { code: string; name: string; staffCount: number; permissions: string[] }
export type Device = { id: string; current: boolean; userAgent: string | null; ip: string | null; createdAt: string; lastSeenAt: string }
export type AuditEntry = { id: string; at: string; staffId: string | null; action: string; entityType: string; entityId: string; before: unknown; after: unknown; result: 'SUCCESS' | 'DENIED' | 'FAILED'; reason: string | null; ip: string | null; requestId: string }
export type ShopPoint = { icon: string; title: string; text: string }
export type ShopTexts = Record<'announcement' | 'heroBadge' | 'heroText' | 'productNote' | 'footerAbout' | 'phone' | 'phoneHours' | 'email' | 'instagram', string | null> & { benefits: ShopPoint[]; services: ShopPoint[]; version: number }
export type Dashboard = {
  products: { published: number; draft: number; archived: number }
  stock: { onHand: number; low: number; out: number; uncounted: number; days: { date: string; in: number; out: number }[]; categories: { name: string | null; onHand: number }[] } | null
}
export type OrderState = 'PENDING_PAYMENT' | 'PAYMENT_REVIEW' | 'PAID' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED' | 'EXPIRED'
export type OrderRow = { id: string; number: string; status: OrderState; placedAt: string; recipient: string; phone: string; city: string; count: number; totalIrr: string; refundDueIrr: string }
export type OrderPage = Page<OrderRow> & { counts: { status: OrderState; count: number }[] }
export type OrderItem = { variantId: string; name: string; colorName: string; sizeLabel: string; sku: string; qty: number; unitGrossIrr: string; unitPriceIrr: string; lineTotalIrr: string; picture: Pick<Media, 'sources'> | null }
export type Attempt = { id: string; provider: string; status: 'CREATED' | 'REDIRECTED' | 'SUCCEEDED' | 'SURPLUS' | 'FAILED' | 'CANCELLED'; endedByUs: boolean; amountIrr: string; receivedIrr: string | null; reference: string | null; maskedPan: string | null; lastAnswer: string | null; askedAt: string | null; createdAt: string }
/** Without customers.pii the phone is shortened and the street is "***". Without payments.read "payments" is null: that is not "none". */
export type Order = OrderRow & {
  version: number; shipTo: { recipient: string; phone: string; province: string; city: string; street: string; postalCode: string; note: string | null }; items: OrderItem[]
  itemsGrossIrr: string; discountIrr: string; shippingIrr: string; shippingName: string; receivedIrr: string; payUntil: string; paidAt: string | null; trackingCode: string | null
  steps: { status: OrderState; at: string; actor: 'CUSTOMER' | 'STAFF' | 'SYSTEM'; staffName: string | null; note: string | null }[]; payments: Attempt[] | null
}
export type Shipping = { id: string; name: string; note: string | null; priceIrr: string; freeOverIrr: string | null; province: string | null; city: string | null; sortOrder: number; isActive: boolean; version: number }
