/* Invented figures for the three admin designs. Products, prices and photos are the storefront's demo catalogue; everything else is made here from one
   seed, so sums always agree: the sales chart, the cards, the best sellers and the order list are views of the same orders. Money in toman. */
window.DEMO = (() => {
  let s = 20261227; const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648), pick = (l) => l[Math.floor(rnd() * l.length)], int = (a, b) => a + Math.floor(rnd() * (b - a + 1))
  const IMG = '../../../front/public'
  const cat = (p) => [['romper|sleepsuit', 'سرهمی و رامپر'], ['bodysuit', 'بادی و زیردکمه'], ['dress|pinafore', 'پیراهن و سارافون'], ['cardigan|vest', 'بافت و ژاکت'], ['set', 'ست لباس'], ['blanket|swaddle', 'پتو و قنداق'], ['sleeping', 'لباس خواب'], ['dungaree|pants', 'شلوار و لگ']].find(([k]) => new RegExp(k).test(p.slug))?.[1] ?? 'اکسسوری'
  const code = { 'کاراملی': 'CAR', 'کرم شیری': 'CRM', 'شیری عاجی': 'MLK', 'تراکوتا': 'TER', 'ماسه گرم': 'SND' }
  const products = window.PRODUCTS.map((p, i) => {
    const cost = Math.round(p.price * (0.48 + rnd() * 0.14) / 1000) * 1000, low = i % 7 === 3, out = i % 11 === 5
    const variants = p.colors.flatMap((c) => p.sizeOptions.map((size, k) => ({ color: c.name, swatch: c.swatch, size, sku: `FES-${101 + i}-${code[c.name] ?? 'CLR'}-${k + 1}`, price: p.price, cost, stock: out ? 0 : low ? int(0, 2) : int(3, 18), reserved: 0 })))
    return { ...p, id: 101 + i, image: IMG + p.image, category: cat(p), gender: pick(['دخترانه', 'پسرانه', 'یونی‌سکس']), brand: null, status: i % 9 === 8 ? 'draft' : i % 17 === 16 ? 'archived' : 'published', cost, variants, stock: variants.reduce((a, v) => a + v.stock, 0), sold: 0, views: int(120, 2400) }
  })
  const live = products.filter((p) => p.status === 'published')
  const first = ['مریم', 'سارا', 'نگار', 'الهام', 'زهرا', 'علی', 'فاطمه', 'رضا', 'نیلوفر', 'مهسا', 'حسین', 'پریسا', 'لیلا', 'امیر'], last = ['کاظمی', 'احمدی', 'رضایی', 'موسوی', 'کریمی', 'نوری', 'جعفری', 'صادقی', 'حیدری', 'اکبری', 'قاسمی']
  const people = Array.from({ length: 154 }, (_, i) => `${first[i % 14]} ${last[(i * 3 + Math.floor(i / 14)) % 11]}`).filter((n, i, l) => l.indexOf(n) === i)
  const cities = ['تهران', 'اصفهان', 'شیراز', 'مشهد', 'کرج', 'تبریز', 'رشت', 'اهواز', 'یزد', 'قم']
  const STATUS = { new: 'در انتظار پردازش', packing: 'در حال بسته‌بندی', ready: 'آماده ارسال', shipped: 'ارسال‌شده', delivered: 'تحویل‌شده', cancelled: 'لغوشده' }
  // 60 days that end today, 6 Dey 1405. Azar has 30 days, Aban 30.
  const day = (back) => { let d = 6 - back, m = 10; while (d < 1) { m--; d += 30 } return { day: d, month: m, label: `${d} ${{ 10: 'دی', 9: 'آذر', 8: 'آبان' }[m]}` } }
  const orders = []; let no = 10240
  for (let back = 59; back >= 0; back--) {
    const n = back === 0 ? 9 : Math.max(4, Math.round(8 + (59 - back) / 12 + Math.sin(back * 0.9) * 3 + int(-1, 2)))
    for (let k = 0; k < n; k++) {
      const items = Array.from({ length: pick([1, 1, 1, 2, 2, 3]) }, () => { const p = pick(live), v = pick(p.variants); return { id: p.id, name: p.name, image: p.image, color: v.color, size: v.size, sku: v.sku, qty: rnd() < 0.12 ? 2 : 1, price: p.price, cost: p.cost } })
      const status = back === 0 ? (k < 5 ? 'new' : k < 7 ? 'packing' : 'ready') : back === 1 ? pick(['packing', 'ready', 'ready', 'shipped']) : back < 5 ? pick(['shipped', 'shipped', 'delivered']) : rnd() < 0.04 ? 'cancelled' : 'delivered'
      const goods = items.reduce((a, i) => a + i.price * i.qty, 0), shipping = goods >= 1000000 ? 0 : 65000, c = pick(people)
      orders.push({ no: no++, back, ...day(back), time: `${String(9 + Math.floor(k * 12 / n)).padStart(2, '0')}:${String(int(0, 59)).padStart(2, '0')}`, customer: c, city: cities[people.indexOf(c) % cities.length], items, goods, shipping, total: goods + shipping, status, statusLabel: STATUS[status], pay: pick(['درگاه', 'درگاه', 'درگاه', 'کارت‌به‌کارت']) })
      if (status !== 'cancelled') for (const i of items) products.find((p) => p.id === i.id).sold += i.qty
    }
  }
  orders.reverse()
  const paid = orders.filter((o) => o.status !== 'cancelled'), sum = (l, f) => l.reduce((a, x) => a + f(x), 0), cogs = (o) => sum(o.items, (i) => i.cost * i.qty)
  const daily = Array.from({ length: 60 }, (_, i) => { const back = 59 - i, l = paid.filter((o) => o.back === back), revenue = sum(l, (o) => o.total); return { ...day(back), back, orders: l.length, revenue, cost: sum(l, cogs), expense: 180000 + (back * 37 % 9) * 45000 } })
  const range = (from, to) => { const l = paid.filter((o) => o.back >= from && o.back <= to), d = daily.filter((x) => x.back >= from && x.back <= to), revenue = sum(l, (o) => o.total), cost = sum(l, cogs), expense = sum(d, (x) => x.expense); return { orders: l.length, customers: new Set(l.map((o) => o.customer)).size, revenue, cost, expense, profit: revenue - cost - expense, margin: revenue ? (revenue - cost - expense) / revenue : 0, average: l.length ? Math.round(revenue / l.length) : 0 } }
  const ago = ['۵ دقیقه پیش', '۲۲ دقیقه پیش', '۱ ساعت پیش', '۳ ساعت پیش', 'دیروز']
  const low = products.filter((p) => p.status === 'published' && p.stock > 0 && p.stock <= 8), out = products.filter((p) => p.status === 'published' && p.stock === 0)
  const byCategory = Object.values(paid.filter((o) => o.back < 30).reduce((m, o) => { for (const i of o.items) { const c = products.find((p) => p.id === i.id).category; (m[c] ??= { name: c, revenue: 0, qty: 0 }).revenue += i.price * i.qty; m[c].qty += i.qty } return m }, {})).sort((a, b) => b.revenue - a.revenue)
  return {
    note: 'داده‌ی نمایشی', today: '۶ دی ۱۴۰۵', STATUS, products, orders, daily, byCategory, low, out,
    best: [...live].sort((a, b) => b.sold - a.sold), range,           // range(0, 0) today, range(1, 1) yesterday, range(0, 5) this month, range(6, 35) all of Azar, range(0, 29) thirty days
    queue: { new: orders.filter((o) => o.status === 'new').length, packing: orders.filter((o) => o.status === 'packing').length, ready: orders.filter((o) => o.status === 'ready').length },
    customers: people.map((name, i) => { const l = paid.filter((o) => o.customer === name); return { name, city: cities[i % cities.length], phone: `0912•••${String(1000 + i * 137).slice(-4)}`, orders: l.length, spent: sum(l, (o) => o.total), last: l[0]?.label ?? '' } }).filter((c) => c.orders).sort((a, b) => b.spent - a.spent),
    alerts: [{ kind: 'stock', text: `${out.length} کالای منتشرشده موجودی ندارد`, at: ago[0] }, { kind: 'order', text: 'یک سفارش بیش از ۳ ساعت در انتظار است', at: ago[2] }, { kind: 'return', text: 'درخواست مرجوعی تازه برای سفارش ۱۰۶۰۲', at: ago[3] }, { kind: 'import', text: 'ورود اکسل تمام شد؛ ۳ سطر خطا دارد', at: ago[4] }],
    categories: [['سرهمی و رامپر', ['سرهمی', 'رامپر', 'بیلر']], ['بادی و زیردکمه', ['آستین‌بلند', 'آستین‌کوتاه', 'رکابی']], ['بلوز و تی‌شرت', ['بلوز', 'تی‌شرت']], ['پیراهن و سارافون', ['پیراهن', 'سارافون']], ['شلوار و لگ', ['شلوار', 'لگ', 'شلوارک']], ['بافت و ژاکت', ['ژاکت', 'پلیور', 'جلیقه']], ['لباس بیرون', ['کاپشن', 'پالتو', 'بارانی']], ['لباس خواب', []], ['ست لباس', ['ست بیمارستانی', 'ست چندتکه']], ['پتو و قنداق', ['پتو', 'قنداق']], ['اکسسوری', ['کلاه و هدبند', 'پاپوش و جوراب', 'پیش‌بند']]].map(([name, children]) => ({ name, children, count: products.filter((p) => p.category === name).length })),
    sizeSystems: [{ name: 'سنی', kind: 'سن', sizes: ['۰ تا ۳ ماه', '۳ تا ۶ ماه', '۶ تا ۹ ماه', '۶ تا ۱۲ ماه', '۹ تا ۱۲ ماه', '۱۲ تا ۱۸ ماه', '۱۸ تا ۲۴ ماه', '۲ تا ۳ سال'] }, { name: 'عددی', kind: 'عدد', sizes: ['۳۰', '۳۵', '۴۰', '۴۵', '۵۰'] }, { name: 'آزاد', kind: 'آزاد', sizes: ['تک‌سایز', '۸۰×۱۰۰ سانتی‌متر'] }],
    colors: [['کرم شیری', '#FAF5EC', 'کرم و شیری'], ['کرم استخوانی', '#EFE4D3', 'کرم و شیری'], ['شیری عاجی', '#F7F1E6', 'کرم و شیری'], ['نخودی ملایم', '#E5D7C3', 'بژ و نخودی'], ['ماسه گرم', '#E8D9C4', 'بژ و نخودی'], ['بژ لاته', '#F1E7DC', 'بژ و نخودی'], ['صورتی کالباسی خاکی', '#DEC4BC', 'صورتی'], ['صورتی ملایم', '#F0D3CF', 'صورتی'], ['کاراملی', '#C8946A', 'قهوه‌ای'], ['عسلی', '#C9945F', 'قهوه‌ای'], ['فندقی', '#B48A68', 'قهوه‌ای'], ['تراکوتا', '#AE6047', 'آجری'], ['سبز مریم‌گلی', '#A9B79A', 'سبز'], ['زیتونی', '#6E7B4B', 'سبز']].map(([name, hex, family]) => ({ name, hex, family })),
    attributes: { 'پارچه': ['پنبه', 'وافل', 'کتان و لنین', 'پشم مرینوس', 'موسلین'], 'فصل': ['بهار و تابستان', 'پاییز و زمستان', 'چهارفصل'], 'مناسبت': [] },
    collections: [{ name: 'دخترانه', auto: true, rule: 'جنسیت: دخترانه یا یونی‌سکس' }, { name: 'پسرانه', auto: true, rule: 'جنسیت: پسرانه یا یونی‌سکس' }, { name: 'زمستان نوزاد', auto: true, rule: 'سن ۰ تا ۱۲ ماه، فصل پاییز و زمستان' }, { name: 'کالکشن نوزادی', auto: false, rule: 'انتخاب دستی' }],
    staff: [['مالک فروشگاه', 'مالک'], ['مسئول انبار', 'انبار'], ['مسئول محصولات', 'محصولات'], ['پشتیبان', 'پشتیبانی'], ['حسابدار', 'مالی']].map(([name, role]) => ({ name, role })),
    fa: (n) => Number(n).toLocaleString('fa-IR'), faDigits: (t) => String(t).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]),
  }
})()
