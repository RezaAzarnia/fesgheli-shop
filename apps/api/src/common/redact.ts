import { latinDigits } from './digits.js'

/** Last line of defence for logs: callers should not log secrets, but a mistake must not leak them. */
const SECRET_KEY = /pass(word|wd)?|secret|token|cookie|authori[sz]ation|api[-_]?key|otp|^pin$|ticket|csrf|session|card|\bpan\b|iban|sheba/i
/** Buying prices are for holders of the financial right only (D-39). */
const COST_KEY = /cost/i
/** The same in a text: name=value, JSON, and the "Key (…)=(…)" of PostgreSQL. */
const COSTS: [RegExp, string][] = [[/(cost\w{0,30}["'\\]{0,4}\s{0,3}[=:]\s{0,3}["'\\]{0,4})\d[\d.,٬]*/gi, '$1[redacted]'], [/(\([^()]{0,200}cost[^()]{0,200}\)=)\([^)]*\)?/gi, '$1[redacted]']]
/** PostgreSQL repeats the whole refused row. Its values may hold line breaks and brackets, so nothing after it is kept. */
const ROW = /(Failing row contains )[\s\S]*/
/** Also where a parcel goes: recipient, street, note for the courier, and the point on the map. */
const PERSONAL_KEY = /phone|mobile|address|postal|email|national|recipient|street|courier|ship_?to|^(note|lat|lng|latitude|longitude)$/i
/** Names that only look like the ones above. */
const PLAIN_KEY = /^(discard(ed|s)?|passed|(ip|remote|local)_?address)$/i
/** An error code (ECONNREFUSED, P2002, NOT_FOUND) is needed to find a fault. Any other "code" may be a one-time code. */
const ERROR_CODE = /^(?:E[A-Z]{4,20}|P\d{4}|[A-Z][A-Z\d]*_[A-Z\d_]{1,60})$/
const isOneTimeCode = (key: string, v: unknown) => /code$/i.test(key) && !/^(?:status|error|exit|reason|bar|country|currency)_?code$/i.test(key) && !(typeof v === 'string' && ERROR_CODE.test(v))
const isAmount = (key: string, v: unknown) => /(?:rial|toman|amount|price)s?$/i.test(key) && (typeof v === 'number' || typeof v === 'bigint')
/** What people and providers put between the digits, including invisible direction marks. */
const GAP = '[\\s()._/*\\-\\u2010-\\u2015\\u2212\\u200b-\\u200f\\u202a-\\u202e\\u2060\\u2066-\\u2069]{0,6}'
/** Ids and hashes stay whole: digits inside them can look like a card or a phone number, and a damaged id cannot be traced. */
const ID = /(?<![\da-f])([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}|[\da-f]{64}|[\da-f]{40}|[\da-f]{32})(?![\da-f])/i
/** Iranian mobile numbers: 09, 98, +98, 0098, "+98 (0)", with or without separators. Without a prefix only as a word of its own that is not an amount. */
const COMMA_GAP = GAP.replace('[', '[,')
const phone = (end: string) => new RegExp(`(?:(?<!\\d)(?:\\+|00)?98${COMMA_GAP}(?:0${COMMA_GAP})?|(?<!\\d)(?!0\\.\\d{10})0${COMMA_GAP})9(?:${COMMA_GAP}\\d){9}(?!\\d)|(?<![\\da-z-]|\\d\\.)(?=9[0-49])(?!\\d{10}\\s{0,3}(?:(?:rials?|tomans?|irr)(?![a-z])|ریال|تومان))9(?:${GAP}\\d){9}${end}`, 'gi')
const LANDLINE = /(?<!\d-?)(?:(?:\+|00)98[ -]?(?:\(0\)[ -]?)?\(?|0)[1-8]\d(?:[ ./()-]{0,3}\d){8}(?!\d)/g // 021 8877 6655
/** A quoted value may hold escaped quotes, and may itself stand inside quoted JSON. An unquoted one ends at a space or "&". */
const VALUE = String.raw`\\"(?:\\{3}"|[^"\\\r\n]|\\(?!"))*|"(?:\\.|[^"\\\r\n])*"?|'(?:\\.|[^'\\\r\n])*'?|[^\s&]+|&[^\s&=]+(?=[\s&]|$)`
const SECRETS: [RegExp, string][] = [
  // Every pattern takes linear time: a repeated part has a limit, or can start only once per word.
  [/(?<![a-z0-9+.-])([a-z][a-z0-9+.-]{0,30}:\/\/)[^\s/@]{0,300}:(?!\d{1,5}\/)[^\s@]{1,300}@/gi, '$1[redacted]@'], // credentials in URLs
  [/\b(bearer|basic)\s+[a-z0-9._~+/=-]+/gi, '$1 [redacted]'],
  // Headers and "name=value" pairs, also inside JSON text. Header values go up to the end of the line.
  [/\b((?:set-)?cookie|(?:proxy-)?authorization|x-api-key|x-csrf-token)(["']?\s{0,3}[:=]\s{0,3})[^\r\n]+/gi, '$1$2[redacted]'],
  [new RegExp(String.raw`\b((?:[\w-]{0,40}(?:password|passwd|secret|token|otp|csrf|api[-_]?key|session[-_]?id)[\w-]{0,40}|(?:[\w-]{0,40}[_-])?(?:pass|passphrase|pwd|pin|sid|ticket|session|private[-_]?key))\\{0,3}["']?\s{0,3}[:=]\s{0,3})(?:${VALUE})`, 'gi'), '$1[redacted]'],
  [/(?<![\w-])eyJ[\w-]+\.[\w-]+\.[\w-]*/g, '[token]'],
  [/(?<![\w-])[\w-]{43}(?![\w-])/g, '[token]'], // our own tokens: 32 random bytes in base64url
  [/[\p{L}\p{N}_.+-]{1,64}@(?:[\p{L}\p{N}-]{1,63}\.){1,8}\p{L}[\p{L}\p{N}-]{1,62}/giu, '[email]'],
]
/** Groups of digits, looked for between the ids only. Phone numbers come before codes: "code sent to 0912 345 6789" must not lose only its first group.
 * And after them once more: "otp 944269 0912 345 6789" is a code and a number, so before the codes a number without prefix may have no digits behind it. */
const DIGITS: [RegExp, string][] = [
  [/(?<!\d)[2-9](?:[ -]?\d){15}(?!\d)/g, '[card]'], // no card starts with 1, but times in microseconds do
  [phone(`(?!${GAP}\\d)`), '[phone]'], [LANDLINE, '[phone]'],
  [/((?:(?<!\b(?:status|error|exit)\s)\b(?:(?!(?:status|error|exit|reason|bar)_?code)\w{0,30}code|otp|pin)\b|کد|رمز)[^\d\r\n]{0,20})(?<!\w)\d{4,10}(?![\d\w])/gi, '$1[code]'],
  [/(?<![\w-])\d{4,8}(?=\s{1,3}(?:is\s{1,3}(?:your|the\s{1,3}code)\b|کد|رمز))/gi, '[code]'],
  [phone('(?!\\d)'), '[phone]'], [LANDLINE, '[phone]'],
]
const MAX_DEPTH = 6


export function redactText(text: string): string {
  const all = (rules: [RegExp, string][], from: string) => rules.reduce((t, [re, to]) => t.replace(re, to), from)
  return all(SECRETS, all(COSTS, latinDigits(text).replace(ROW, '$1[redacted]'))).split(ID).map((part, i) => (i % 2 ? part : all(DIGITS, part))).join('')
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
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [redactText(k), COST_KEY.test(k) || isOneTimeCode(k, v) || (!PLAIN_KEY.test(k) && (SECRET_KEY.test(k) || PERSONAL_KEY.test(k))) ? '[redacted]' : isAmount(k, v) ? (typeof v === 'bigint' ? String(v) : v) : redact(v, depth + 1)]))
}
