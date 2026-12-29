import { useEffect, useState } from 'react'

/** The value once it has stayed the same for this long. */
export function useDelayed<T extends string | number>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    if (value === settled) return
    const t = window.setTimeout(() => setSettled(value), ms)
    return () => window.clearTimeout(t)
  }, [value, settled, ms])
  return settled
}
