/**
 * Long-form product-page copy. Only the flagship product of ui/v3_1 has approved editorial
 * content; other products render the same layout from their catalogue fields.
 */
export type ProductContent = {
  breadcrumbName: string
  collectionLabel: string
  fitNote: string
  headline: string
  paragraphs: string[]
  highlights: string[]
  detailImage: string
  specs: [string, string][]
  ratingBars: { label: string; percent: number; count: number }[]
  reviews: { name: string; meta: string; text: string; photo?: string }[]
}

export const productContent: Record<string, ProductContent> = {
  'mellow-bear-romper': {
    breadcrumbName: 'سرهمی بافت ملو به همراه کلاه',
    collectionLabel: 'کالکشن نوزادی پاییزه',
    fitNote: 'قالب استاندارد؛ مناسب قد ۵۰ تا ۶۸ سانتی‌متر.',
    headline: 'همراهی آرام، لطیف و تنفس‌پذیر برای اولین روزهای نوزاد',
    paragraphs: [
      'سرهمی بافت ملو با الهام از خطوط آرام و مألوف طراحی اسکاندیناوی، توازن دل‌نشینی میان گرمای ملایم و سبکی بدون وزن پدید آورده است. ریزبافت‌های یکدست نخ‌پنبه ارگانیک امکان تنفس پیوسته پوست را فراهم ساخته و مانع از احساس گرمازدگی یا التهاب در ساعات طولانی خواب و استراحت نوزاد می‌شوند.',
      'فرم آزاد در ناحیه فاق و پای لباس، فضای کافی برای پوشک فراهم کرده و هیچ‌گونه محدودیتی در حرکات آزادانه و کشش دست و پای کودک ایجاد نمی‌کند. دکمه‌های طبیعی تراش‌خورده از چوب نارگیل بدون گوشه‌های تیز تعبیه شده‌اند تا عمل تعویض لباس با آرامش و بدون کوچک‌ترین احساس ناخوشایند انجام پذیرد.',
    ],
    highlights: ['۱۰۰٪ پنبه شانه خورده ارگانیک', 'دکمه‌های چوب نارگیل طبیعی', 'دوخت مسطح راحت برای نوزاد'],
    detailImage: '/assets/images/products/mellow-bear-romper-texture.jpg',
    specs: [
      ['جنس الیاف و نخ:', '۱۰۰٪ نخ‌پنبه ارگانیک ضدحساسیت'],
      ['نوع دکمه‌ها:', 'چوب نارگیل طبیعی صیقلی بدون لبه تیز'],
      ['اقلام همراه ست:', 'سرهمی دکمه‌دار + کلاه گوش‌دار نوزادی'],
      ['سایزبندی استاندارد:', '۴ سایز (۰ تا ۳، ۳ تا ۶، ۶ تا ۹، ۹ تا ۱۲ ماه)'],
      ['فصل‌های مناسب:', 'پاییز، زمستان و اوایل بهار'],
    ],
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
