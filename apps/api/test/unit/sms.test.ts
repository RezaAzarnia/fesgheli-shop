import { describe, expect, it } from 'vitest'
import type { Env } from '../../src/config/env.js'
import { createSmsProvider, NoSms, SandboxSms } from '../../src/sms/providers.js'
import { SmsError, type SmsProvider, SmsService } from '../../src/sms/sms.js'

const service = (steps: (() => Promise<{ messageId: string }>)[]) => {
  let calls = 0
  const provider: SmsProvider = { name: 'scripted', sendOtp: () => steps[Math.min(calls++, steps.length - 1)]!() }
  const s = new SmsService(provider); s.timing = { timeoutMs: 100, retryDelayMs: 1 }
  return { send: () => s.sendOtp('+989120000000', '123456', 'req'), calls: () => calls }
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
describe('test provider', () => {
  it('cannot be created in production', () => expect(() => new SandboxSms({ NODE_ENV: 'production' } as Env)).toThrow(/production/))
  it('nor when only the process says production', () => { const old = process.env.NODE_ENV; process.env.NODE_ENV = 'production'; try { expect(() => new SandboxSms({ NODE_ENV: 'test' } as Env)).toThrow(/production/) } finally { process.env.NODE_ENV = old } })
  it('the default provider sends nothing and says so', async () => { const p = createSmsProvider({ SMS_PROVIDER: 'none' } as Env); expect(p).toBeInstanceOf(NoSms); await expect((p as NoSms).sendOtp()).rejects.toMatchObject({ kind: 'PERMANENT' }) })
})
