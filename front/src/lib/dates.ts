import { toFa } from './format'

const persianDate = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { day: 'numeric', month: 'long', year: 'numeric' })

/** «۲۴ آبان ۱۴۰۳» */
export function formatPersianDate(d: Date): string {
  return persianDate.format(d)
}

/** «۱۴:۳۵» */
export function formatTime(d: Date, withSeconds = false): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return toFa(`${pad(d.getHours())}:${pad(d.getMinutes())}${withSeconds ? `:${pad(d.getSeconds())}` : ''}`)
}
