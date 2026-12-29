import { useState } from 'react'
import { api } from '../lib/api'
import { momentOf } from '../lib/format'
import { ROLE_NAMES, useSession } from '../lib/session'
import type { Device } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { Info } from '../ui/layers'
import { useTitle } from '../ui/guard'
import { Btn, Failed, Head, Icon, Inp, Loading, Tag } from '../ui/parts'
import { Trouble } from './shared'

const browser = (ua: string | null) => !ua ? 'مرورگر ناشناس' : `${/Edg\//.test(ua) ? 'اج' : /Firefox\//.test(ua) ? 'فایرفاکس' : /Chrome\//.test(ua) ? 'کروم' : /Safari\//.test(ua) ? 'سافاری' : 'مرورگر دیگر'}${/Android/.test(ua) ? ' روی اندروید' : /iPhone|iPad/.test(ua) ? ' روی آیفون یا آیپد' : /Windows/.test(ua) ? ' روی ویندوز' : /Mac OS/.test(ua) ? ' روی مک' : /Linux/.test(ua) ? ' روی لینوکس' : ''}`
export default function Account() {
  useTitle('حساب من')
  const { me, signOut } = useSession(), devices = useApi<Device[]>('/admin/me/sessions'), work = useWork(), pass = useWork(), fresh = useWork(), [old, setOld] = useState(''), [next, setNext] = useState(''), [again, setAgain] = useState(''), [codes, setCodes] = useState<string[] | null>(null)
  const change = () => pass.run(async () => { await api('/admin/auth/password', { method: 'POST', body: { currentPassword: old, newPassword: next } }); await signOut() }, 'گذرواژه عوض شد. دوباره وارد شوید.')
  return <><Head title="حساب من" text={<><span className="ltr">{me.email}</span>، {ROLE_NAMES[me.role] ?? me.role}</>}><Btn i="out" onClick={() => void work.run(() => signOut())}>خروج</Btn></Head><Trouble work={work} />
    <div className="setform"><form className="card" noValidate onSubmit={(e) => { e.preventDefault(); void change() }}><h2>تغییر گذرواژه</h2><input type="hidden" autoComplete="username" value={me.email} readOnly /><Inp label="گذرواژه‌ی فعلی" type="password" dir="ltr" autoComplete="current-password" maxLength={128} value={old} set={setOld} error={pass.faults['currentPassword']} /><div className="g2"><Inp label="گذرواژه‌ی تازه" type="password" dir="ltr" autoComplete="new-password" maxLength={128} value={next} set={setNext} hint="دست‌کم ۱۲ نویسه" error={pass.faults['newPassword'] ?? pass.faults['password']} /><Inp label="تکرار گذرواژه‌ی تازه" type="password" dir="ltr" autoComplete="new-password" maxLength={128} value={again} set={setAgain} error={again && again !== next ? 'با گذرواژه‌ی تازه یکی نیست.' : undefined} /></div>{pass.text && <p className="err" role="alert">{pass.text}</p>}<div className="row wrap"><Btn type="submit" k="p" busy={pass.busy} disabled={!old || next.length < 12 || next !== again}>تغییر گذرواژه</Btn><span className="mu sm">پس از تغییر، از همه‌ی دستگاه‌ها بیرون می‌آیید.</span></div></form>
      <section className="card"><h2>کدهای بازیابی</h2><p className="mu">اگر گوشی گم شود با این کدها وارد می‌شوید. ساختن کدهای تازه، کدهای قبلی را از کار می‌اندازد.</p>{fresh.text && <p className="err" role="alert">{fresh.text}</p>}<div><Btn i="key" busy={fresh.busy} onClick={() => void fresh.run(async () => setCodes((await api<{ recoveryCodes: string[] }>('/admin/auth/recovery-codes', { method: 'POST' })).recoveryCodes))}>ساختن کدهای تازه</Btn></div></section>
      <section className="card"><div className="ct"><h2 className="grow">دستگاه‌ها</h2><Btn k="s danger" onClick={() => void work.run(() => signOut(true))}>خروج از همه</Btn></div>{devices.error ? <Failed error={devices.error} retry={() => void devices.reload()} /> : !devices.data ? <Loading /> : <ul className="mini">{devices.data.map((d) => <li className="row" key={d.id}><Icon n={/Android|iPhone/.test(d.userAgent ?? '') ? 'phone' : 'grid'} /><span className="grow">{browser(d.userAgent)}<small className="mu" style={{ display: 'block' }}>آخرین بار {momentOf(d.lastSeenAt)}{d.ip && <span className="ltr"> {d.ip}</span>}</small></span>{d.current ? <Tag k="ok">همین دستگاه</Tag> : <Btn k="s" busy={work.busy} onClick={() => void work.run(() => api(`/admin/me/sessions/${d.id}`, { method: 'DELETE' }), 'آن دستگاه بیرون رفت').then(() => devices.reload())}>خروج</Btn>}</li>)}</ul>}</section></div>
    {codes && <Info title="کدهای بازیابی تازه" close={() => setCodes(null)} foot={<Btn k="p" onClick={() => setCodes(null)}>نوشتم</Btn>}><p>فقط همین حالا دیده می‌شوند. روی کاغذ بنویسید و جای امنی بگذارید.</p><ul className="codes">{codes.map((c) => <li key={c}>{c}</li>)}</ul></Info>}</>
}
