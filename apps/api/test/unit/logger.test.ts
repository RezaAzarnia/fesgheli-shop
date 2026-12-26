import { describe, expect, it } from 'vitest'
import { cleanLogger, pathOf } from '../../src/common/logger.js'
import type { Env } from '../../src/config/env.js'
import { capture } from '../helpers/app.js'

const env = { NODE_ENV: 'test', LOG_LEVEL: 'info' } as Env
type Log = ReturnType<typeof cleanLogger>

describe('every way into a log line is cleaned', () => {
  it.each<[string, (l: Log) => void]>([
    ['a text with a placeholder', (l) => l.info('your code %s', '123456')],
    ['a number for a placeholder', (l) => l.info('to %d', 989123456789)],
    ['fields, then a text with a placeholder', (l) => l.info({ a: 1 }, 'your code %s to %s', '123456', '09123456789')],
    ['an object for a placeholder', (l) => l.info('sent %j', { token: 'SECRETVALUE' })],
    ['fields of a child', (l) => l.child({ phone: '09123456789', token: 'SECRETVALUE' }).info('x')],
    ['fields of a child of a child', (l) => l.child({ a: 1 }).child({ note: 'to 09123456789' }).info('x')],
    ['fields set later', (l) => { const c = l.child({}); c.setBindings({ phone: '09123456789', token: 'SECRETVALUE' }); c.info('x') }],
    ['an object in place of the text', (l) => l.info({ a: 1 }, { address: 'SECRETVALUE', nationalId: '0012345678' } as never)],
    ['something like an error', (l) => l.error({ err: { message: 'to 09123456789' } })],
    ['an error alone', (l) => l.error(new Error('to 09123456789'))],
    ['an error in a field', (l) => l.error({ err: new Error('to 09123456789') })],
  ])('%s', (_name, use) => {
    const out = capture()
    const log = cleanLogger(env, out.stream)
    use(log)
    const line = JSON.parse(out.text()) as { service: string }
    expect(line.service).toBe('fesgheli-api')
    expect(out.text()).not.toMatch(/123456|SECRETVALUE/)
  })
  it('drops the undefined that Nest adds, and keeps SQLSTATE codes', () => {
    const out = capture()
    const log = cleanLogger(env, out.stream)
    log.error({ context: 'x' }, 'plain message', undefined)
    log.error(Object.assign(new Error('x'), { code: '23505' }))
    const [a, b] = out.text().trim().split('\n').map((l) => JSON.parse(l) as { msg: string; err: object })
    expect(a!.msg).toBe('plain message')
    expect(b!.err).toMatchObject({ code: '23505' })
  })
  it('keeps the text readable', () => {
    const out = capture()
    cleanLogger(env, out.stream).child({ job: 'j1' }).info({ n: 2 }, 'done %s of %d, 100%', 'part', 3)
    expect(JSON.parse(out.text())).toMatchObject({ level: 'info', job: 'j1', n: 2, msg: 'done part of 3, 100%' })
  })
  it.each(['/x/0912%20345%206789', '/x/%DB%B0%DB%B9%DB%B1%DB%B2%DB%B3%DB%B4%DB%B5%DB%B6%DB%B7%DB%B8%DB%B9', '/x/%2530%2539123456789', '/x/%FF09123456789', '/x/%zz09123456789', `/${'a'.repeat(292)}/09123456789`])('hides the phone number in the path %s', (url) => {
    expect(pathOf({ url })).not.toMatch(/912|\u06f9/)
    expect(pathOf({ url }).length).toBeLessThanOrEqual(300)
  })
})
