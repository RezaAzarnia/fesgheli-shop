import type { Me } from './types'

export type FieldError = { field: string; code: string }
/** status 0: no usable answer at all. */
export class ApiError extends Error {
  readonly status: number; readonly code: string; readonly fields: FieldError[]; readonly requestId: string | null
  constructor(status: number, code: string, fields: FieldError[] = [], requestId: string | null = null) {
    super(`${status} ${code}`); this.status = status; this.code = code; this.fields = fields; this.requestId = requestId
  }
}

let csrf = ''
/**
 * What the frame of the program does when the server wants something first. Each answers true when the same request may be sent again:
 * the same person has signed in again, the code was accepted, the mark of the session is renewed.
 */
export const events = { signedOut: async (): Promise<boolean> => false, confirm: async (): Promise<boolean> => false, renew: async (): Promise<boolean> => false }
/** No answer, or a fault of the server: nobody can say whether it was done. */
export const unclear = (e: unknown) => e instanceof ApiError && (e.status === 0 || e.status >= 500)
/** Somebody else is signed in now. Whatever the one before had begun (a bulk change, waiting saves) ends here, until the page is loaded anew. */
let stopped = false
export const stopAll = () => { stopped = true }
export const setCsrf = (t: string) => { csrf = t }

type Options = { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown; file?: Blob; key?: string; signal?: AbortSignal; quiet?: boolean; timeout?: number }

async function send(path: string, o: Options): Promise<Response> {
  if (stopped) throw new ApiError(0, 'ABORTED')
  const stop = new AbortController(), abort = () => stop.abort(), timer = setTimeout(abort, o.timeout ?? 20_000)
  if (o.signal?.aborted) abort()
  o.signal?.addEventListener('abort', abort)
  try {
    const method = o.method ?? 'GET'
    const res = await fetch(`/api/v1${path}`, {
      method, signal: stop.signal, credentials: 'same-origin', cache: 'no-store', redirect: 'error',
      headers: { Accept: 'application/json', ...(method === 'GET' ? {} : { 'X-CSRF-Token': csrf }), ...(o.file ? { 'Content-Type': o.file.type } : o.body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(o.key ? { 'Idempotency-Key': o.key } : {}) },
      body: o.file ?? (o.body === undefined ? undefined : JSON.stringify(o.body)),
    })
    // The body belongs to the answer: a connection that breaks in the middle of it is a broken connection.
    const data = await res.blob()
    return new Response(res.status === 204 ? null : data, { status: res.status, headers: res.headers })
  } catch { throw new ApiError(0, o.signal?.aborted ? 'ABORTED' : 'NO_ANSWER') } finally { clearTimeout(timer); o.signal?.removeEventListener('abort', abort) }
}

async function problem(res: Response): Promise<ApiError> {
  const b = (await res.json().catch(() => null)) as { code?: string; errors?: FieldError[]; requestId?: string } | null
  return b?.code ? new ApiError(res.status, b.code, b.errors ?? [], b.requestId ?? null) : new ApiError(0, 'NO_ANSWER') // for example the proxy, when the API is off
}

async function ask(path: string, o: Options): Promise<Response> {
  // These three are refused before anything is done, so sending the request again is safe. Each only once.
  const first: Record<string, (() => Promise<boolean>) | undefined> = { CSRF_REFUSED: events.renew, ...(o.quiet ? {} : { UNAUTHENTICATED: events.signedOut, REAUTH_REQUIRED: events.confirm }) }
  for (;;) {
    const res = await send(path, o)
    if (res.ok) return res
    const err = await problem(res), must = first[err.code]
    first[err.code] = undefined
    if (!must || !(await must())) throw err
  }
}

export async function api<T>(path: string, o: Options = {}): Promise<T> {
  const res = await ask(path, o)
  return (res.status === 204 ? undefined : await res.json()) as T
}
export const apiFile = async (path: string): Promise<Blob> => (await ask(path, { timeout: 30_000 })).blob()

export async function loadMe(signal?: AbortSignal): Promise<Me> {
  const me = await api<Me>('/admin/me', { quiet: true, signal })
  setCsrf(me.csrfToken)
  return me
}
/** All pages of a list. Every caller has a natural bound: the variants of a product or of a category. */
export async function allPages<T>(path: string, signal?: AbortSignal): Promise<T[]> {
  const out: T[] = []
  for (let page = 1; page <= 100; page++) {
    const r = await api<{ items: T[]; total: number }>(`${path}${path.includes('?') ? '&' : '?'}pageSize=100&page=${page}`, { signal })
    out.push(...r.items)
    if (out.length >= r.total || !r.items.length) return out
  }
  throw new ApiError(0, 'TOO_MANY')
}
