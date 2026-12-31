import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { asApp, asMigrator } from '../helpers/app.js'
import { age, type Client, type Person, World } from '../helpers/auth.js'

let w: World, owner: Person, me: Client
const P = '/admin/shop-texts', NOTHING = { announcement: null, heroBadge: null, heroText: null, benefits: [], services: [], productNote: null, footerAbout: null, phone: null, phoneHours: null, email: null, instagram: null, telegram: null, shippingTerms: null, returnTerms: null, seoTitle: null, seoDescription: null, faqs: [], banners: [] }
const point = { icon: 'exchange', title: 'تعویض', text: 'سه روز پس از تحویل' }
const forget = () => asMigrator((c) => c.query(`DELETE FROM store_settings WHERE key = 'shop.texts'`))
const version = async () => (await me.get(P)).body.version as number
beforeAll(async () => { w = await World.start(); owner = await w.staff('owner'); me = owner.client; await forget() }, 60_000)
afterAll(async () => { await forget(); await w.app.close() })

describe('texts of the shop (docs/modules/shop-texts.md)', () => {
  it('a new shop claims nothing', async () => {
    const r = await w.shop().get('/shop-texts')
    expect([r.status, r.body]).toEqual([200, NOTHING]); expect(r.headers['cache-control']).toBe('public, max-age=60')
    expect((await me.get(P)).body).toEqual({ ...NOTHING, version: 0 })
  })
  it('of twenty first saves at one moment one wins', async () => {
    const all = await Promise.all(Array.from({ length: 20 }, (_, i) => me.put(P, { ...NOTHING, announcement: `نوبت ${i}`, version: 0 })))
    expect(all.map((r) => r.status).sort()).toEqual([200, ...Array<number>(19).fill(409)]); expect(all.find((r) => r.status === 409)!.body.code).toBe('VERSION_CONFLICT')
    expect((await w.shop().get('/shop-texts')).body.announcement).toBe(all.find((r) => r.status === 200)!.body.announcement)
  })
  it('of twenty later saves one wins, and only that one is in the audit trail', async () => {
    const v = await version(), trail = () => asApp(async (c) => (await c.query(`SELECT before, after FROM audit_logs WHERE staff_id = $1 AND action = 'settings.shop_texts.update' ORDER BY id`, [owner.id])).rows), n = (await trail()).length
    const all = await Promise.all(Array.from({ length: 20 }, (_, i) => me.put(P, { ...NOTHING, heroText: `متن ${i}`, version: v }))), won = all.filter((r) => r.status === 200)
    expect(won).toHaveLength(1); expect(won[0]!.body.version).toBe(v + 1)
    const now = await trail(); expect(now).toHaveLength(n + 1); expect([now.at(-1).before.announcement, now.at(-1).after.heroText]).toEqual([expect.stringContaining('نوبت'), won[0]!.body.heroText])
  })
  it('everybody reads what is recorded, tidied, without version and person; an empty box empties', async () => {
    const saved = await me.put(P, { ...NOTHING, announcement: '  ارسال  تا كرج ', heroBadge: '', benefits: [point], version: await version() })
    expect(saved.status, saved.text).toBe(200)
    expect((await w.shop().get('/shop-texts')).body).toEqual({ ...NOTHING, announcement: 'ارسال تا کرج', benefits: [point] })
    expect((await asApp(async (c) => (await c.query(`SELECT updated_by FROM store_settings WHERE key = 'shop.texts'`)).rows))[0].updated_by).toBe(owner.id)
    expect((await me.put(P, { benefits: [], services: [], version: saved.body.version })).status).toBe(200)
    expect((await w.shop().get('/shop-texts')).body).toEqual(NOTHING)
  })
  it('after ten minutes the page still opens, for its texts are public, but a change needs a proof of identity', async () => {
    const p = await w.staff('owner'); await age('staff_sessions', 'mfa_verified_at', p.id, '11 minutes')
    const r = await p.client.get(P); expect(r.status).toBe(200)
    expect((await p.client.put(P, { ...NOTHING, announcement: 'بی‌تأیید', version: r.body.version })).body.code).toBe('REAUTH_REQUIRED')
    expect((await w.shop().get('/shop-texts')).body).toEqual(NOTHING)
  })
  it('wrong input changes nothing', async () => {
    const v = await version()
    for (const [bad, field] of [[{ announcement: 'ا'.repeat(121) }, 'announcement'], [{ benefits: Array(5).fill(point) }, 'benefits'], [{ benefits: null }, 'benefits'], [{ services: [[]] }, 'services'], [{ services: [[point, point]] }, 'services'], [{ version: 2 ** 31 }, 'version'], [{ services: [{ ...point, icon: 'star' }] }, 'services'], [{ services: [{ ...point, text: '' }] }, 'services'], [{ benefits: ['x'] }, 'benefits'], [{ rating: 5 }, 'rating'], [{ footerAbout: { a: 1 } }, 'footerAbout'], [{ version: -1 }, 'version'], [{ phone: 'javascript:1' }, 'phone'], [{ email: 'a' }, 'email'], [{ instagram: 'a/../b' }, 'instagram']] as [object, string][]) {
      const r = await me.put(P, { ...NOTHING, version: v, ...bad }); expect(r.status, `${field}: ${r.text}`).toBe(422); expect(JSON.stringify(r.body.errors)).toContain(field)
    }
    expect(await version()).toBe(v)
  })
})
