import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../lib/api'
import { latin } from '../lib/format'
import { useWork } from '../lib/use'
import { useDialog } from '../ui/dialog'
import { Logo } from '../shell/Logo'
import { Btn, Err, Fld, Inp } from '../ui/parts'

export const codeOk = (c: string) => /^\d{6}$|^[A-Za-z2-7]{5}-?[A-Za-z2-7]{5}$/.test(c)
export const CodeField = ({ value, set, error }: { value: string; set: (v: string) => void; error?: string }) => <Fld label="کد" error={error} hint="شش رقم برنامه، یا یکی از کدهای بازیابی"><input className="inp code0" data-first dir="ltr" autoComplete="one-time-code" inputMode="text" maxLength={11} value={value} onChange={(e) => set(latin(e.target.value).trim())} /></Fld>

/** Behind the glass lie pictures the shop really shows; an empty shop has only its light. */
export function Entry({ wide, over, children }: { wide?: boolean; over?: boolean; children: React.ReactNode }) {
  const [pics, setPics] = useState<string[]>([])
  useEffect(() => {
    const stop = new AbortController()
    api<{ items: { pictures: { sources: { width: number; url: string }[] }[] }[] }>('/products?pageSize=12', { quiet: true, signal: stop.signal }).then((r) => setPics(r.items.flatMap((p) => p.pictures[0]?.sources.at(-1)?.url ?? []).slice(0, 10)), () => {})
    return () => stop.abort()
  }, [])
  return <div className="bare"><div className="light" aria-hidden="true"><i /><i /><i /></div><main id={over ? undefined : 'view'}><div className="page login">{pics.length >= 10 && <div className="mosaic" aria-hidden="true">{[0, 1, 2, 3, 4].map((k) => <div key={k}><img src={pics[k]} alt="" /><img src={pics[k + 5]} alt="" /></div>)}</div>}
    <section className={`logcard glass ${wide ? 'wide' : ''}`}><Logo />{children}</section></div></main></div>
}

/** The session has ended under an open page. It covers that page, so nobody else reads it, and what was typed there stays. */
export function Again({ done, leave }: { done: () => Promise<void>; leave: () => void }) {
  return createPortal(<div className="again" role="dialog" aria-modal="true" aria-label="دوباره وارد شوید" ref={useDialog(() => {})}><Login done={done} leave={leave} /></div>, document.body)
}
export default function Login({ done, leave }: { done: () => Promise<void>; leave?: () => void }) {
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [ticket, setTicket] = useState<string | null>(null), [code, setCode] = useState(''), work = useWork()
  useEffect(() => { const was = document.title; document.title = 'ورود، مدیریت فسقلی'; return () => { document.title = was } }, [])
  const first = () => work.run(async () => { const t = await api<{ ticket?: string }>('/admin/auth/login', { method: 'POST', body: { email: email.trim(), password }, quiet: true }); setPassword(''); if (t.ticket) setTicket(t.ticket); else await done() })
  const second = async () => {
    const ok = await work.run(async () => { await api('/admin/auth/mfa', { method: 'POST', body: { code, ticket }, quiet: true }); await done() })
    if (!ok) setCode('')
  }
  const back = work.error?.code === 'LOGIN_EXPIRED'
  return <Entry over={!!leave}>{ticket === null || back
    ? <><h1>ورود به پنل</h1><p className="mu">{leave ? 'زمان ورودتان گذشته است. دوباره وارد شوید؛ هرچه در این صفحه نوشته‌اید سر جایش می‌ماند.' : 'با ایمیل و گذرواژه‌ی خودتان وارد شوید.'}</p><form className="col" noValidate onSubmit={(e) => { e.preventDefault(); if (back) { setTicket(null); work.clear() } void first() }}><Inp label="ایمیل" type="email" dir="ltr" autoComplete="username" autoFocus maxLength={254} value={email} set={setEmail} /><Inp label="گذرواژه" type="password" dir="ltr" autoComplete="current-password" maxLength={128} value={password} set={setPassword} /><Err>{work.text}</Err><Btn type="submit" k="p" busy={work.busy} disabled={!email.trim() || !password}>ورود</Btn></form><details className="mu sm" style={{ marginTop: 12 }}><summary>گذرواژه را فراموش کرده‌ام</summary><p>اگر همکار هستید، از مالک فروشگاه پیوند تازه بگیرید. اگر مالک هستید، روی رایانه‌ی فروشگاه فایل <span className="ltr">owner-reset</span> را اجرا کنید.</p></details></>
    : <><h1>کد تأیید</h1><p className="mu">کد برنامه‌ی تأیید هویت روی گوشی را بنویسید.</p><form className="col" noValidate onSubmit={(e) => { e.preventDefault(); void second() }}><CodeField key={ticket} value={code} set={setCode} /><Err>{work.text}</Err><Btn type="submit" k="p" busy={work.busy} disabled={!codeOk(code)}>ورود</Btn><Btn k="t" onClick={() => { setTicket(null); setCode(''); work.clear() }}>برگشت</Btn></form></>}{leave && <Btn k="t" onClick={() => { if (confirm('نوشته‌های ذخیره‌نشده‌ی این صفحه از بین می‌رود. ادامه می‌دهید؟')) leave() }}>با حساب دیگری وارد می‌شوم</Btn>}</Entry>
}
