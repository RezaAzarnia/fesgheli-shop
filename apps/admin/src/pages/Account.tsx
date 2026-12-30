import qrcode from 'qrcode-generator'
import { useState } from 'react'
import { api, ApiError, unclear } from '../lib/api'
import { latin, momentOf } from '../lib/format'
import { ROLE_NAMES, useSession } from '../lib/session'
import type { Device } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { Info, Modal } from '../ui/layers'
import { useTitle } from '../ui/guard'
import { Btn, Failed, Head, Icon, Inp, Loading, Tag } from '../ui/parts'
import { CodeField, codeOk } from './Login'
import { Trouble } from './shared'

const browser = (ua: string | null) => !ua ? 'مرورگر ناشناس' : `${/Edg\//.test(ua) ? 'اج' : /Firefox\//.test(ua) ? 'فایرفاکس' : /Chrome\//.test(ua) ? 'کروم' : /Safari\//.test(ua) ? 'سافاری' : 'مرورگر دیگر'}${/Android/.test(ua) ? ' روی اندروید' : /iPhone|iPad/.test(ua) ? ' روی آیفون یا آیپد' : /Windows/.test(ua) ? ' روی ویندوز' : /Mac OS/.test(ua) ? ' روی مک' : /Linux/.test(ua) ? ' روی لینوکس' : ''}`
export default function Account() {
  useTitle('حساب من')
  const { me, signOut } = useSession(), devices = useApi<Device[]>('/admin/me/sessions'), work = useWork(), pass = useWork(), [old, setOld] = useState(''), [next, setNext] = useState(''), [again, setAgain] = useState('')
  const change = () => pass.run(async () => { await api('/admin/auth/password', { method: 'POST', body: { currentPassword: old, newPassword: next } }); await signOut() }, 'گذرواژه عوض شد. دوباره وارد شوید.')
  return <><Head title="حساب من" text={<><span className="ltr">{me.email}</span>، {ROLE_NAMES[me.role] ?? me.role}</>}><Btn i="out" onClick={() => void work.run(() => signOut())}>خروج</Btn></Head><Trouble work={work} />
    <div className="setform"><form className="card" noValidate onSubmit={(e) => { e.preventDefault(); void change() }}><h2>تغییر گذرواژه</h2><input type="hidden" autoComplete="username" value={me.email} readOnly /><Inp label="گذرواژه‌ی فعلی" type="password" dir="ltr" autoComplete="current-password" maxLength={128} value={old} set={setOld} error={pass.faults['currentPassword']} /><div className="g2"><Inp label="گذرواژه‌ی تازه" type="password" dir="ltr" autoComplete="new-password" maxLength={128} value={next} set={setNext} hint="دست‌کم ۱۲ نویسه" error={pass.faults['newPassword'] ?? pass.faults['password']} /><Inp label="تکرار گذرواژه‌ی تازه" type="password" dir="ltr" autoComplete="new-password" maxLength={128} value={again} set={setAgain} error={again && again !== next ? 'با گذرواژه‌ی تازه یکی نیست.' : undefined} /></div>{pass.text && <p className="err" role="alert">{pass.text}</p>}<div className="row wrap"><Btn type="submit" k="p" busy={pass.busy} disabled={!old || next.length < 12 || next !== again}>تغییر گذرواژه</Btn><span className="mu sm">پس از تغییر، از همه‌ی دستگاه‌ها بیرون می‌آیید.</span></div></form>
      <SecondFactor changed={() => void devices.reload()} />
      <section className="card"><div className="ct"><h2 className="grow">دستگاه‌ها</h2><Btn k="s danger" onClick={() => void work.run(() => signOut(true))}>خروج از همه</Btn></div>{devices.error ? <Failed error={devices.error} retry={() => void devices.reload()} /> : !devices.data ? <Loading /> : <ul className="mini">{devices.data.map((d) => <li className="row" key={d.id}><Icon n={/Android|iPhone/.test(d.userAgent ?? '') ? 'phone' : 'grid'} /><span className="grow">{browser(d.userAgent)}<small className="mu" style={{ display: 'block' }}>آخرین بار {momentOf(d.lastSeenAt)}{d.ip && <>، <bdi dir="ltr">{d.ip}</bdi></>}</small></span>{d.current ? <Tag k="ok">همین دستگاه</Tag> : <Btn k="s" busy={work.busy} onClick={() => void work.run(() => api(`/admin/me/sessions/${d.id}`, { method: 'DELETE' }), 'آن دستگاه بیرون رفت').then(() => devices.reload())}>خروج</Btn>}</li>)}</ul>}</section></div></>
}

/** Made in this browser: the secret goes nowhere. */
function Qr({ text }: { text: string }) {
  const q = qrcode(0, 'M'); q.addData(text); q.make()
  const n = q.getModuleCount(), d = Array.from({ length: n * n }, (_, i) => q.isDark(Math.floor(i / n), i % n) ? `M${i % n + 4} ${Math.floor(i / n) + 4}h1v1h-1z` : '').join('')
  return <svg viewBox={`0 0 ${n + 8} ${n + 8}`} role="img" aria-label="رمزینه برای برنامه‌ی تأیید هویت" shapeRendering="crispEdges"><path d={d} fill="#2c2328" /></svg>
}

/** A choice of each person. Off, the e-mail and the password are enough. */
function SecondFactor({ changed }: { changed: () => void }) {
  const { me, renew } = useSession(), work = useWork(), [key, setKey] = useState<{ secret: string; otpauthUri: string } | null>(null), [off, setOff] = useState(false), [code, setCode] = useState(''), [codes, setCodes] = useState<string[] | null>(null)
  const close = () => { setKey(null); setOff(false); setCode(''); work.clear() }
  /** The answer is lost, or another window was faster: what is shown must be what the server has, or somebody deletes a phone that is needed. */
  const ask = <T,>(path: string, body?: object) => api<T>(`/admin/auth/${path}`, { method: 'POST', body }).catch(async (e: unknown) => { if (unclear(e) || (e instanceof ApiError && e.code === 'INVALID_STATE')) await renew().catch(() => {}); throw e })
  const adding = key && !me.mfaEnabled, removing = off && me.mfaEnabled
  const begin = () => work.run(async () => { setCode(''); setOff(false); setKey(await ask('second-factor')) })
  const enable = () => work.run(async () => { const r = await ask<{ recoveryCodes: string[] }>('second-factor/enable', { code }); close(); setCodes(r.recoveryCodes); await renew(); changed() })
  const disable = () => work.run(async () => { await ask('second-factor/disable', { code }); close(); await renew() }, 'ورود دومرحله‌ای خاموش شد')
  const fresh = () => work.run(async () => setCodes((await ask<{ recoveryCodes: string[] }>('recovery-codes')).recoveryCodes))
  return <section className="card"><div className="ct"><h2 className="grow">ورود دومرحله‌ای</h2><Tag k={me.mfaEnabled ? 'ok' : ''}>{me.mfaEnabled ? 'روشن' : 'خاموش'}</Tag></div>
    <p className="mu">{me.mfaEnabled ? 'هنگام ورود، پس از گذرواژه کد برنامه‌ی گوشی هم پرسیده می‌شود. اگر گوشی گم شود با کدهای بازیابی وارد می‌شوید؛ ساختن کدهای تازه، قبلی‌ها را از کار می‌اندازد.' : 'اختیاری است. اگر روشنش کنید، هنگام ورود پس از گذرواژه کد یک برنامه‌ی گوشی هم پرسیده می‌شود؛ پس کسی که فقط گذرواژه‌ی شما را بداند وارد نمی‌شود.'}</p>{!adding && !removing && work.text && <p className="err" role="alert">{work.text}</p>}
    <div className="row wrap">{me.mfaEnabled ? <><Btn i="key" busy={work.busy} onClick={() => void fresh()}>ساختن کدهای تازه</Btn><Btn k="t" onClick={() => { close(); setOff(true) }}>خاموش کردن</Btn></> : <Btn i="phone" busy={work.busy} onClick={() => void begin()}>روشن کردن</Btn>}</div>
    {adding && <Modal title="وصل کردن گوشی" yes="روشن شود" busy={work.busy} off={code.length !== 6} error={work.text} close={close} save={() => enable().then(() => {})}><div className="keybox"><Qr text={key.otpauthUri} /><div className="col"><p>این رمزینه را با <b>Google Authenticator</b> یا برنامه‌ی مشابه بگیرید. اگر نشد، این کلید را دستی وارد کنید:</p><p className="secret0">{key.secret.match(/.{1,4}/g)?.join(' ')}</p></div></div><Inp label="کد شش‌رقمی برنامه" dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} set={(v) => setCode(latin(v).replace(/\D/g, ''))} /><p className="mu sm">دستگاه‌های دیگرتان بیرون می‌آیند و باید دوباره وارد شوند.</p></Modal>}
    {removing && <Modal title="خاموش کردن ورود دومرحله‌ای" yes="خاموش شود" danger busy={work.busy} off={!codeOk(code)} error={work.text} close={close} save={() => disable().then(() => {})}><p>پس از آن، ایمیل و گذرواژه برای ورود کافی است.</p><CodeField value={code} set={setCode} /></Modal>}
    {codes && <Info title="کدهای بازیابی" close={() => setCodes(null)} foot={<Btn k="p" onClick={() => setCodes(null)}>نوشتم</Btn>}><p>اگر گوشی گم شود، با هر کدام یک بار وارد می‌شوید. فقط همین حالا دیده می‌شوند؛ روی کاغذ بنویسید و جای امنی بگذارید.</p><ul className="codes">{codes.map((c) => <li key={c}>{c}</li>)}</ul></Info>}</section>
}
