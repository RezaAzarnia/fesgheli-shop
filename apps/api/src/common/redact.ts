/** Last line of defence for logs: callers should not log secrets, but a mistake must not leak them. */
const SECRET_KEY = /pass(word|wd)?|secret|token|cookie|authori[sz]ation|api[-_]?key|otp|^code$|^pin$|csrf|session|card|\bpan\b|iban|sheba/i
const PERSONAL_KEY = /phone|mobile|address|postal|email|national/i
const TEXT: [RegExp, string][] = [
  [/\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@]*:[^\s/@]+@/gi, '$1[redacted]@'], // credentials in URLs
  [/\b(bearer|basic)\s+[a-z0-9._~+/=-]+/gi, '$1 [redacted]'],
  [/(?:\+98|0098|0)9\d{9}\b/g, '[phone]'],
  [/\b\d(?:[ -]?\d){15}\b/g, '[card]'],
]
const MAX_DEPTH = 6

const latinDigits = (s: string) => s.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))

export function redactText(text: string): string {
  return TEXT.reduce((t, [re, to]) => t.replace(re, to), latinDigits(text))
}

export function redact(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return redactText(value)
  if (typeof value === 'bigint') return value.toString()
  if (value === null || typeof value !== 'object') return value
  if (depth >= MAX_DEPTH) return '[deep]'
  if (value instanceof Date) return value
  if (value instanceof Error) return { type: value.name, message: redactText(value.message), stack: redactText(value.stack ?? ''), ...(value.cause ? { cause: redact(value.cause, depth + 1) } : {}) }
  if (Buffer.isBuffer(value)) return '[binary]'
  if (Array.isArray(value)) return value.slice(0, 100).map((v) => redact(v, depth + 1))
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, SECRET_KEY.test(k) || PERSONAL_KEY.test(k) ? '[redacted]' : redact(v, depth + 1)]))
}
