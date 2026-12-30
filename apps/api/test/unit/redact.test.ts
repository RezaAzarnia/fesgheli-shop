import { randomUUID } from 'node:crypto'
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
    ['to a@b.c.d.e.f.g.example', 'to [email]'], ['to ali@فروشگاه.ایران now', 'to [email] now'], ['علی@example.com', '[email]'], ['a@xn--mgba3a4f16a.xn--mgba3a4f16a', '[email]'],
    ['call 02188776655', 'call [phone]'], ['call ۰۲۱-۸۸۷۷ ۶۶۵۵', 'call [phone]'], ['+98 21 8877 6655', '[phone]'], ['0912*3456789', '[phone]'],
    ['code sent to 0912 345 6789', 'code sent to [phone]'], ['otp for 0912345678 9', 'otp for [phone]'], ['otp for 9123 456789', 'otp for [phone]'], ['otp 944269 0912 345 6789', 'otp [code] [phone]'], ['code 123456-021 8877 6655', 'code [code]-[phone]'], ['otp 123456 021 8877 6655', 'otp [code] [phone]'], ['code sent to 0098912345 6789', 'code sent to [phone]'], ['code 123456 for 09123456789', 'code [code] for [phone]'], ['کد به ۰۹۱۲ ۳۴۵ ۶۷۸۹ رفت', 'کد به [phone] رفت'],
    ['code=1234567890', 'code=[code]'], ['ratio 0.2188776655', 'ratio 0.2188776655'],
    ['021/8877/6655', '[phone]'], ['tel-02188776655', 'tel-[phone]'], ['+98 (21) 88776655', '[phone]'], ['(021) 8877.6655', '([phone]'], ['021 (8877) 6655', '[phone]'],
    ['2026-07-26 1234567', '2026-07-26 1234567'], ['05/01/2026 123', '05/01/2026 123'], ['05.01.2026 1234', '05.01.2026 1234'],
  ])('%s', (input, output) => expect(redactText(input)).toBe(output))

  const forms = ['09123456789', '989123456789', '+989123456789', '00989123456789', '9123456789', '0912 345 6789', '0912-345-6789', '+98 912 345 6789', '+98 (0) 912 345 67 89', '0912_345_6789', '0912,345,6789', 'phone_9123456789', '9123456789 irregular', '0912/345/6789', '0912\u2011345\u20136789', '0912\u200d3456789', '0912     345 6789', '98-912-345-6789', '(0912) 345.6789', '\u200e+98\u00a0912\u200c3456789']
  const persian = (s: string) => s.replace(/\d/g, (d) => String.fromCharCode(0x06f0 + Number(d)))
  const arabic = (s: string) => s.replace(/\d/g, (d) => String.fromCharCode(0x0660 + Number(d)))
  it.each(forms.flatMap((f) => [f, persian(f), arabic(f)]))('hides the phone number %s wherever it stands', (phone) => {
    for (const around of [(p: string) => p, (p: string) => `to ${p}, retry`, (p: string) => `{"receptor":"${p}"}`, (p: string) => `?to=${p}&x=1`, (p: string) => `Key (phone)=(${p}) already exists`, (p: string) => `به ${p} ارسال شد`]) {
      const out = redactText(around(phone))
      expect(out).toContain('[phone]')
      expect(out).not.toMatch(/\d{3}/)
    }
  })
  it('hides where a parcel goes', () => {
    const out = JSON.stringify(redact({ recipient: 'مریم کریمی', street: 'خیابان بهار', courierNote: 'زنگ دوم', shipTo: { city: 'یزد' }, ship_to: 'x-secret', lat: 35.6892, lng: 51.389, postalCode: '1234567890', latency: 12, province: 'یزد' }))
    for (const s of ['مریم', 'بهار', 'زنگ', 'x-secret', '35.6', '51.3', '1234567890']) expect(out).not.toContain(s)
    expect(out).toContain('"latency":12')
  })
  it('hides a phone number that is a number, a key, or inside a list', () => {
    expect(JSON.stringify(redact({ to: 989123456789, big: 989123456789n, list: ['09123456789'], '09123456789': 1 }))).not.toMatch(/912/)
  })
  it.each(['req_a1B2c3D4e5F6', '3f0c2a52-6b1e-4d1c-9a51-0f5b7a3f8f11', '2026-12-26T14:01:01.161Z', '1766757661161', '149000000', 'FES-100286', 'P2002', '127.0.0.1:5434', 'tokens are fine', 'exit code 1', '9500000000 rial', 'ratio 0.9123456789', '1766757661161123', 'statusCode 50000', 'barcode 12345678', 'error code 23505', '5434 is the port', '2026-12-26 66471699-0403-4325-98a7-123456789012', 'job_66471699-0403-4325-98a7-123456789012', 'http://127.0.0.1:3102/@vite/client', '9120000000 ریال', '66471699-0403-4325-98a7-123456789012', 'code 66471699-0403-4325-98a7-123456789012', '9123456789012345678901234567890123456789', 'at Object.<anonymous> (D:\\app\\src\\main.ts:12:34)'])('leaves %s readable', (text) => expect(redactText(text)).toBe(text))
  it.each([
    String.raw`{\"password\":\"SECRETVALUE\"}`, String.raw`"password":"ab\"SECRETVALUE"`, String.raw`{\"password\":\"ab\\\"SECRETVALUE\"}`, 'password=a,SECRETVALUE', 'password=a"SECRETVALUE', 'password="SECRETVALUE',
    'DB_PASS=SECRETVALUE', 'private_key=SECRETVALUE', 'passphrase: SECRETVALUE', 'session=SECRETVALUE', 'password=&SECRETVALUE', 'postgres://u:p/SECRETVALUE@h', 'token=66471699-SECRETVALUE',
    'password=SECRETVALUE', '"password":"SECRETVALUE"', "pwd: 'SECRETVALUE'", 'access_token=SECRETVALUE&x=1', 'refreshToken: SECRETVALUE', '{"refresh_token": "SECRETVALUE"}', 'client_secret=SECRETVALUE', 'x-api-key: SECRETVALUE',
    'Cookie: sid=SECRETVALUE; other=SECRETVALUE', 'Set-Cookie: sid=SECRETVALUE; HttpOnly', 'Authorization: Basic SECRETVALUE', 'authorization: SECRETVALUE', 'X-CSRF-Token: SECRETVALUE', 'sent Bearer SECRETVALUE',
    `failed for ${'SECRETVALUE'.padEnd(43, 'x')}`, 'eyJhbGciOi.SECRETVALUE.sig', 'SECRETVALUE@example.com',
  ])('hides the secret in %s', (text) => expect(redactText(text)).not.toContain('SECRETVALUE'))
  it.each(['verificationCode: 123456', 'smsCode=123456', '123456 is your code', '123456 کد ورود شماست', 'code 123456', 'your code is: 123456', 'OTP=123456', 'otp 123456 was wrong', 'کد ورود شما: ۱۲۳۴۵۶', 'کد ۱۲۳۴۵۶', 'رمز یک‌بارمصرف ١٢٣٤٥٦'])('hides the one-time code in %s', (text) => expect(redactText(text)).not.toContain('123456'))
  it('stays fast on hostile text', () => {
    for (const s of ['a-', 'a.', '9 ', '0(', 'token', 'a@', '09-', '+98', 'eyJ-', 'eyJ.', 'code ', 'http://a:', 'x://', 'Bearer ', 'cookie', 'کد ', 'password="', 'password="\\', 'password=\\"', 'password=\\', '\\', 'ab12-', 'code', '1234 ', '12345678 is ', 'password=&', 'pass-', 'x://a:1/', '0,', 'abcdef01-', 'cost', 'cost ', '(cost', '(', 'cost_a', '(cost)=(']) { const t = Date.now(); redactText(s.repeat(20_000)); expect(Date.now() - t).toBeLessThan(1_000) }
  })
  it('hides secrets and personal data by key, at any depth', () => {
    const out = JSON.stringify(redact({ user: { password: 'a', otpCode: 'b', phone: 'c', deep: [{ refreshToken: 'd', apiKey: 'e', cardNumber: 'f', postal_code: 'g' }] }, code: 'h', sku: 'keep' }))
    expect(out).toContain('keep')
    for (const v of 'abcdefgh') expect(out).not.toContain(`"${v}"`)
  })
  it('cleans errors and their causes', () => {
    const out = JSON.stringify(redact(new Error('x 09123456789', { cause: new Error('redis://:pw@h') })))
    expect(out).not.toMatch(/0912|:pw@/)
  })
  it('never damages a random id', () => {
    for (let i = 0; i < 100_000; i++) { const line = `2026-12-26 1234 ${randomUUID()}`; if (redactText(line) !== line) expect(redactText(line)).toBe(line) }
  })
  it('keeps error codes, but not one-time codes', () => {
    expect(redact({ code: 'ECONNREFUSED', discarded: 2, ipAddress: '10.0.0.1' })).toEqual({ code: 'ECONNREFUSED', discarded: 2, ipAddress: '10.0.0.1' })
    expect(redact({ code: '۱۲۳۴۵۶' })).toEqual({ code: '[redacted]' })
    expect(redact({ code: 123456, smsCode: '123456', verification_code: '۱۲۳۴۵۶', loginCode: 'ABCDEF' })).toEqual({ code: '[redacted]', smsCode: '[redacted]', verification_code: '[redacted]', loginCode: '[redacted]' })
    expect(redact({ statusCode: 500, totalRial: 9120000000, price: 9120000000 })).toEqual({ statusCode: 500, totalRial: 9120000000, price: 9120000000 })
    expect(redact(Object.assign(new Error('x'), { code: 'P2002' }))).toMatchObject({ code: 'P2002' })
    expect(redact(Object.assign(new Error('x'), { code: '123456' }))).not.toHaveProperty('code')
  })
  it('accepts errors with odd fields and keeps every part of a combined error', () => {
    expect(redact(Object.assign(new Error('x'), { message: { a: 1 } }))).toMatchObject({ message: '[object Object]' })
    expect(redact(new AggregateError([new Error('first 09123456789'), new Error('second')], 'all'))).toMatchObject({ errors: [{ message: 'first [phone]' }, { message: 'second' }] })
  })
  it('hides buying prices: by key, and in the row PostgreSQL repeats', () => {
    const out = JSON.stringify(redact({ costIrr: 7654321, cost_irr: 7654321n, change: { unitCost: '7654321' }, detail: 'Failing row contains (a, 7654321)', price: 9900000 }))
    expect(out).not.toContain('7654321'); expect(out).toContain('9900000')
    const e = Object.assign(new Error('new row violates check constraint'), { detail: 'Failing row contains (1, سرهمی, 7654321, (x), 5).', code: '23514' })
    expect(JSON.stringify(redact(new Error('failed', { cause: e })))).not.toContain('7654321')
    expect(redactText('DETAIL:  Failing row contains (1, a) b\nsecond line, 7654321).')).toBe('DETAIL:  Failing row contains [redacted]')
    expect(redact({ detail: 'Key (slug)=(x) already exists' })).toEqual({ detail: 'Key (slug)=(x) already exists' })
  })
  it.each(['{"costIrr":7654321}', '{\\"costIrr\\":\\"7654321\\"}', 'cost_irr=7654321', "unitCost: '7,654,321'", 'costIrr = ۷۶۵۴۳۲۱', 'Key (variant_id, cost_irr)=(a, 7654321) already exists'])('hides the buying price in %s', (t) => expect(redactText(t)).not.toMatch(/7,?654|321/))
  it('survives circular objects', () => { const a: Record<string, unknown> = {}; a['a'] = a; expect(() => JSON.stringify(redact(a))).not.toThrow() })
})
