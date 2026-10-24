import { toFa } from './format'

const persianDate = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { day: 'numeric', month: 'long', year: 'numeric' })
const persianDayMonth = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { day: 'numeric', month: 'long' })
const persianWeekday = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { weekday: 'long' })

/** «۲۴ آبان ۱۴۰۳» */
export function formatPersianDate(d: Date): string {
  return persianDate.format(d)
}

/** «۱۴:۳۵» */
export function formatTime(d: Date, withSeconds = false): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return toFa(`${pad(d.getHours())}:${pad(d.getMinutes())}${withSeconds ? `:${pad(d.getSeconds())}` : ''}`)
}

export type DeliveryDay = { weekday: string; date: string; label: string }

/** The next `count` delivery days starting tomorrow (ui/v3_2 shows four). */
export function upcomingDeliveryDays(count = 4, from = new Date()): DeliveryDay[] {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(from)
    d.setDate(d.getDate() + i + 1)
    const weekday = persianWeekday.format(d)
    const date = persianDayMonth.format(d)
    return { weekday, date, label: `${weekday} ${date}` }
  })
}
