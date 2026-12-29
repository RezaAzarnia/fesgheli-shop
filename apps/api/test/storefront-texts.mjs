// Records texts of the shop in the TEST database, for front/e2e/texts.cjs. The way of the panel has its own tests: test/auth/shop-texts.test.ts.
import pg from 'pg'

if (process.env.NODE_ENV !== 'test' || !new URL(process.env.DATABASE_URL ?? 'x:').pathname.endsWith('_test')) throw new Error('only for the test database')
const point = (icon, n) => ({ icon, title: `عنوان ${n}`, text: `شرح آزمایشی ${n}` })
const value = {
  announcement: 'خبر آزمایشی <b class="injected">بالا</b>', heroBadge: 'برچسب آزمایشی', heroText: 'جمله آغاز صفحه', productNote: 'متن زیر دکمه خرید', footerAbout: 'درباره فروشگاه آزمایشی',
  phone: '۰۲۱-۰۰۰۰۰۰۰۰', phoneHours: 'ساعت آزمایشی', email: 'shop@example.test', instagram: 'example.shop', benefits: [point('leaf', 1), point('exchange', 2), point('gift', 3)], services: [point('delivery', 4), point('support', 5)],
}
const db = new pg.Client({ connectionString: process.env.DATABASE_URL }); await db.connect()
try { await db.query(`INSERT INTO store_settings (key, value) VALUES ('shop.texts', $1)`, [JSON.stringify(value)]) } finally { await db.end() }
