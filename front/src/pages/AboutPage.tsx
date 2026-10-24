import { Link } from 'react-router'
import { Icon } from '../components/common/Icon'

/** «/about» — ui/_16. */
export function AboutPage() {
  return (
      <main className="main-trim w-full bg-bg-canvas min-h-screen">
        <div className="flex flex-col w-full">
          {/* SECTION 1: IMPRESSIVE EDITORIAL HERO */}
          <section className="w-full py-space-xl lg:py-space-2xl px-margin md:px-margin-tablet lg:px-margin-desktop max-w-7xl mx-auto overflow-x-clip">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter lg:gap-gutter-desktop items-center">
              {/* Right: Editorial Typography (RTL Lead) */}
              <div className="lg:col-span-7 flex flex-col items-start gap-space-md order-2 lg:order-1">
                <div className="inline-flex items-center gap-space-xs bg-badge-discount-bg text-badge-discount px-3.5 py-1.5 rounded-full font-label-md text-label-md shadow-sm">
                  <span className="w-1.5 h-1.5 rounded-full bg-badge-discount"></span>
                  <span>بوتیک کودک فسقلی</span>
                </div>
                <h1 className="font-display-hero text-display-hero text-text-espresso tracking-tight">
                  دنیای کوچکشان،
                  <br />
                  {' '}
                  <span className="text-accent-terracotta-deep font-display-hero">انتخاب‌های دوست‌داشتنی</span>
                </h1>
                <p className="font-body-lg text-body-lg text-text-roasted max-w-xl leading-relaxed">
                  در فسقلی، لباس کودک تنها یک پوشش نیست؛ بلکه تجربه‌ای آرام و دل‌نشین از لمس لطافت، رنگ‌های هماهنگ با طبیعت و توجه به کوچک‌ترین جزئیات است تا انتخاب لباس برای فرزندتان لذت‌بخش و بی‌دغدغه باشد.
                </p>
                <div className="flex flex-wrap items-center gap-space-sm pt-space-xs">
                  <Link className="inline-flex items-center gap-space-xs bg-accent-terracotta-deep hover:bg-primary text-on-primary font-label-md text-label-md px-7 py-3.5 rounded-full shadow-md hover:-translate-y-0.5 transition-all" to="/shop">
                    <span>مشاهده محصولات</span>
                    <Icon name="arrow_back" className="text-[18px]" />
                  </Link>
                  <a className="inline-flex items-center gap-space-xs bg-surface-ivory hover:bg-surface-cream text-text-espresso font-label-md text-label-md px-6 py-3.5 rounded-full shadow-sm hover:-translate-y-0.5 transition-all" href="#our-story">
                    <span>داستان کالکشن‌ها</span>
                    <Icon name="expand_more" className="text-[16px] text-text-cocoa" />
                  </a>
                </div>
              </div>
              {/* Left: Atmospheric Lifestyle Hero Photograph */}
              <div className="lg:col-span-5 relative order-1 lg:order-2">
                <div className="relative w-full aspect-[4/5] rounded-[2rem] overflow-hidden bg-surface-sand shadow-[0_12px_36px_rgba(56,37,30,0.08)] group">
                  <img className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out" alt="Editorial portrait of a newborn baby fast asleep in a natural light nursery, wrapped in warm oat-milk and terracotta organic cotton knit blanket, quiet neutral Scandinavian and Mediterranean earthy tones, soft morning glow, magazine cover quality, warm cozy atmosphere." src="/assets/images/about/hero-sleeping-newborn.jpg" />
                  {' '}
                  <div className="absolute inset-0 bg-gradient-to-t from-text-espresso/35 via-transparent to-transparent"></div>
                  {/* Overlapping Float Pill */}
                  {' '}
                  <div className="absolute bottom-5 right-5 left-5 md:left-auto bg-surface-ivory/95 backdrop-blur-md px-4 py-2.5 rounded-2xl shadow-[0_4px_16px_rgba(56,37,30,0.1)] flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-badge-discount-bg text-badge-discount flex items-center justify-center flex-shrink-0">
                      <Icon name="temp_preferences_custom" className="text-[18px]" />
                    </div>
                    <div className="flex flex-col">
                      <span className="font-label-md text-label-md text-text-espresso font-bold">طراحی آرام و ماندگار</span>
                      <span className="font-caption text-caption text-text-cocoa">سادگی الهام‌گرفته از آغوش مهر</span>
                    </div>
                  </div>
                </div>
                {/* Decorative Subtle Accent Halo behind */}
                {' '}
                <div className="absolute -top-6 -left-6 w-36 h-36 bg-secondary-fixed/40 rounded-full blur-2xl -z-10 pointer-events-none"></div>
              </div>
            </div>
          </section>
          {/* SECTION 2: OUR STORY — ASYMMETRIC IMAGE + EDITORIAL TEXT */}
          <section className="w-full py-space-xl lg:py-space-2xl bg-surface-ivory shadow-[0_2px_20px_rgba(56,37,30,0.03)] scroll-mt-[var(--header-h)]" id="our-story">
            <div className="max-w-7xl mx-auto px-margin md:px-margin-tablet lg:px-margin-desktop">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter lg:gap-gutter-desktop items-center">
                {/* Large Macro Texture Photograph */}
                <div className="lg:col-span-5 relative">
                  <div className="w-full aspect-[4/5] rounded-[1.75rem] overflow-hidden bg-surface-cream shadow-md group">
                    <img className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out" alt="Macro close-up shot of hand-knitted baby cardigan in soft sand and burnt sienna yarn, natural wooden coconut shell buttons, delicate tactile wool weave, organic texture, shallow depth of field, warm artisanal aesthetic, Bonpoint style children luxury clothing." src="/assets/images/about/knit-cardigan-macro.jpg" />
                  </div>
                  {' '}
                  <div className="hidden sm:block absolute -bottom-5 -left-4 bg-surface-sand/90 backdrop-blur-sm p-4 rounded-xl shadow-sm text-text-roasted max-w-[200px]">
                    <span className="font-caption text-caption block text-text-cocoa">بافت و متریال</span>
                    {' '}
                    <span className="font-label-sm text-label-sm font-semibold">لمس تنفس‌پذیر الیاف سبک و پاک</span>
                  </div>
                </div>
                {/* Story Editorial Content */}
                <div className="lg:col-span-7 flex flex-col items-start gap-space-sm lg:pr-space-md">
                  <div className="inline-flex items-center gap-1.5 text-accent-terracotta font-label-md text-label-md font-semibold">
                    <span className="w-2 h-2 rounded-full bg-accent-terracotta"></span>
                    <span>نگاه ما</span>
                  </div>
                  <h2 className="font-headline-lg text-headline-lg text-text-espresso tracking-tight">داستان فسقلی؛ زیبایی در سادگی</h2>
                  <div className="flex flex-col gap-space-sm pt-space-xs text-text-roasted font-body-lg text-body-lg leading-relaxed">
                    <p>
                      فسقلی با اشتیاق به کشف و گردآوری زیباترین و راحت‌ترین پوشاک نوزاد و کودک شکل گرفت. ما معتقدیم روزهای اول کودکی باارزش‌ترین لحظات زندگی هر خانواده است و شایسته لباس‌هایی است که نرمی و آرامش را به همراه داشته باشند.
                    </p>
                    <p className="text-text-cocoa">
                      ما به دور از هیاهوی مدهای گذرا، بر روی قواره‌های آزاد، دوخت‌های تمیز و همنشینی رنگ‌های ملایم تمرکز می‌کنیم تا هر لباسی حس آسایش و لبخند را مهمان خانه‌ها کند.
                    </p>
                  </div>
                  {/* Micro Botanical Signature Quote Block */}
                  <div className="mt-space-sm p-4 bg-surface-cream/80 rounded-2xl flex items-center gap-space-sm w-full">
                    <Icon name="spa" className="text-accent-terracotta-deep text-[26px]" />
                    <span className="font-body-sm text-body-sm text-text-espresso font-medium">
                      «هر لباسی قصه‌ای آرام از مراقبت و عشق را برای کودک بازگو می‌کند.»
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>
          {/* SECTION 3: WHAT MAKES FESGHOLI SPECIAL — TWO LARGE PHOTOGRAPHIC PANELS */}
          <section className="w-full py-space-xl lg:py-space-2xl px-margin md:px-margin-tablet lg:px-margin-desktop max-w-7xl mx-auto">
            <div className="flex flex-col gap-space-xs mb-space-lg">
              <span className="font-label-md text-label-md text-accent-terracotta font-semibold">تمایز و اصالت</span>
              <h2 className="font-headline-lg text-headline-lg text-text-espresso">آنچه فسقلی را ویژه می‌سازد</h2>
            </div>
            {/* Strictly TWO Wide High-Impact Photographic Feature Panels */}
            {' '}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter lg:gap-gutter-desktop">
              {/* Panel 1: انتخاب‌های متنوع */}
              <div className="relative rounded-[2rem] overflow-hidden bg-surface-ivory shadow-[0_8px_30px_rgba(56,37,30,0.06)] flex flex-col group">
                <div className="w-full aspect-[16/11] overflow-hidden bg-surface-sand relative">
                  <img className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out" alt="Editorial flatlay and hanging display of diverse stylish baby outfits, neutral tones, terracotta rompers, dusty rose dresses, organic linen overalls, cozy minimalist aesthetic, natural window lighting, chic modern baby boutique display." src="/assets/images/about/collection-display.jpg" />
                  {' '}
                  <div className="absolute top-4 right-4 bg-surface-ivory/90 backdrop-blur-md px-3 py-1.5 rounded-full font-label-sm text-label-sm text-text-espresso font-medium">
                    کالکشن فصلی
                  </div>
                </div>
                <div className="p-space-lg flex flex-col gap-space-xs flex-1 bg-surface-ivory">
                  <h3 className="font-headline-md text-headline-md text-text-espresso font-bold">انتخاب‌های متنوع</h3>
                  <p className="font-body-md text-body-md text-text-cocoa leading-relaxed">
                    مجموعه‌ای گلچین‌شده از سرهمی‌ها، رامپرها و بافتنی‌های فصلی برای هر لحظه از روزمرگی و مهمانی.
                  </p>
                </div>
              </div>
              {/* Panel 2: خریدی ساده و دل‌نشین */}
              <div className="relative rounded-[2rem] overflow-hidden bg-surface-ivory shadow-[0_8px_30px_rgba(56,37,30,0.06)] flex flex-col group">
                <div className="w-full aspect-[16/11] overflow-hidden bg-surface-sand relative">
                  <img className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out" alt="Artistic aesthetic flat-lay arrangement of neatly folded baby apparel, soft cotton booties, natural packaging tied with twine, soft warm shadow, minimalist high-end unboxing presentation, soft oat and caramel beige palette." src="/assets/images/about/gift-flatlay.jpg" />
                  {' '}
                  <div className="absolute top-4 right-4 bg-surface-ivory/90 backdrop-blur-md px-3 py-1.5 rounded-full font-label-sm text-label-sm text-text-espresso font-medium">
                    تجربه خرید آرام
                  </div>
                </div>
                <div className="p-space-lg flex flex-col gap-space-xs flex-1 bg-surface-ivory">
                  <h3 className="font-headline-md text-headline-md text-text-espresso font-bold">خریدی ساده و دل‌نشین</h3>
                  <p className="font-body-md text-body-md text-text-cocoa leading-relaxed">
                    اطلاعات شفاف در سایزبندی، نمایش دقیق جزئیات کالا و مسیری روان و بی‌دغدغه از بررسی تا دریافت سفارش.
                  </p>
                </div>
              </div>
            </div>
          </section>
          {/* SECTION 4: WARM EDITORIAL FEATURE (WIDE IMAGE & LAYERED TEXT) */}
          <section className="w-full py-space-xl max-w-7xl mx-auto px-margin md:px-margin-tablet lg:px-margin-desktop">
            <div className="relative rounded-[2.5rem] overflow-hidden shadow-[0_16px_40px_rgba(56,37,30,0.09)] min-h-[420px] flex items-center">
              {/* Background Image */}
              <div className="absolute inset-0 bg-cover bg-center" role="img" aria-label="لباس‌های نوزادی آویخته بر رگال چوبی در اتاق آفتابگیر" style={{ backgroundImage: "url('/assets/images/about/nursery-banner.jpg')" }}></div>
              {/* Deep Warm Ambient Scrim for Flawless Readability */}
              <div className="absolute inset-0 bg-gradient-to-r from-text-espresso/90 via-text-espresso/70 to-text-espresso/40"></div>
              {/* Content Layer */}
              <div className="relative z-10 max-w-2xl p-space-lg md:p-space-2xl flex flex-col items-start gap-space-sm text-on-primary">
                <div className="inline-flex items-center gap-space-2xs bg-surface-ivory/15 backdrop-blur-md text-surface-ivory px-3.5 py-1.5 rounded-full font-label-sm text-label-sm">
                  <Icon name="family_restroom" className="text-[16px] text-secondary-fixed" />
                  <span>همراه لحظات دل‌نشین رشد خانواده</span>
                </div>
                <h2 className="font-headline-lg text-headline-lg text-surface-ivory tracking-tight">برای لحظه‌های شیرین کودکی</h2>
                <p className="font-body-lg text-body-lg text-surface-container-low leading-relaxed">
                  خرید لباس نوزاد باید یکی از آرامش‌بخش‌ترین بخش‌های دوران شیرین والدگری باشد. در هر بسته‌ای که برای شما آماده می‌کنیم، احترام به وقت شما و لبخند فرزندتان اولویت اول ماست.
                </p>
                <div className="pt-space-xs">
                  <Link className="inline-flex items-center gap-2 bg-surface-ivory hover:bg-surface-cream text-text-espresso font-label-md text-label-md px-6 py-3 rounded-full transition-all shadow-md hover:-translate-y-0.5" to="/shop">
                    <span>کالکشن جدید را ببینید</span>
                    <Icon name="arrow_back" className="text-[18px] text-accent-terracotta-deep" />
                  </Link>
                </div>
              </div>
            </div>
          </section>
          {/* SECTION 5: ELEGANT CLOSING CTA */}
          <section className="w-full py-space-xl lg:py-space-2xl px-margin md:px-margin-tablet lg:px-margin-desktop max-w-7xl mx-auto">
            <div className="bg-surface-cream rounded-[2.25rem] p-space-xl md:p-space-2xl text-center flex flex-col items-center gap-space-md shadow-sm relative overflow-hidden">
              {/* Subtle Decorative Warm Radial */}
              <div className="absolute -top-16 right-1/2 translate-x-1/2 w-80 h-80 bg-accent-terracotta/10 rounded-full blur-3xl pointer-events-none"></div>
              <div className="w-12 h-12 rounded-full bg-badge-discount-bg text-accent-terracotta-deep flex items-center justify-center shadow-sm">
                <Icon name="favorite" className="text-[24px]" />
              </div>
              <div className="flex flex-col gap-space-2xs max-w-xl">
                <h2 className="font-headline-lg text-headline-lg text-text-espresso">دنیای فسقلی منتظر شماست</h2>
                <p className="font-body-md text-body-md text-text-cocoa">
                  هم‌اکنون جدیدترین کالکشن‌های پوشاک راحتی و مهمانی نوزاد و کودک را ورق بزنید.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-space-sm pt-space-2xs z-10">
                <Link className="inline-flex items-center gap-space-xs bg-accent-terracotta-deep hover:bg-primary text-on-primary font-label-md text-label-md px-8 py-3.5 rounded-full shadow-md hover:-translate-y-0.5 transition-all" to="/shop">
                  <span>مشاهده فروشگاه</span>
                  <Icon name="shopping_bag" className="text-[18px]" />
                </Link>
                <Link className="inline-flex items-center gap-space-xs bg-surface-ivory hover:bg-surface-sand text-text-espresso font-label-md text-label-md px-7 py-3.5 rounded-full shadow-sm hover:-translate-y-0.5 transition-all" to="/contact">
                  <span>تماس با ما</span>
                  <Icon name="support_agent" className="text-[18px] text-text-cocoa" />
                </Link>
              </div>
            </div>
          </section>
        </div>
      </main>
  )
}
