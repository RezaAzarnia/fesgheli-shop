import { useState } from 'react'
import { api } from '../lib/api'
import { dateOf, fa, momentOf } from '../lib/format'
import { ROLE_NAMES, useSession } from '../lib/session'
import type { Role, Staff } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { Info, MenuBtn, Modal } from '../ui/layers'
import { useTitle } from '../ui/guard'
import { Btn, Failed, Head, Icon, Inp, Loading, Note, Sel, Tabs, Tag } from '../ui/parts'
import { useToast } from '../ui/toast'
import { flip } from './product-form'

const STATUS = { ACTIVE: ['ok', 'فعال'], INVITED: ['wait', 'منتظر ساخت حساب'], SUSPENDED: ['bad', 'بسته'] } as const
type Invited = { staff: Staff; setupToken: string; setupExpiresAt: string }
type Open = { t: 'role' | 'suspend' | 'reset'; s: Staff }
export default function StaffPage() {
  useTitle('کاربران و دسترسی')
  const { me, can } = useSession(), [tab, setTab] = useState<'staff' | 'roles'>('staff'), list = useApi<Staff[]>('/admin/staff'), roles = useApi<Role[]>(can('roles.manage') ? '/admin/roles' : null), [invite, setInvite] = useState(false), [open, setOpen] = useState<Open | null>(null), [link, setLink] = useState<Invited | null>(null)
  const done = (x?: Invited) => { setInvite(false); setOpen(null); if (x) setLink(x); void list.reload(); void roles.reload() }
  if (!list.data) return list.error ? <Failed error={list.error} retry={() => void list.reload()} /> : <Loading />
  return <><Head title="کاربران و دسترسی" text="هر همکار با حساب خودش وارد می‌شود. تغییر این صفحه تأیید دوباره می‌خواهد.">{tab === 'staff' && <Btn k="p" i="plus" onClick={() => setInvite(true)}>دعوت همکار</Btn>}</Head>
    {can('roles.manage') && <div className="tool glass"><Tabs label="بخش" value={tab} set={setTab} list={[['staff', 'همکاران', list.data.length], ['roles', 'نقش‌ها']] as const} /></div>}
    {tab === 'staff' ? <div className="card flat"><table className="tb li"><thead><tr><th>نام</th><th>نقش</th><th>از</th><th>وضعیت</th><th><span className="sr">کارها</span></th></tr></thead><tbody>{list.data.map((s) => <tr key={s.id}><td className="f"><b>{s.fullName}</b>{s.id === me.id && <span className="mu sm"> (شما)</span>}<small className="mu" style={{ display: 'block' }}><bdi dir="ltr">{s.email}</bdi></small></td><td>{ROLE_NAMES[s.roleCode] ?? s.roleCode}</td><td className="mu sm hide">{dateOf(s.createdAt)}</td><td><Tag k={STATUS[s.status][0]}>{STATUS[s.status][1]}</Tag></td><td className="mm">{s.id !== me.id && <MenuBtn name={`کارهای ${s.fullName}`} items={[{ t: 'تغییر نقش', i: 'key', go: () => setOpen({ t: 'role', s }) }, { t: s.status === 'SUSPENDED' ? 'باز کردن حساب با پیوند تازه' : 'پیوند تازه برای ورود', i: 'refresh', go: () => setOpen({ t: 'reset', s }) }, s.status !== 'SUSPENDED' && { t: 'بستن حساب', i: 'lock', danger: true, go: () => setOpen({ t: 'suspend', s }) }]}><Icon n="dots" /></MenuBtn>}</td></tr>)}</tbody></table></div>
      : !roles.data ? roles.error ? <Failed error={roles.error} retry={() => void roles.reload()} /> : <Loading /> : <div className="stack16">{roles.data.map((r) => <RoleCard key={r.code} r={r} done={() => void roles.reload()} />)}</div>}
    {invite && <Invite close={() => setInvite(false)} done={done} />}{open && <Change {...open} close={() => setOpen(null)} done={done} />}{link && <Link x={link} close={() => setLink(null)} />}</>
}
const choices = Object.entries(ROLE_NAMES)
function Invite({ close, done }: { close: () => void; done: (x: Invited) => void }) {
  const [email, setEmail] = useState(''), [name, setName] = useState(''), [role, setRole] = useState(''), work = useWork()
  return <Modal title="دعوت همکار" yes="ساختن پیوند" busy={work.busy} off={!email.includes('@') || name.trim().length < 2 || !role} error={work.text} close={close} save={() => work.run(async () => done(await api<Invited>('/admin/staff', { method: 'POST', body: { email: email.trim(), fullName: name.trim(), role } }))).then(() => {})}><Inp label="نام و نام خانوادگی" maxLength={100} value={name} set={setName} error={work.faults['fullName']} /><Inp label="ایمیل" dir="ltr" type="email" maxLength={254} value={email} set={setEmail} error={work.faults['email']} /><Sel label="نقش" value={role} set={setRole} empty="انتخاب کنید" options={choices} error={work.faults['role']} />{role === 'owner' && <Note k="w" i="warn">مالک به همه‌چیز دسترسی دارد، حتی به بستن حساب دیگران.</Note>}</Modal>
}
const TEXT = { role: ['تغییر نقش', 'ذخیره'], suspend: ['بستن حساب', 'حساب بسته شود'], reset: ['پیوند تازه برای ورود', 'ساختن پیوند'] } as const
function Change({ t, s, close, done }: Open & { close: () => void; done: (x?: Invited) => void }) {
  const [role, setRole] = useState(s.roleCode), [reason, setReason] = useState(''), work = useWork()
  const save = () => work.run(async () => {
    if (t === 'role') { await api(`/admin/staff/${s.id}/role`, { method: 'PUT', body: { role, version: s.version } }); done() }
    else if (t === 'suspend') { await api(`/admin/staff/${s.id}/suspend`, { method: 'POST', body: { reason: reason.trim(), version: s.version } }); done() }
    else done(await api<Invited>(`/admin/staff/${s.id}/reset-access`, { method: 'POST', body: { reason: reason.trim(), version: s.version } }))
  }, t === 'role' ? 'نقش عوض شد' : t === 'suspend' ? 'حساب بسته شد' : undefined).then(() => {})
  return <Modal title={TEXT[t][0]} yes={TEXT[t][1]} danger={t === 'suspend'} sub={s.fullName} busy={work.busy} off={t === 'role' ? role === s.roleCode : reason.trim().length < 3} error={work.text} close={close} save={save}>{t === 'role' ? <Sel label="نقش" value={role} set={setRole} options={choices} /> : <><p>{t === 'suspend' ? 'همین حالا از همه‌ی دستگاه‌ها بیرون می‌آید و دیگر نمی‌تواند وارد شود.' : 'گذرواژه و برنامه‌ی تأیید قبلی از کار می‌افتد و باید با پیوند تازه حساب را دوباره بسازد.'}</p><Inp label="دلیل" maxLength={300} value={reason} set={setReason} hint="در سابقه‌ی کارها می‌ماند." /></>}</Modal>
}
function Link({ x, close }: { x: Invited; close: () => void }) {
  const tell = useToast(), text = `${location.origin}/setup#${x.setupToken}`
  return <Info title="پیوند ساخت حساب" close={close} foot={<><Btn k="p" i="copy" onClick={() => void navigator.clipboard.writeText(text).then(() => tell('پیوند کپی شد'), () => tell('مرورگر اجازه‌ی کپی نداد. پیوند را دستی انتخاب کنید.', true))}>کپی پیوند</Btn><Btn k="t" onClick={close}>بستن</Btn></>}><p>این پیوند را خصوصی به {x.staff.fullName} بدهید. فقط همین حالا دیده می‌شود و تا {momentOf(x.setupExpiresAt)} کار می‌کند.</p><p className="secret0">{text}</p></Info>
}

/** Only what has a page or an action today. Rights of later phases are neither shown nor touched. */
const RIGHTS: readonly (readonly [string, string])[] = [['dashboard.read', 'دیدن داشبورد'], ['catalog.read', 'دیدن محصول‌ها'], ['catalog.write', 'ساختن و ویرایش محصول'], ['catalog.publish', 'انتشار و بایگانی'], ['catalog.import', 'ورود و خروج اکسل'], ['prices.write', 'تغییر قیمت فروش'], ['costs.read', 'دیدن قیمت خرید'], ['costs.write', 'تغییر قیمت خرید'], ['inventory.read', 'دیدن موجودی'], ['inventory.adjust', 'اصلاح موجودی و انبارگردانی'], ['settings.write', 'تنظیمات فروشگاه'], ['audit.read', 'دیدن سابقه‌ی کارها']]
function RoleCard({ r, done }: { r: Role; done: () => void }) {
  const [draft, setDraft] = useState<string[] | null>(null), work = useWork(), now = draft ?? r.permissions, dirty = !!draft && [...draft].sort().join() !== [...r.permissions].sort().join(), owner = r.code === 'owner', later = r.permissions.filter((p) => !RIGHTS.some(([k]) => k === p)).length
  return <section className="card"><div className="ct"><h2>{ROLE_NAMES[r.code] ?? r.name}</h2><span className="mu">{r.staffCount ? `${fa(r.staffCount)} نفر` : 'بدون کاربر'}</span></div>{owner ? <p className="mu">مالک همه‌ی دسترسی‌ها را دارد و این عوض نمی‌شود.</p> : <><div className="permg">{RIGHTS.map(([k, t]) => <label className="row" key={k}><input type="checkbox" className="ck" checked={now.includes(k)} disabled={work.busy} onChange={() => setDraft(flip(now, k))} />{t}</label>)}</div>{later > 0 && <p className="mu sm" style={{ marginTop: 8 }}>{fa(later)} دسترسی دیگر برای بخش‌هایی است که هنوز ساخته نشده‌اند.</p>}{work.text && <p className="err" role="alert">{work.text}</p>}
    {dirty && <div className="actrow" style={{ marginTop: 12 }}><Btn k="p s" busy={work.busy} onClick={() => void work.run(() => api(`/admin/roles/${r.code}/permissions`, { method: 'PUT', body: { expected: r.permissions, permissions: draft } }), 'دسترسی‌ها ذخیره شد').then((ok) => { if (ok) setDraft(null); done() })}>ذخیره‌ی دسترسی‌ها</Btn><Btn k="t s" onClick={() => setDraft(null)}>برگرداندن</Btn></div>}</>}</section>
}
