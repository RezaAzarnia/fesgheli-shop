import qrcode from 'qrcode-generator'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { api, ApiError } from '../lib/api'
import { latin } from '../lib/format'
import { say } from '../lib/messages'
import { useWork } from '../lib/use'
import { Btn, Empty, Err, Inp, Loading } from '../ui/parts'
import { Entry } from './Login'

type InfoDto = { email: string; fullName: string; secret: string; otpauthUri: string }
/** Taken out of the address before anything else: it must not stay in the history or be copied with the address. */
const token = location.pathname === '/setup' ? location.hash.slice(1) : ''
if (token) history.replaceState(null, '', '/setup')
// Another link pasted over this one changes only the part behind the #, and the browser would load nothing.
addEventListener('hashchange', () => { if (location.pathname === '/setup' && location.hash) location.reload() })

const ask = () => api<InfoDto>('/admin/auth/setup/info', { method: 'POST', body: { token }, quiet: true })
/** The first request only gives this browser its mark; the second is the answered one. Once per page: two at a time would fetch two marks. */
const open = () => ask().catch((e: ApiError) => { if (e.code === 'SETUP_RETRY') return ask(); throw e })
let opened: Promise<InfoDto> | null = null

/** Made in this browser: the secret goes nowhere. */
function Qr({ text }: { text: string }) {
  const q = qrcode(0, 'M'); q.addData(text); q.make()
  const n = q.getModuleCount(), d = Array.from({ length: n * n }, (_, i) => q.isDark(Math.floor(i / n), i % n) ? `M${i % n + 4} ${Math.floor(i / n) + 4}h1v1h-1z` : '').join('')
  return <svg viewBox={`0 0 ${n + 8} ${n + 8}`} role="img" aria-label="رمزینه برای برنامه‌ی تأیید هویت" shapeRendering="crispEdges"><path d={d} fill="#2c2328" /></svg>
}

export default function Setup() {
  const [info, setInfo] = useState<InfoDto | null>(null), [fault, setFault] = useState<ApiError | null>(null), [codes, setCodes] = useState<string[] | null>(null), [password, setPassword] = useState(''), [again, setAgain] = useState(''), [code, setCode] = useState(''), [saved, setSaved] = useState(false), work = useWork(), go = useNavigate()
  useEffect(() => {
    let live = true
    opened ??= open()
    opened.then((x) => { if (live) setInfo(x) }, (e: ApiError) => { if (live) setFault(e) })
    return () => { live = false }
  }, [])
  const finish = () => work.run(async () => setCodes((await api<{ recoveryCodes: string[] }>('/admin/auth/setup/finish', { method: 'POST', body: { token, password, code }, quiet: true })).recoveryCodes))
  if (codes) return <Entry wide><h1>کدهای بازیابی</h1><p className="mu">اگر گوشی گم شود، با هر کدام یک بار وارد می‌شوید. فقط همین حالا دیده می‌شوند؛ روی کاغذ بنویسید و جای امنی بگذارید.</p><ul className="codes" style={{ margin: '14px 0' }}>{codes.map((c) => <li key={c}>{c}</li>)}</ul><label className="row" style={{ marginBottom: 14 }}><input type="checkbox" className="ck" checked={saved} onChange={(e) => setSaved(e.target.checked)} />کدها را نگه داشتم</label><Btn k="p" disabled={!saved} onClick={() => void go('/', { replace: true })}>رفتن به ورود</Btn></Entry>
  if (fault) return <Entry><Empty i="lock" title={say(fault)} act={fault.status === 0 || fault.status >= 500 ? <Btn i="refresh" onClick={() => location.reload()}>دوباره</Btn> : undefined}>{fault.code === 'SETUP_LINK_INVALID' || fault.status === 422 ? 'هر پیوند یک بار، روی یک مرورگر و تا ۴۸ ساعت کار می‌کند.' : null}</Empty></Entry>
  if (!info) return <Entry><Loading /></Entry>
  return <Entry wide><h1>سلام {info.fullName}</h1><p className="mu">گذرواژه‌ای بسازید و گوشی خود را وصل کنید. ایمیل شما: <span className="ltr">{info.email}</span></p><form className="col" noValidate onSubmit={(e) => { e.preventDefault(); void finish() }}>
    <input type="hidden" autoComplete="username" value={info.email} readOnly />
    <div className="g2"><Inp label="گذرواژه‌ی تازه" type="password" dir="ltr" autoComplete="new-password" autoFocus maxLength={128} value={password} set={setPassword} hint="دست‌کم ۱۲ نویسه" error={work.faults['password'] ?? work.faults['newPassword']} /><Inp label="تکرار گذرواژه" type="password" dir="ltr" autoComplete="new-password" maxLength={128} value={again} set={setAgain} error={again && again !== password ? 'با گذرواژه یکی نیست.' : undefined} /></div>
    <div className="keybox"><Qr text={info.otpauthUri} /><div className="col"><p>این رمزینه را با <b>Google Authenticator</b> یا برنامه‌ی مشابه بگیرید. اگر نشد، این کلید را دستی وارد کنید:</p><p className="secret0">{info.secret.match(/.{1,4}/g)?.join(' ')}</p></div></div>
    <Inp label="کد شش‌رقمی برنامه" dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} set={(v) => setCode(latin(v).replace(/\D/g, ''))} /><Err>{work.text}</Err><Btn type="submit" k="p" busy={work.busy} disabled={password.length < 12 || password !== again || code.length !== 6}>ساختن حساب</Btn></form></Entry>
}
