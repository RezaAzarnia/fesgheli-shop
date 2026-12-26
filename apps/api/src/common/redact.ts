/** Last line of defence for logs: callers should not log secrets, but a mistake must not leak them. */
const SECRET_KEY = /pass(word|wd)?|secret|token|cookie|authori[sz]ation|api[-_]?key|otp|^pin$|csrf|session|card|\bpan\b|iban|sheba/i
const PERSONAL_KEY = /phone|mobile|address|postal|email|national/i
/** Names that only look like the ones above. */
const PLAIN_KEY = /^(discard(ed|s)?|passed|(ip|remote|local)_?address)$/i
/** An error code (ECONNREFUSED, P2002) is needed to find a fault. Any other "code" may be a one-time code. */
const ERROR_CODE = /^[A-Z][A-Z\d_]{2,60}$/
const isOneTimeCode = (key: string, v: unknown) => /^code$/i.test(key) && !(typeof v === 'string' && ERROR_CODE.test(v))
/** What people and providers put between the digits, including invisible direction marks. */
const GAP = '[\\s()._/\\-\\u2010-\\u2015\\u2212\\u200b-\\u200f\\u202a-\\u202e\\u2060\\u2066-\\u2069]{0,6}'
/** Ids and hashes stay whole: digits inside them can look like a card or a phone number, and a damaged id cannot be traced. */
const ID = '\\b[\\da-f]{8}(?:-[\\da-f]{4}){3}-[\\da-f]{12}\\b|\\b(?:[\\da-f]{64}|[\\da-f]{40}|[\\da-f]{32})\\b'
const outsideIds = (pattern: string) => new RegExp(`(${ID})|${pattern}`, 'gi')
/** Iranian mobile numbers: 09, 98, +98, 0098, "+98 (0)", with or without separators. Without a prefix only as a word of its own that is not an amount. */
const PHONE = `(?:(?<!\\d)(?:\\+|00)?98${GAP}(?:0${GAP})?|(?<!\\d)0${GAP}|(?<![\\w-])(?=9[0-49])(?!\\d{10}\\s{0,3}(?:rials?|tomans?|irr|ریال|تومان)))9(?:${GAP}\\d){9}(?!\\d)`
/** A quoted value may hold escaped quotes, and may itself stand inside quoted JSON. An unquoted one ends at a space or "&". */
const VALUE = String.raw`\\"(?:\\{3}"|[^"\\\r\n]|\\(?!"))*|"(?:\\.|[^"\\\r\n])*"?|'(?:\\.|[^'\\\r\n])*'?|[^\s&]+`
const TEXT: [RegExp, string | ((all: string, id: string | undefined, before: string) => string)][] = [
  // Every pattern takes linear time: a repeated part has a limit, or can start only once per word.
  [/(?<![a-z0-9+.-])([a-z][a-z0-9+.-]{0,30}:\/\/)[^\s/@]{0,300}:[^\s/@]{1,300}@/gi, '$1[redacted]@'], // credentials in URLs
  [/\b(bearer|basic)\s+[a-z0-9._~+/=-]+/gi, '$1 [redacted]'],
  // Headers and "name=value" pairs, also inside JSON text. Header values go up to the end of the line.
  [/\b((?:set-)?cookie|(?:proxy-)?authorization|x-api-key|x-csrf-token)(["']?\s{0,3}[:=]\s{0,3})[^\r\n]+/gi, '$1$2[redacted]'],
  [new RegExp(String.raw`\b((?:[\w-]{0,40}(?:password|passwd|secret|token|otp|csrf|api[-_]?key|session[-_]?id)[\w-]{0,40}|pass|pwd|pin|sid|ticket)\\{0,3}["']?\s{0,3}[:=]\s{0,3})(?:${VALUE})`, 'gi'), '$1[redacted]'],
  [/(?<![\w-])eyJ[\w-]+\.[\w-]+\.[\w-]*/g, '[token]'],
  [/(?<![\w-])[\w-]{43}(?![\w-])/g, '[token]'], // our own tokens: 32 random bytes in base64url
  [outsideIds(String.raw`((?:\b(?:\w{0,30}code|otp|pin)\b|کد|رمز)[^\d\r\n]{0,20})(?<!\w)\d{4,8}(?![\d\w])(?!-[\da-f]{4}-)`), (_all, id, before) => id ?? `${before}[code]`],
  [/(?<![\w-])\d{4,8}(?=\s{1,3}(?:is\s{1,3}(?:your|the)\b|کد|رمز))/gi, '[code]'],
  [/[\w.+-]{1,64}@(?:[a-z0-9-]{1,63}\.){1,4}[a-z]{2,24}\b/gi, '[email]'],
  [outsideIds('(?<!\\d)\\d(?:[ -]?\\d){15}(?!\\d)'), (_all, id) => id ?? '[card]'],
  [outsideIds(PHONE), (_all, id) => id ?? '[phone]'],
]
const MAX_DEPTH = 6

const latinDigits = (s: string) => s.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))

export function redactText(text: string): string {
  return TEXT.reduce((t, [re, to]) => t.replace(re, to as string), latinDigits(text))
}

export function redact(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return redactText(value)
  if (typeof value === 'number' || typeof value === 'bigint') { const text = String(value); return redactText(text) === text ? (typeof value === 'bigint' ? text : value) : redactText(text) }
  if (value === null || typeof value !== 'object') return value
  if (depth >= MAX_DEPTH) return '[deep]'
  if (value instanceof Date) return value
  if (value instanceof Error) {
    // Libraries put other things than text into these fields; writing a log line must never fail because of that.
    const { code, errors } = value as { code?: unknown; errors?: unknown }
    return {
      type: redactText(String(value.name)), message: redactText(String(value.message)), stack: redactText(String(value.stack ?? '')),
      ...(typeof code === 'string' && (ERROR_CODE.test(code) || /^[\dA-Z]{5}$/.test(code)) ? { code } : {}), // system, Prisma and SQLSTATE codes
      ...(Array.isArray(errors) ? { errors: errors.slice(0, 10).map((e) => redact(e, depth + 1)) } : {}),
      ...(value.cause ? { cause: redact(value.cause, depth + 1) } : {}),
    }
  }
  if (Buffer.isBuffer(value)) return '[binary]'
  if (Array.isArray(value)) return value.slice(0, 100).map((v) => redact(v, depth + 1))
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [redactText(k), isOneTimeCode(k, v) || (!PLAIN_KEY.test(k) && (SECRET_KEY.test(k) || PERSONAL_KEY.test(k))) ? '[redacted]' : redact(v, depth + 1)]))
}
