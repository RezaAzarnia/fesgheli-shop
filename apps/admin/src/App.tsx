import { Component, lazy, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Route, Routes, useLocation, useNavigate } from 'react-router'
import { api, ApiError, events, loadMe, setCsrf } from './lib/api'
import { SessionContext } from './lib/session'
import type { Me } from './lib/types'
import { forget, useWork } from './lib/use'
import { say } from './lib/messages'
import Login, { CodeField, codeOk } from './pages/Login'
import Shell from './shell/Shell'
import { Modal, Toasts } from './ui/layers'
import { Btn, Empty, Loading } from './ui/parts'
import Dashboard from './pages/Dashboard'

const Setup = lazy(() => import('./pages/Setup')), Products = lazy(() => import('./pages/Products')), ProductNew = lazy(() => import('./pages/ProductNew')), ProductEdit = lazy(() => import('./pages/ProductEdit'))
const Categories = lazy(() => import('./pages/Categories')), Collections = lazy(() => import('./pages/Collections')), Brands = lazy(() => import('./pages/Brands')), Colors = lazy(() => import('./pages/Colors')), Sizes = lazy(() => import('./pages/Sizes')), Attributes = lazy(() => import('./pages/Attributes'))
const StockPage = lazy(() => import('./pages/Stock')), Moves = lazy(() => import('./pages/Moves')), Count = lazy(() => import('./pages/Count')), Excel = lazy(() => import('./pages/Excel'))
const Settings = lazy(() => import('./pages/Settings')), StaffPage = lazy(() => import('./pages/Staff')), Audit = lazy(() => import('./pages/Audit')), Account = lazy(() => import('./pages/Account'))

/** Asked for in the middle of something: the request waits, and what was typed stays. */
function Confirm({ done }: { done: (ok: boolean) => void }) {
  const [code, setCode] = useState(''), work = useWork()
  const save = () => work.run(async () => setCsrf((await api<{ csrfToken: string }>('/admin/auth/reauth', { method: 'POST', body: { code } })).csrfToken)).then((ok) => { if (ok) done(true) })
  return <Modal title="تأیید دوباره" yes="تأیید" busy={work.busy} off={!codeOk(code)} error={work.text} save={save} close={() => done(false)}><p>این کار حساس است. کد شش‌رقمی برنامه‌ی تأیید هویت را بنویسید.</p><CodeField value={code} set={setCode} /></Modal>
}

export default function App() {
  return <Broken><Toasts><Inside /></Toasts></Broken>
}
function Inside() {
  const [me, setMe] = useState<Me | null | undefined>(undefined), [fault, setFault] = useState<ApiError | null>(null), [ask, setAsk] = useState<((ok: boolean) => void) | null>(null), at = useLocation(), go = useNavigate(), pending = useRef<Promise<boolean> | null>(null)
  const refresh = useCallback(async () => { try { setMe(await loadMe()); setFault(null) } catch (e) { if (!(e instanceof ApiError)) throw e; if (e.status === 401) setMe(null); else setFault(e) } }, [])
  const setup = at.pathname === '/setup'
  useEffect(() => {
    events.signedOut = () => { forget(); setMe(null) }
    // Two requests that need a code at the same moment ask for one.
    events.confirm = () => pending.current ??= new Promise<boolean>((done) => setAsk(() => (ok: boolean) => { setAsk(null); pending.current = null; done(ok) }))
    if (setup) return
    const stop = new AbortController()
    loadMe(stop.signal).then(setMe, (e: ApiError) => { if (stop.signal.aborted) return; if (e.status === 401) setMe(null); else setFault(e) })
    return () => stop.abort()
  }, [setup])
  const session = useMemo(() => me ? { me, can: (p: string) => me.permissions.includes(p), refresh, signOut: async (everywhere = false) => { try { await api(`/admin/auth/${everywhere ? 'logout-all' : 'logout'}`, { method: 'POST', quiet: true }) } catch (e) { if (e instanceof ApiError && e.status !== 401) throw e } forget(); setCsrf(''); setMe(null); void go('/', { replace: true }) } } : null, [me, refresh, go])
  if (setup) return <Setup />
  if (fault && !me) return <main className="page"><Empty i="warn" title={say(fault)} act={<Btn k="p" i="refresh" onClick={() => void refresh()}>دوباره</Btn>} /></main>
  if (me === undefined) return <Loading />
  if (!session) return <Login done={refresh} />
  return <SessionContext value={session}><Routes><Route element={<Shell />}>
    <Route index element={<Dashboard />} />
    <Route path="products" element={<Products />} /><Route path="products/new" element={<ProductNew />} /><Route path="products/:id" element={<ProductEdit />} />
    <Route path="categories" element={<Categories />} /><Route path="collections" element={<Collections />} /><Route path="brands" element={<Brands />} /><Route path="colors" element={<Colors />} /><Route path="sizes" element={<Sizes />} /><Route path="attributes" element={<Attributes />} />
    <Route path="stock" element={<StockPage />} /><Route path="stock/moves" element={<Moves />} /><Route path="stock/count" element={<Count />} /><Route path="excel" element={<Excel />} />
    <Route path="settings" element={<Settings />} /><Route path="staff" element={<StaffPage />} /><Route path="audit" element={<Audit />} /><Route path="account" element={<Account />} />
    <Route path="*" element={<Empty i="search" title="این صفحه پیدا نشد">نشانی را بررسی کنید یا از منو بروید.</Empty>} /></Route></Routes>
    {ask && <Confirm done={ask} />}</SessionContext>
}

/** A mistake in a page must not leave a white screen. */
class Broken extends Component<{ children: ReactNode }, { bad: boolean }> {
  override state = { bad: false }
  static getDerivedStateFromError() { return { bad: true } }
  override render() { return this.state.bad ? <main className="page"><Empty i="warn" title="این صفحه به خطا خورد" act={<Btn k="p" i="refresh" onClick={() => location.reload()}>باز کردن دوباره</Btn>}>چیزی که ذخیره کرده‌اید سر جایش است.</Empty></main> : this.props.children }
}
