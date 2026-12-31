import { registerDecorator } from 'class-validator'

const tehran = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' })
/** The day it is in Tehran, as YYYY-MM-DD. */
export const dayIn = (d: Date) => tehran.format(d)
export const today = () => dayIn(new Date())
/** A column of the type "date" has no zone: Prisma gives it as midnight in UTC. */
export const toDate = (day: string) => new Date(`${day}T00:00:00.000Z`)
export const fromDate = (d: Date) => d.toISOString().slice(0, 10)
const real = (v: unknown): v is string => typeof v === 'string' && /^20[2-9]\d-\d\d-\d\d$/.test(v) && !Number.isNaN(toDate(v).getTime()) && fromDate(toDate(v)) === v

/** A day that exists, from 2020 on; not in the future unless that is allowed. */
export const IsDay = (o: { future?: boolean } = {}): PropertyDecorator => (target, key) => registerDecorator({ name: 'isDay', target: target.constructor, propertyName: String(key), validator: { validate: (v: unknown) => real(v) && (o.future === true || v <= today()) } })
