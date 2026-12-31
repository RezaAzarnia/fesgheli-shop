import { useRef, useState } from 'react'
import { api, ApiError, unclear } from './api'

/**
 * A booking whose answer got lost may be done all the same. Until that is known, exactly the same request is sent again under the same key,
 * whatever the fields say meanwhile: anything else could book it twice.
 */
export function useBooking<T = unknown>(path: string) {
  const [open, setOpen] = useState(false), held = useRef<{ body: unknown; key: string } | null>(null)
  const send = async (body: unknown): Promise<T> => {
    const was = held.current, now = was ?? { body, key: crypto.randomUUID() }, hold = (x: typeof was) => { held.current = x; setOpen(!!x) }
    try { const said = await api<T>(path, { method: 'POST', ...now }); hold(null); return said } catch (e) {
      // Once in doubt, only the server's own look at the matter can end the doubt (409, 422). "Too many requests" or "no right" come from the door and say nothing about the first time.
      hold(unclear(e) || (was && e instanceof ApiError && e.status !== 409 && e.status !== 422) ? now : null); throw e
    }
  }
  return { send, open, unsure: () => !!held.current }
}
export const UNCLEAR = 'پاسخ سرور نرسید و معلوم نیست ثبت شده باشد. «بررسی دوباره» همان درخواست را می‌فرستد؛ چیزی دو بار ثبت نمی‌شود.'
