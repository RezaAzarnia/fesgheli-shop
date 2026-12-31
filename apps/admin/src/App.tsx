import { Component, lazy, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Route, Routes, useLocation, useNavigate } from 'react-router'
import { api, ApiError, events, loadMe, setCsrf, stopAll } from './lib/api'
import { SessionContext } from './lib/session'
import type { Me } from './lib/types'
import { forget, useWork } from './lib/use'
import { say } from './lib/messages'
import Login, { Again, CodeField, codeOk } from './pages/Login'
import Shell from './shell/Shell'
import { mayLeave } from './ui/guard'
import { Modal, Toasts } from './ui/layers'
import { Btn, Empty, Inp, Loading } from './ui/parts'
import Dashboard from './pages/Dashboard'

const Setup = lazy(() => import('./pages/Setup')), Products = lazy(() => import('./pages/Products')), ProductNew = lazy(() => import('./pages/ProductNew')), ProductEdit = lazy(() => import('./pages/ProductEdit'))
const Categories = lazy(() => import('./pages/Categories')), Collections = lazy(() => import('./pages/Collections')), Brands = lazy(() => import('./pages/Brands')), Colors = lazy(() => import('./pages/Colors')), Sizes = lazy(() => import('./pages/Sizes')), Attributes = lazy(() => import('./pages/Attributes'))
const StockPage = lazy(() => import('./pages/Stock')), Moves = lazy(() => import('./pages/Moves')), Count = lazy(() => import('./pages/Count')), Excel = lazy(() => import('./pages/Excel'))
const Purchases = lazy(() => import('./pages/Purchases')), PurchaseNew = lazy(() => import('./pages/PurchaseNew')), Suppliers = lazy(() => import('./pages/Suppliers')), Expenses = lazy(() => import('./pages/Expenses'))
const InStoreSale = lazy(() => import('./pages/InStoreSale')), Coupons = lazy(() => import('./pages/Coupons')), Returns = lazy(() => import('./pages/Returns')), Reports = lazy(() => import('./pages/Reports')), Customers = lazy(() => import('./pages/Customers')), Messages = lazy(() => import('./pages/Messages'))
const Orders = lazy(() => import('./pages/Orders')), OrderPage = lazy(() => import('./pages/OrderPage')), Shipping = lazy(() => import('./pages/Shipping'))
const Settings = lazy(() => import('./pages/Settings')), StaffPage = lazy(() => import('./pages/Staff')), Audit = lazy(() => import('./pages/Audit')), Account = lazy(() => import('./pages/Account'))

/** Asked for in the middle of something: the request waits, and what was typed stays. */
function Confirm({ phone, done, renew }: { phone: boolean; done: (ok: boolean) => void; renew: () => void }) {
  const [code, setCode] = useState(''), [password, setPassword] = useState(''), work = useWork()
  const save = () => work.run(async () => {
    // Quiet: a wrong answer is no end of the session. If the session has ended meanwhile, signing in answers this question too.
    try { setCsrf((await api<{ csrfToken: string }>('/admin/auth/reauth', { method: 'POST', body: phone ? { code } : { password }, quiet: true })).csrfToken) } catch (e) {
      if (e instanceof ApiError && e.code === 'UNAUTHENTICATED') void events.signedOut()
      // The phone was connected or taken off in another window: ask the other question.
      if (e instanceof ApiError && e.code === (phone ? 'PASSWORD_WRONG' : 'MFA_INVALID')) { renew(); return }
      throw e
    }
    done(true)
  })
  return <Modal plain title="تأیید دوباره" yes="تأیید" busy={work.busy} off={phone ? !codeOk(code) : !password} error={work.text} save={() => save().then(() => {})} close={() => done(false)}>{phone ? <><p>این کار حساس است. کد شش‌رقمی برنامه‌ی تأیید هویت را بنویسید.</p><CodeField value={code} set={setCode} /></> : <><p>این کار حساس است. گذرواژه‌ی خودتان را دوباره بنویسید.</p><Inp label="گذرواژه" type="password" dir="ltr" data-first autoComplete="current-password" maxLength={128} value={password} set={setPassword} /></>}</Modal>
}

export default function App() {
  return <Broken><Toasts><Inside /></Toasts></Broken>
}
/** One question to the person that several requests may wait for. */
function useQuestion() {
  const [open, setOpen] = useState(false), wait = useRef<{ answer: Promise<boolean>; done: (ok: boolean) => void } | null>(null)
  const ask = useCallback(() => {
    if (!wait.current) { let done!: (ok: boolean) => void; const answer = new Promise<boolean>((d) => { done = d }); wait.current = { answer, done }; setOpen(true) }
    return wait.current.answer
  }, [])
  const end = useCallback((ok: boolean) => { wait.current?.done(ok); wait.current = null; setOpen(false) }, [])
  return { open, ask, end }
}
function Inside() {
  const [me, setMe] = useState<Me | null | undefined>(undefined), [fault, setFault] = useState<ApiError | null>(null), at = useLocation(), go = useNavigate(), who = useRef<string | null>(null), { open: codeOpen, ask: askCode, end: endCode } = useQuestion(), { open: loginOpen, ask: askLogin, end: endLogin } = useQuestion()
  /** The answer: is it still the same person? Only then may a page that is open go on. */
  const enter = useCallback((x: Me | null) => {
    const same = !!x && x.id === who.current
    const gone = !same && who.current
    if (x && gone) {
      // Another person: nothing of the one before may go on in their name, so the program itself starts anew.
      stopAll(); flushSync(() => setMe(undefined)); location.replace('/')
      return false
    }
    if (!same) forget()
    who.current = x?.id ?? null
    // At once: the pages of the one before are gone before the address changes, and none of them asks about its text.
    flushSync(() => { setMe(x); setFault(null) })
    if (gone) void go('/', { replace: true })
    // A fresh sign-in has just shown who it is.
    endCode(same); endLogin(same)
    return same
  }, [go, endCode, endLogin])
  const refresh = useCallback(async () => { try { enter(await loadMe()) } catch (e) { if (!(e instanceof ApiError)) throw e; if (e.status === 401) enter(null); else setFault(e) } }, [enter])
  const setup = at.pathname === '/setup'
  useEffect(() => {
    // What is typed on an open page outlives the session: the sign-in stands over it.
    events.signedOut = async () => { if (who.current) return askLogin(); enter(null); return false }
    events.confirm = askCode
    // Another window has confirmed or signed in: the session has a new mark.
    events.renew = () => loadMe().then((x) => x.id === who.current || enter(x), () => false)
    if (setup) return
    const stop = new AbortController()
    loadMe(stop.signal).then((x) => { if (!stop.signal.aborted) enter(x) }, (e: ApiError) => { if (stop.signal.aborted) return; if (e.status === 401) enter(null); else setFault(e) })
    return () => stop.abort()
  }, [setup, enter, askCode, askLogin])
  const signOut = useCallback(async (everywhere = false) => {
    if (!mayLeave()) return
    try { await api(`/admin/auth/${everywhere ? 'logout-all' : 'logout'}`, { method: 'POST', quiet: true }) } catch (e) { if (e instanceof ApiError && e.status !== 401) throw e }
    setCsrf(''); enter(null)
  }, [enter])
  /** Only what is known about the same person. It answers no open question. */
  const renew = useCallback(async () => { const x = await loadMe(); if (x.id === who.current) setMe(x) }, [])
  const session = useMemo(() => me ? { me, can: (p: string) => me.permissions.includes(p), signOut, renew } : null, [me, signOut, renew])
  const again = useCallback(async () => { enter(await loadMe()) }, [enter]), leave = useCallback(() => { enter(null) }, [enter])
  if (setup) return <Setup />
  if (fault && !me) return <main className="page"><Empty i="warn" title={say(fault)} act={<Btn k="p" i="refresh" onClick={() => void refresh()}>دوباره</Btn>} /></main>
  if (me === undefined) return <Loading />
  if (!session) return <Login done={refresh} />
  return <SessionContext key={session.me.id} value={session}><Routes><Route element={<Shell />}>
    <Route index element={<Dashboard />} />
    <Route path="products" element={<Products />} /><Route path="products/new" element={<ProductNew />} /><Route path="products/:id" element={<ProductEdit />} />
    <Route path="categories" element={<Categories />} /><Route path="collections" element={<Collections />} /><Route path="brands" element={<Brands />} /><Route path="colors" element={<Colors />} /><Route path="sizes" element={<Sizes />} /><Route path="attributes" element={<Attributes />} />
    <Route path="stock" element={<StockPage />} /><Route path="stock/moves" element={<Moves />} /><Route path="stock/count" element={<Count />} /><Route path="excel" element={<Excel />} />
    <Route path="purchases" element={<Purchases />} /><Route path="purchases/new" element={<PurchaseNew />} /><Route path="suppliers" element={<Suppliers />} /><Route path="expenses" element={<Expenses />} />
    <Route path="orders" element={<Orders />} /><Route path="orders/:id" element={<OrderPage />} /><Route path="in-store" element={<InStoreSale />} /><Route path="returns" element={<Returns />} />
    <Route path="customers" element={<Customers />} /><Route path="coupons" element={<Coupons />} /><Route path="reports" element={<Reports />} />
    <Route path="settings" element={<Settings />} /><Route path="settings/shipping" element={<Shipping />} /><Route path="settings/messages" element={<Messages />} /><Route path="staff" element={<StaffPage />} /><Route path="audit" element={<Audit />} /><Route path="account" element={<Account />} />
    <Route path="*" element={<Empty i="search" title="این صفحه پیدا نشد">نشانی را بررسی کنید یا از منو بروید.</Empty>} /></Route></Routes>
    {codeOpen && <Confirm phone={session.me.mfaEnabled} done={endCode} renew={() => void renew().catch(() => {})} />}{loginOpen && <Again done={again} leave={leave} />}</SessionContext>
}

/** A mistake in a page must not leave a white screen. */
class Broken extends Component<{ children: ReactNode }, { bad: boolean }> {
  override state = { bad: false }
  static getDerivedStateFromError() { return { bad: true } }
  override render() { return this.state.bad ? <main className="page"><Empty i="warn" title="این صفحه به خطا خورد" act={<Btn k="p" i="refresh" onClick={() => location.reload()}>باز کردن دوباره</Btn>}>چیزی که ذخیره کرده‌اید سر جایش است.</Empty></main> : this.props.children }
}
