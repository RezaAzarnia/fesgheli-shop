import { describe, expect, it } from 'vitest'
import { redact, redactText } from '../../src/common/redact.js'

describe('redaction', () => {
  it.each([
    ['sent to 09123456789', 'sent to [phone]'],
    ['sent to +989123456789', 'sent to [phone]'],
    ['ارسال به ۰۹۱۲۳۴۵۶۷۸۹', 'ارسال به [phone]'],
    ['card 6219-8612-3456-4915', 'card [card]'],
    ['card 6219861234564915', 'card [card]'],
    ['at postgresql://u:pw@h/d', 'at postgresql://[redacted]@h/d'],
    ['redis://:pw@h', 'redis://[redacted]@h'],
    ['Bearer abc.def', 'Bearer [redacted]'],
    ['order FES-100286', 'order FES-100286'],
  ])('%s', (input, output) => expect(redactText(input)).toBe(output))

  it('hides secrets and personal data by key, at any depth', () => {
    const out = JSON.stringify(redact({ user: { password: 'a', otpCode: 'b', phone: 'c', deep: [{ refreshToken: 'd', apiKey: 'e', cardNumber: 'f', postal_code: 'g' }] }, code: 'h', sku: 'keep' }))
    expect(out).toContain('keep')
    for (const v of 'abcdefgh') expect(out).not.toContain(`"${v}"`)
  })
  it('cleans errors and their causes', () => {
    const out = JSON.stringify(redact(new Error('x 09123456789', { cause: new Error('redis://:pw@h') })))
    expect(out).not.toMatch(/0912|:pw@/)
  })
  it('survives circular objects', () => { const a: Record<string, unknown> = {}; a['a'] = a; expect(() => JSON.stringify(redact(a))).not.toThrow() })
})
