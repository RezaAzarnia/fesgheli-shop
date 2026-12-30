import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '../lib/api'
import { detailsOf } from '../lib/orders'
import { call, type OrderDto } from '../lib/server'
import type { OrderDetails } from '../types'

/** One order of the customer. With check the server asks the gateway first: coming back from it proves nothing. */
export function useOrder(number: string | undefined, check = false) {
  const [said, setSaid] = useState<{ number: string | undefined; order: OrderDetails | null; missing: boolean } | null>(null)
  const act = useCallback(async (path: '' | '/cancel' | '/payment/check') => {
    const order = detailsOf(await call<OrderDto>(path ? 'POST' : 'GET', `/me/orders/${encodeURIComponent(number ?? '')}${path}`))
    setSaid({ number, order, missing: false })
  }, [number])
  const load = useCallback(async () => {
    if (!number) return setSaid({ number, order: null, missing: true })
    try { await act(check ? '/payment/check' : '') } catch (e) {
      const missing = e instanceof ApiError && (e.status === 404 || e.status === 400)
      setSaid((s) => ({ number, order: s?.number === number ? s.order : null, missing }))
    }
  }, [number, check, act])
  useEffect(() => { void load() }, [load])
  const now = said && said.number === number ? said : null
  return { asking: !now, order: now?.order ?? null, missing: now?.missing ?? false, load, act }
}
