import { Logger } from '@nestjs/common'
import { afterEach, expect, it, vi } from 'vitest'
import { OtpService } from '../../src/auth/otp.service.js'

/** A Redis that takes the request and then stops answering: the counters cannot be given back. */
function service(sent: 'FAILED' | 'NOT_TRIED') {
  const down = () => Promise.reject(new Error('connection to 09123456789 lost'))
  const client = { eval: vi.fn().mockResolvedValueOnce([0, 0, 1]).mockImplementation(down), del: vi.fn(down), pttl: vi.fn(down) }
  const sms = { pausedMs: () => 0, sendOtp: () => Promise.resolve(sent) }
  const env = { AUTH_SECRET: '0123456789abcdef'.repeat(4), SMS_DAILY_LIMIT: 2_000, OTP_PUZZLE_BITS: 16 }
  return new OtpService({ client } as never, sms as never, {} as never, {} as never, env as never)
}
afterEach(() => vi.restoreAllMocks())

it.each([['FAILED', 2], ['NOT_TRIED', 1]] as const)('a message that was not sent (%s): the customer gets the ordinary answer, and lost counters are in the log', async (sent, lines) => {
  const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
  await expect(service(sent).request('+989123456789', false, { requestId: 'req_x', ip: '192.0.2.1', userAgent: null })).rejects.toMatchObject({ code: 'SMS_UNAVAILABLE' })
  expect(warn.mock.calls.filter(([, text]) => /may not have been given back/.test(String(text)))).toHaveLength(lines)
})
