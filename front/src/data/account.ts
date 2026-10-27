import type { Address, Order, Profile } from '../types'

/** Demo customer shown throughout the approved account screens. */
export const initialProfile: Profile = {
  firstName: 'سارا',
  lastName: 'احمدی',
  phone: '09123456789',
  email: 'sara.ahmadi@example.com',
  memberSince: 'مهر ۱۴۰۲ (۱ سال همراهی با مهر)',
}

/** ui/_10 — آدرس‌های من (the first entry is the default delivery address). */
export const initialAddresses: Address[] = [
  {
    id: 'home',
    title: 'آدرس منزل (تهران)',
    subtitle: 'ثبت‌شده برای ارسال‌های روتین',
    icon: 'home',
    recipient: 'سارا احمدی',
    phone: '09123456789',
    province: 'تهران',
    city: 'تهران',
    street: 'خیابان ملاصدرا، بعد از پل کردستان، بن‌بست شادمان، پلاک ۱۸، زنگ ۳',
    postalCode: '1991734512',
    lat: 35.7601,
    lng: 51.3995,
  },
  {
    id: 'office',
    title: 'دفتر کار (پاسداران)',
    subtitle: 'محل تحویل در ساعات اداری',
    icon: 'office',
    recipient: 'مهندس رامین احمدی',
    phone: '09198765432',
    province: 'تهران',
    city: 'تهران',
    street: 'پاسداران، خیابان شهید پایدارفرد، نبش بوستان پنجم، ساختمان سپهر، طبقه ۳، واحد ۱۲',
    postalCode: '1668754221',
    note: 'ساعت تحویل هماهنگ‌شده: ۹ الی ۱۷ در روزهای کاری',
    lat: 35.7725,
    lng: 51.465,
  },
]

const homeShipTo = {
  recipient: 'سارا احمدی',
  phone: '09123456789',
  address: 'تهران، خیابان ملاصدرا، بعد از پل کردستان، بن‌بست شادمان، پلاک ۱۸، زنگ ۳',
  postalCode: '1991734512',
}

/**
 * ui/_15 (سفارش‌های من), ui/_2 (جزئیات سفارش), ui/_12 (آخرین سفارش), ui/_5 (فاکتور).
 * Totals are always computed from the items, so all four screens agree.
 */
export const initialOrders: Order[] = [
  {
    id: 'FES-14039824',
    date: '۲۴ آبان ۱۴۰۳',
    time: '۱۴:۳۵',
    status: 'processing',
    items: [
      { slug: 'hazelnut-bear-romper', color: 'کرم استخوانی', size: '۶ تا ۱۲ ماه', qty: 1, unitPrice: 340000, unitCompareAt: 425000, detail: '۱۰۰٪ پنبه ارگانیک' },
      { slug: 'velvet-bow-party-dress', color: 'صورتی ملایم', size: '۱۲ تا ۱۸ ماه', qty: 1, unitPrice: 340000, unitCompareAt: 400000, detail: 'الیاف لطیف ضدحساسیت' },
      { slug: 'merino-milk-blanket', color: 'شیری عاجی', size: 'ابعاد ۸۰×۱۰۰ سانتیمتر', qty: 1, unitPrice: 485000, detail: 'پشم لطیف ضدخارش' },
    ],
    shippingMethod: 'ارسال اکسپرس ویژه تهران',
    shippingNote: 'حمل بهداشتی و دوستدار محیط‌زیست با خودروهای پاک',
    shippingCost: 55000,
    deliverySlot: 'فردا صبح (۹ الی ۱۳)',
    shipTo: homeShipTo,
    payment: {
      gateway: 'درگاه اینترنتی بانک سامان',
      trackingCode: 'TR-9842561904',
      referenceCode: '4839210094',
      maskedCard: '6219-86**-****-4915',
      paidAt: '۲۴ آبان ۱۴۰۳ — ساعت ۱۴:۳۵:۱۸',
    },
  },
  {
    id: 'FES-12994810',
    date: '۱۵ مهر ۱۴۰۳',
    time: '۱۰:۱۲',
    status: 'delivered',
    items: [
      { slug: 'olive-cotton-bodysuit', color: 'سبز مریم‌گلی', size: '۳ تا ۶ ماه', qty: 1, unitPrice: 270000 },
      { slug: 'clay-knit-two-piece-set', color: 'تراکوتا', size: '۱ تا ۲ سال', qty: 1, unitPrice: 550000 },
    ],
    shippingMethod: 'پست پیشتاز سراسری',
    shippingNote: 'ارسال رایگان برای سفارش‌های بالای ۸۰۰ هزار تومان',
    shippingCost: 0,
    deliverySlot: '۲ الی ۳ روز کاری',
    deliveredNote: 'تحویل شده با پست پیشتاز در تاریخ ۱۸ مهر ۱۴۰۳',
    shipTo: homeShipTo,
    payment: {
      gateway: 'درگاه اینترنتی بانک سامان',
      trackingCode: 'TR-9715830266',
      referenceCode: '4711528830',
      maskedCard: '6219-86**-****-4915',
      paidAt: '۱۵ مهر ۱۴۰۳ — ساعت ۱۰:۱۲:۴۰',
    },
  },
  {
    id: 'FES-12887122',
    date: '۰۲ مرداد ۱۴۰۳',
    time: '۱۸:۴۰',
    status: 'delivered',
    items: [{ slug: 'sand-kimono-shorts-set', color: 'لنین پنبه', size: '۰ تا ۳ ماه', qty: 1, unitPrice: 645000 }],
    shippingMethod: 'پیک اکسپرس فسقلی',
    shippingNote: 'ارسال هدیه به مناسبت اولین خرید',
    shippingCost: 0,
    deliverySlot: 'فردا عصر (۱۵ الی ۱۸)',
    deliveredNote: 'تحویل شده با پیک اکسپرس فسقلی در تاریخ ۰۳ مرداد ۱۴۰۳',
    shipTo: homeShipTo,
    payment: {
      gateway: 'درگاه اینترنتی بانک سامان',
      trackingCode: 'TR-9603318745',
      referenceCode: '4602217719',
      maskedCard: '6219-86**-****-4915',
      paidAt: '۰۲ مرداد ۱۴۰۳ — ساعت ۱۸:۴۰:۰۵',
    },
  },
]

export const orderStatusLabel: Record<Order['status'], string> = {
  processing: 'در حال آماده‌سازی و بسته‌بندی لطیف',
  delivered: 'تحویل داده شده',
  shipped: 'ارسال‌شده',
  'awaiting-payment': 'در انتظار پرداخت',
}

export function orderTotals(order: Order) {
  const itemsCount = order.items.reduce((n, i) => n + i.qty, 0)
  const subtotal = order.items.reduce((s, i) => s + (i.unitCompareAt ?? i.unitPrice) * i.qty, 0)
  const paidItems = order.items.reduce((s, i) => s + i.unitPrice * i.qty, 0)
  const discount = subtotal - paidItems
  const total = paidItems + order.shippingCost
  return { itemsCount, subtotal, discount, paidItems, shipping: order.shippingCost, total }
}
