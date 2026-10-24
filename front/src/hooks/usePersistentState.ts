import { useEffect, useState } from 'react'

const PREFIX = 'fesgholi:'

/**
 * useState that survives reloads via localStorage. Storage can be unavailable (private
 * mode, blocked site data), so every access is guarded and the app keeps working in memory.
 */
export function usePersistentState<T>(key: string, initial: T | (() => T)) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = window.localStorage.getItem(PREFIX + key)
      if (raw !== null) return JSON.parse(raw) as T
    } catch {
      /* fall through to the initial value */
    }
    return typeof initial === 'function' ? (initial as () => T)() : initial
  })

  useEffect(() => {
    try {
      window.localStorage.setItem(PREFIX + key, JSON.stringify(value))
    } catch {
      /* storage unavailable — keep in-memory state only */
    }
  }, [key, value])

  return [value, setValue] as const
}
