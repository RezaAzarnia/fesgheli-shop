/** Last line of defence for logs: callers should not log secrets, but a mistake must not leak them. */
const SECRET_KEY = /pass(word|wd)?|secret|token|cookie|authori[sz]ation|api[-_]?key|otp|^code$|^pin$|csrf|session|card|\bpan\b|iban|sheba/i
const PERSONAL_KEY = /phone|mobile|address|postal|email|national/i
/** What people and providers put between the digits, including invisible direction marks. */
const GAP = '[\\s().\\-\\u200c\\u200e\\u200f\\u202a-\\u202e\\u2066-\\u2069]{0,3}'
/** Iranian mobile numbers: 09, 98, +98, 0098, "+98 (0)", with or without separators. Without a prefix only as a word of its own. */
const PHONE = new RegExp(`(?:(?<!\\d)(?:\\+|00)?98${GAP}(?:0${GAP})?|(?<!\\d)0${GAP}|(?<![\\w-]))9(?:${GAP}\\d){9}(?!\\d)`, 'g')
const TEXT: [RegExp, string][] = [
  // Every pattern takes linear time: a repeated part has a limit, or can start only once per word.
  [/(?<![a-z0-9+.-])([a-z][a-z0-9+.-]{0,30}:\/\/)[^\s/@]{0,300}:[^\s/@]{1,300}@/gi, '$1[redacted]@'], // credentials in URLs
  [/\b(bearer|basic)\s+[a-z0-9._~+/=-]+/gi, '$1 [redacted]'],
  // Headers and "name=value" pairs, also inside JSON text. Header values go up to the end of the line.
  [/\b((?:set-)?cookie|(?:proxy-)?authorization|x-api-key|x-csrf-token)(["']?\s{0,3}[:=]\s{0,3})[^\r\n]+/gi, '$1$2[redacted]'],
  [/\b((?:[\w-]{0,40}(?:password|passwd|secret|token|otp|csrf|api[-_]?key|session[-_]?id)[\w-]{0,40}|pass|pwd|pin|sid|ticket)["']?\s{0,3}[:=]\s{0,3})("[^"\r\n]*"|'[^'\r\n]*'|[^\s,;&"']+)/gi, '$1[redacted]'],
  [/(?<![\w-])eyJ[\w-]+\.[\w-]+\.[\w-]*/g, '[token]'],
  [/(?<![\w-])[\w-]{43}(?![\w-])/g, '[token]'], // our own tokens: 32 random bytes in base64url
  [/((?:\b(?:code|otp|pin)\b|کد|رمز)[^\d\r\n]{0,20})(?<!\w)\d{4,8}(?![\d\w])/gi, '$1[code]'],
  [/[\w.+-]{1,64}@(?:[a-z0-9-]{1,63}\.){1,4}[a-z]{2,24}\b/gi, '[email]'],
  [/(?<!\d)\d(?:[ -]?\d){15}(?!\d)/g, '[card]'],
  [PHONE, '[phone]'],
]
const MAX_DEPTH = 6

const latinDigits = (s: string) => s.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))

export function redactText(text: string): string {
  return TEXT.reduce((t, [re, to]) => t.replace(re, to), latinDigits(text))
}

export function redact(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return redactText(value)
  if (typeof value === 'number' || typeof value === 'bigint') { const text = String(value); return redactText(text) === text ? (typeof value === 'bigint' ? text : value) : redactText(text) }
  if (value === null || typeof value !== 'object') return value
  if (depth >= MAX_DEPTH) return '[deep]'
  if (value instanceof Date) return value
  if (value instanceof Error) return { type: value.name, message: redactText(value.message), stack: redactText(value.stack ?? ''), ...(value.cause ? { cause: redact(value.cause, depth + 1) } : {}) }
  if (Buffer.isBuffer(value)) return '[binary]'
  if (Array.isArray(value)) return value.slice(0, 100).map((v) => redact(v, depth + 1))
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [redactText(k), SECRET_KEY.test(k) || PERSONAL_KEY.test(k) ? '[redacted]' : redact(v, depth + 1)]))
}
