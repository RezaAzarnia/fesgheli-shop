const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹'

/** Latin → Persian digits (leaves every other character untouched). */
export function toFa(value: string | number): string {
  return String(value).replace(/[0-9]/g, (d) => FA_DIGITS[Number(d)])
}

/** Persian/Arabic → Latin digits, for parsing user input. */
export function toEn(value: string): string {
  return value
    .replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
}

/** Prices as the designs print them: Persian digits, Latin comma grouping — e.g. ۳۴۰,۰۰۰ */
export function formatPrice(amount: number): string {
  const sign = amount < 0 ? '-' : ''
  return sign + toFa(Math.abs(amount).toLocaleString('en-US', { maximumFractionDigits: 1 }))
}

/** ۲۰٪ */
export function formatPercent(value: number): string {
  return `${toFa(value)}٪`
}

/** 09123456789 → ۰۹۱۲۳۴۵۶۷۸۹ */
export function formatPhone(phone: string): string {
  return toFa(phone)
}

/** 09123456789 → ۰۹۱۲ ۳۴۵ ۶۷۸۹ */
export function formatPhoneSpaced(phone: string): string {
  const p = phone.replace(/\D/g, '')
  return toFa(p.length === 11 ? `${p.slice(0, 4)} ${p.slice(4, 7)} ${p.slice(7)}` : p)
}

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}
