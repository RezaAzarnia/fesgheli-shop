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
export type ShopFaq = { question: string; answer: string }
export type ShopBanner = { title: string; subtitle: string | null; imageUrl: string; linkTo: string }
export type ShopTexts = Record<'announcement' | 'heroBadge' | 'heroText' | 'productNote' | 'footerAbout' | 'phone' | 'phoneHours' | 'email' | 'instagram' | 'telegram' | 'shippingTerms' | 'returnTerms' | 'seoTitle' | 'seoDescription', string | null> & { benefits: ShopPoint[]; services: ShopPoint[]; faqs?: ShopFaq[]; banners?: ShopBanner[]; version: number }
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

export type Supplier = { id: string; name: string; phone: string | null; note: string | null; isActive: boolean; version: number }
/** Something that can be chosen for a purchase or a sale. "available" is null without the right to see the stock. */
export type Goods = { variantId: string; productId: string; productName: string; colorName: string; sizeLabel: string; sku: string; barcode: string | null; priceIrr: string; forSale: boolean; available: number | null }
/** The figures are missing without the right to see buying prices, and null when it was recorded without them. */
export type PurchaseCard = { id: string; number: string; boughtOn: string; supplierName: string | null; invoiceNo: string | null; count: number; voided: boolean; priced: boolean; totalIrr?: string | null }
export type PurchasePage = { items: PurchaseCard[]; total: number }
export type Purchase = PurchaseCard & { items: { variantId: string; productId: string; productName: string; colorName: string; sizeLabel: string; sku: string; qty: number; unitIrr?: string | null; landedIrr?: string | null }[]; note: string | null; extraIrr?: string | null; staffName: string; createdAt: string; voidedAt: string | null; voidedBy: string | null; voidReason: string | null }
export type Expense = { id: string; spentOn: string; kind: keyof typeof import('./messages.ts').EXPENSES; title: string; amountIrr: string; staffName: string; version: number; voidReason: string | null }
export type ExpensePage = { items: Expense[]; total: number; sumIrr: string }
export type InStoreSale = { id: string; number: string; status: string; method: 'CASH' | 'CARD_TERMINAL'; count: number; itemsGrossIrr: string; discountIrr: string; totalIrr: string; placedAt: string; recordedByName: string; version: number }
export type InStoreSalePage = { items: InStoreSale[]; total: number }
export type Coupon = { id: string; code: string; kind: 'PERCENT' | 'FIXED'; percent: number | null; amountIrr: string | null; minGoodsIrr: string; maxDiscountIrr: string | null; maxUses: number | null; maxUsesPerCustomer: number | null; startsAt: string; endsAt: string; isActive: boolean; note: string | null; usedCount: number; version: number }
export type ReturnItem = { variantId: string; productName: string; colorName: string; sizeLabel: string; qty: number; sellable: boolean; refundIrr: string }
export type ReturnRow = { id: string; number: string; orderId: string; orderNumber: string; status: 'PENDING' | 'APPROVED' | 'REJECTED'; reason: string; note: string | null; refundIrr: string; requestedByName: string; decidedByName: string | null; decisionNote: string | null; exchangeOrderId?: string | null; createdAt: string; decidedAt: string | null; items: ReturnItem[] }
export type ReturnPage = { items: ReturnRow[]; total: number }
export type ChannelSummary = { orders: number; pieces: number; goodsIrr: string; shippingIrr: string; discountsIrr: string; refundsIrr: string; netSalesIrr: string }
export type BestSeller = { variantId: string; productName: string; colorName: string; sizeLabel: string; sku: string; pieces: number; revenueIrr: string }
export type SalesReport = { from: string; to: string; orders: number; pieces: number; goodsGrossIrr: string; discountsIrr: string; shippingIrr: string; refundsIrr: string; netSalesIrr: string; expensesIrr: string; cogsIrr?: string | null; unknownCostLines?: number; grossProfitIrr?: string | null; netProfitIrr?: string | null; online: ChannelSummary; inStore: ChannelSummary; byDay: { day: string; orders: number; netSalesIrr: string }[]; bestSellers: BestSeller[] }
export type CustomerRow = { id: string; phone: string; fullName: string | null; status: string; orderCount: number; totalSpentIrr: string; createdAt: string }
export type CustomerPage = { items: CustomerRow[]; total: number }
export type SmsTemplate = { event: 'ORDER_PAID' | 'ORDER_SHIPPED' | 'ORDER_CANCELLED' | 'RETURN_APPROVED'; body: string; isActive: boolean; version: number; updatedAt: string }
export type SmsLog = { id: string; orderId: string; orderNumber: string; event: SmsTemplate['event']; status: string; body: string; provider: string | null; error: string | null; createdAt: string; sentAt: string | null }
export type SmsOverview = { provider: string; templates: SmsTemplate[]; logs: SmsLog[] }
