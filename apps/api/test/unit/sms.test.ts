import { Logger } from '@nestjs/common'
import { describe, expect, it } from 'vitest'
import type { Env } from '../../src/config/env.js'
import { createSmsProvider, NoSms, SandboxSms } from '../../src/sms/providers.js'
import { SmsError, type SmsProvider, SmsService } from '../../src/sms/sms.js'

Logger.overrideLogger(false) // hundreds of expected failures
const service = (steps: (() => Promise<{ messageId: string }>)[], pauseMs = 60_000) => {
  let calls = 0
  const provider: SmsProvider = { name: 'scripted', sendOtp: () => steps[Math.min(calls++, steps.length - 1)]!() }
  const s = new SmsService(provider); s.timing = { timeoutMs: 100, retryDelayMs: 1, pauseMs }
  return { send: () => s.sendOtp('+989120000000', '123456', 'req'), paused: () => s.pausedMs() > 0, calls: () => calls }
}
const ok = async () => ({ messageId: '1' }), fail = (k: 'TEMPORARY' | 'PERMANENT' | 'UNKNOWN') => async () => { throw new SmsError(k, 'X') }

describe('sending', () => {
  it.each([
    ['success', [ok], 'SENT', 1],
    ['temporary, then success', [fail('TEMPORARY'), ok], 'SENT', 2],
    ['temporary twice', [fail('TEMPORARY')], 'FAILED', 2],
    ['permanent: no second try', [fail('PERMANENT'), ok], 'FAILED', 1],
    ['unknown: never sent twice', [fail('UNKNOWN'), ok], 'UNKNOWN', 1],
    ['a bug in the adapter counts as unknown', [async () => { throw new TypeError('x') }, ok], 'UNKNOWN', 1],
    ['no answer in time counts as unknown', [() => new Promise<never>(() => undefined), ok], 'UNKNOWN', 1],
  ])('%s', async (_n, steps, result, calls) => { const s = service(steps as never); expect(await s.send()).toBe(result); expect(s.calls()).toBe(calls) })
})
describe('circuit breaker', () => {
  const times = async (n: number, f: () => Promise<unknown>) => { for (let i = 0; i < n; i++) await f() }
  it.each(['TEMPORARY', 'UNKNOWN'] as const)('five failures in a row (%s) pause the sending', async (k) => {
    const s = service([fail(k)]); await times(4, s.send); expect(s.paused()).toBe(false); await s.send(); expect(s.paused()).toBe(true)
  })
  it('a success in between starts the count again', async () => {
    let good = false
    const s = service([async () => (good ? ok() : fail('UNKNOWN')())]); await times(4, s.send); good = true; await s.send(); good = false; await times(4, s.send)
    expect(s.paused()).toBe(false)
  })
  it('refused numbers do not pause it: anybody could cause them', async () => { const s = service([fail('PERMANENT')]); await times(30, s.send); expect(s.paused()).toBe(false) })
  it('after the pause one failure pauses again, one success ends it', async () => {
    let good = false
    const s = service([async () => (good ? ok() : fail('UNKNOWN')())], 40); await times(5, s.send); expect(s.paused()).toBe(true)
    await new Promise((r) => setTimeout(r, 60)); expect(s.paused()).toBe(false); await s.send(); expect(s.paused()).toBe(true)
    await new Promise((r) => setTimeout(r, 60)); good = true; await s.send(); good = false; await times(4, s.send); expect(s.paused()).toBe(false)
  })
})
describe('the test after a pause', () => {
  it('is one message; the others get their answer at once and do not reach the provider', async () => {
    const s = service([fail('UNKNOWN')], 40); for (let i = 0; i < 5; i++) await s.send()
    await new Promise((r) => setTimeout(r, 60))
    expect((await Promise.all(Array.from({ length: 20 }, s.send))).sort()).toEqual([...Array(19).fill('NOT_TRIED'), 'UNKNOWN'])
    expect(s.calls()).toBe(6)
  })
  it('with a refused number as its answer lets the next message be the test', async () => {
    const s = service([...Array(5).fill(fail('UNKNOWN')), fail('PERMANENT'), ok], 40); for (let i = 0; i < 5; i++) await s.send()
    await new Promise((r) => setTimeout(r, 60)); await s.send(); expect(s.paused()).toBe(false); expect(await s.send()).toBe('SENT')
  })
})
describe('test provider', () => {
  it('cannot be created in production', () => expect(() => new SandboxSms({ NODE_ENV: 'production' } as Env)).toThrow(/production/))
  it('nor when only the process says production', () => { const old = process.env.NODE_ENV; process.env.NODE_ENV = 'production'; try { expect(() => new SandboxSms({ NODE_ENV: 'test' } as Env)).toThrow(/production/) } finally { process.env.NODE_ENV = old } })
  it('the default provider sends nothing and says so', async () => { const p = createSmsProvider({ SMS_PROVIDER: 'none' } as Env); expect(p).toBeInstanceOf(NoSms); await expect((p as NoSms).sendOtp()).rejects.toMatchObject({ kind: 'PERMANENT' }) })
})
