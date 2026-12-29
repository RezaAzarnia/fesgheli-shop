import { useCallback, useEffect, useRef, useState } from 'react'
import { useToast } from '../ui/toast'
import { api, ApiError, allPages } from './api'
import { faults, say } from './messages'

/** The last answers, so that a page that is opened again stands at once and is then renewed. Emptied when somebody signs out. */
const kept = new Map<string, unknown>()
export const forget = () => kept.clear()

export type Answer<T> = { data: T | null; error: ApiError | null; loading: boolean; reload: () => Promise<void>; set: (d: T) => void }
/** null asks nothing. "all" fetches every page of a list. An answer that comes too late for an older question is dropped. */
export function useApi<T>(path: string | null, all = false): Answer<T> {
  const [state, setState] = useState<{ path: string | null; data: T | null; error: ApiError | null }>({ path: null, data: null, error: null }), [turn, setTurn] = useState(0), waiting = useRef<(() => void)[]>([])
  useEffect(() => {
    if (path === null) return
    const stop = new AbortController()
    ;(all ? (allPages(path, stop.signal) as Promise<T>) : api<T>(path, { signal: stop.signal })).then((data) => { if (!stop.signal.aborted) { kept.set(path, data); setState({ path, data, error: null }) } }, (error: ApiError) => { if (!stop.signal.aborted) setState((s) => ({ path, data: s.path === path ? s.data : null, error })) })
      .finally(() => { if (!stop.signal.aborted) for (const f of waiting.current.splice(0)) f() })
    return () => stop.abort()
  }, [path, all, turn])
  const reload = useCallback(() => new Promise<void>((done) => { waiting.current.push(done); setTurn((n) => n + 1) }), [])
  const set = useCallback((data: T) => { if (path !== null) kept.set(path, data); setState({ path, data, error: null }) }, [path])
  const mine = state.path === path
  return { data: path === null ? null : mine && state.data !== null ? state.data : ((kept.get(path) as T | undefined) ?? null), error: mine ? state.error : null, loading: path !== null && !mine, reload, set }
}

/** For a button that changes something: not twice at once, the fault in words, the faults of the fields by name. */
export function useWork() {
  const [busy, setBusy] = useState(false), [error, setError] = useState<ApiError | null>(null), tell = useToast(), on = useRef(false)
  const run = useCallback(async (job: () => Promise<unknown>, done?: string): Promise<boolean> => {
    if (on.current) return false
    on.current = true; setBusy(true); setError(null)
    try { await job(); if (done) tell(done); return true } catch (e) {
      if (!(e instanceof ApiError)) throw e
      setError(e); return false
    } finally { on.current = false; setBusy(false) }
  }, [tell])
  const clear = useCallback(() => setError(null), [])
  return { busy, error, run, clear, text: error ? say(error) : null, faults: error ? faults(error) : ({} as Record<string, string>) }
}
export function useLater<T>(v: T, ms = 300): T {
  const [x, setX] = useState(v)
  useEffect(() => { const t = setTimeout(() => setX(v), ms); return () => clearTimeout(t) }, [v, ms])
  return x
}
