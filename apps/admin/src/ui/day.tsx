import { useState } from 'react'
import { readDay, shortDay } from '../lib/jalali'
import { Inp } from './parts'

/** A day as people write it here. What is typed stays as it is; "set" hears the day, or null while it is not one. */
export function Day({ label, value, set, error, hint, optional }: { label: string; value: string | null; set: (iso: string | null) => void; error?: string | undefined; hint?: string; optional?: boolean }) {
  const [text, setText] = useState(value ? shortDay(value) : ''), bad = readDay(text) === null && !(optional && !text.trim())
  return <Inp label={label} dir="ltr" inputMode="numeric" maxLength={12} placeholder="۱۴۰۵/۱۰/۹" value={text} set={(t) => { setText(t); set(readDay(t)) }} hint={hint} error={error ?? (bad ? 'سال، ماه و روز را بنویسید؛ مثل ۱۴۰۵/۱۰/۹.' : undefined)} />
}
