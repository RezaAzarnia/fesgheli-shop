import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { api, ApiError } from '../lib/api'
import { say } from '../lib/messages'
import { useWork } from '../lib/use'
import { Btn, Empty, Err, Inp, Loading } from '../ui/parts'
import { Entry } from './Login'

type InfoDto = { email: string; fullName: string }
/** Taken out of the address before anything else: it must not stay in the history or be copied with the address. */
const token = location.pathname === '/setup' ? location.hash.slice(1) : ''
if (token) history.replaceState(null, '', '/setup')
// Another link pasted over this one changes only the part behind the #, and the browser would load nothing.
addEventListener('hashchange', () => { if (location.pathname === '/setup' && location.hash) location.reload() })

const ask = () => api<InfoDto>('/admin/auth/setup/info', { method: 'POST', body: { token }, quiet: true })
/** The first request only gives this browser its mark; the second is the answered one. Once per page: two at a time would fetch two marks. */
const open = () => ask().catch((e: ApiError) => { if (e.code === 'SETUP_RETRY') return ask(); throw e })
let opened: Promise<InfoDto> | null = null

export default function Setup() {
  const [info, setInfo] = useState<InfoDto | null>(null), [fault, setFault] = useState<ApiError | null>(null), [ready, setReady] = useState(false), [password, setPassword] = useState(''), [again, setAgain] = useState(''), work = useWork(), go = useNavigate()
  useEffect(() => {
    let live = true
    opened ??= open()
    opened.then((x) => { if (live) setInfo(x) }, (e: ApiError) => { if (live) setFault(e) })
    return () => { live = false }
  }, [])
  const finish = () => work.run(async () => { await api('/admin/auth/setup/finish', { method: 'POST', body: { token, password }, quiet: true }); setReady(true) })
  if (fault) return <Entry><Empty i="lock" title={say(fault)} act={fault.status === 0 || fault.status >= 500 ? <Btn i="refresh" onClick={() => location.reload()}>دوباره</Btn> : undefined}>{fault.code === 'SETUP_LINK_INVALID' || fault.status === 422 ? 'هر پیوند یک بار، روی یک مرورگر و تا ۴۸ ساعت کار می‌کند.' : null}</Empty></Entry>
  if (!info) return <Entry><Loading /></Entry>
  if (ready) return <Entry><h1>حساب آماده است</h1><p className="mu">از این پس با ایمیل <span className="ltr">{info.email}</span> و همین گذرواژه وارد می‌شوید.</p><Btn k="p" onClick={() => void go('/', { replace: true })}>رفتن به ورود</Btn></Entry>
  return <Entry><h1>سلام {info.fullName}</h1><p className="mu">برای ورود یک گذرواژه انتخاب کنید. ایمیل شما: <span className="ltr">{info.email}</span></p><form className="col" noValidate onSubmit={(e) => { e.preventDefault(); void finish() }}>
    <input type="hidden" autoComplete="username" value={info.email} readOnly />
    <Inp label="گذرواژه‌ی تازه" type="password" dir="ltr" autoComplete="new-password" autoFocus maxLength={128} value={password} set={setPassword} hint="دست‌کم ۱۲ نویسه. چند کلمه‌ی بی‌ربط کنار هم خوب است." error={work.faults['password']} /><Inp label="تکرار گذرواژه" type="password" dir="ltr" autoComplete="new-password" maxLength={128} value={again} set={setAgain} error={again && again !== password ? 'با گذرواژه یکی نیست.' : undefined} />
    <Err>{work.text}</Err><Btn type="submit" k="p" busy={work.busy} disabled={password.length < 12 || password !== again}>ساختن حساب</Btn></form></Entry>
}
