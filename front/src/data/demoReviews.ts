/**
 * INVENTED customer reviews of the flagship product of ui/v3_1, kept only until the owner decides whether they go
 * (docs/modules/storefront-connection.md). Everything else on the product page comes from the server.
 */
export type DemoReviews = {
  ratingBars: { label: string; percent: number; count: number }[]
  reviews: { name: string; meta: string; text: string; photo?: string }[]
}

export const demoReviews: Record<string, DemoReviews> = {
  'mellow-bear-romper': {
    ratingBars: [
      { label: '۵ ستاره', percent: 90, count: 31 },
      { label: '۴ ستاره', percent: 10, count: 3 },
      { label: '۳ ستاره', percent: 0, count: 0 },
    ],
    reviews: [
      {
        name: 'مریم شجاعی',
        meta: 'سایز خریداری‌شده: ۳ تا ۶ ماه • رنگ: کرم شیری',
        text: 'لطافت بافت واقعاً فوق‌العاده‌ست. اصلاً زبری نداره و روی تن دخترم بسیار راحت نشسته. بسته‌بندی جعبه‌ای فسقلی هم خیلی تمیز و شیک بود، همراه با کلاه جلوه خیلی شیرینی پیدا می‌کنه.',
        photo: '/assets/images/products/mellow-bear-romper-lifestyle.jpg',
      },
      {
        name: 'نیلوفر فرهمند',
        meta: 'سایز خریداری‌شده: ۶ تا ۹ ماه • رنگ: نخودی ملایم',
        text: 'سایزبندی کاملاً مطابق جدول راهنما بود. یک‌بار هم با آب ۳۰ درجه شستم و اصلاً تغییر اندازه یا پرزدهی نداشت. دکمه‌های چوبی صیقلی خیلی کار تعویض رو آسون کرده و هیچ حساسیتی برای پوست نوزادم ایجاد نکرد.',
      },
    ],
  },
}
