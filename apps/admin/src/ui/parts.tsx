import { type ButtonHTMLAttributes, type CSSProperties, type InputHTMLAttributes, type ReactNode, useId } from 'react'
import { Link } from 'react-router'
import { fa, irrToToman } from '../lib/format'
import { ApiError } from '../lib/api'
import { say } from '../lib/messages'
import { type IconName, PATHS } from './paths'

export const Icon = ({ n, s = 18 }: { n: IconName; s?: number }) => <svg className={n === 'dots' ? 'ic fat' : 'ic'} viewBox="0 0 24 24" width={s} height={s} aria-hidden="true"><path d={PATHS[n]} /></svg>

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { i?: IconName; k?: string; busy?: boolean }
/** k: p main, s small, t text only, soft, danger. While busy it cannot be pressed twice. */
export const Btn = ({ i, k = '', busy, children, disabled, ...rest }: BtnProps) => <button type="button" {...rest} className={`btn ${k}`} disabled={disabled || busy} aria-busy={busy || undefined}>{busy ? <span className="spin" aria-hidden="true" /> : i && <Icon n={i} />}<span>{children}</span></button>
export const Go = ({ to, i, k = '', children }: { to: string; i?: IconName; k?: string; children: ReactNode }) => <Link to={to} className={`btn ${k}`}>{i && <Icon n={i} />}<span>{children}</span></Link>
export const Ib = ({ name, i, s, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { name: string; i: IconName; s?: number }) => <button type="button" {...rest} className={`ib ${rest.className ?? ''}`} aria-label={name} title={name}><Icon n={i} s={s} /></button>

export function Fld({ label, hint, error, children, className = '' }: { label: ReactNode; hint?: ReactNode; error?: string | undefined; children: ReactNode; className?: string }) {
  return <label className={`fld ${className}`}><span>{label}</span>{children}{error ? <small className="err" role="alert">{error}</small> : hint && <small>{hint}</small>}</label>
}
type InpProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & { label: ReactNode; hint?: ReactNode; error?: string | undefined; value: string; set: (v: string) => void; secret?: boolean }
export function Inp({ label, hint, error, value, set, secret, className, ...rest }: InpProps) {
  return <Fld label={label} hint={hint} error={error} className={secret ? 'secret' : ''}><input {...rest} className={`inp ${error ? 'bad' : ''} ${className ?? ''}`} value={value} aria-invalid={!!error || undefined} onChange={(e) => set(e.target.value)} /></Fld>
}
export function Area({ label, hint, error, value, set, ...rest }: { label: string; hint?: string; error?: string | undefined; value: string; set: (v: string) => void; maxLength?: number; placeholder?: string; rows?: number }) {
  return <Fld label={label} hint={hint} error={error}><textarea {...rest} className={`inp ${error ? 'bad' : ''}`} value={value} onChange={(e) => set(e.target.value)} /></Fld>
}
export type Option = readonly [value: string, label: string]
export function Sel({ label, hint, error, value, set, options, empty, disabled }: { label: ReactNode; hint?: string; error?: string | undefined; value: string; set: (v: string) => void; options: readonly Option[]; empty?: string; disabled?: boolean }) {
  return <Fld label={label} hint={hint} error={error}><select className={`inp ${error ? 'bad' : ''}`} value={value} disabled={disabled} onChange={(e) => set(e.target.value)}>{empty !== undefined && <option value="">{empty}</option>}{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></Fld>
}
export function Tog({ on, set, disabled, children }: { on: boolean; set: (v: boolean) => void; disabled?: boolean; children: ReactNode }) {
  return <label className="row"><input type="checkbox" className="tog" checked={on} disabled={disabled} onChange={(e) => set(e.target.checked)} />{children}</label>
}
export const Chip = ({ on, set, children, disabled }: { on: boolean; set: () => void; children: ReactNode; disabled?: boolean }) => <button type="button" className="chip" aria-pressed={on} disabled={disabled} onClick={set}>{children}</button>
export function Chips({ label, children }: { label: string; children: ReactNode }) {
  const id = useId()
  return <div className="fld"><span id={id}>{label}</span><div className="chips" role="group" aria-labelledby={id}>{children}</div></div>
}
export const Tabs = <K extends string>({ label, value, set, list }: { label: string; value: K; set: (k: K) => void; list: readonly (readonly [K, string, number?])[] }) =>
  <div className="tabs flat" role="group" aria-label={label}>{list.map(([k, t, n]) => <button type="button" key={k} className={k === value ? 'on' : ''} aria-pressed={k === value} onClick={() => set(k)}>{t}{n !== undefined && <> <small>{fa(n)}</small></>}</button>)}</div>
export const Seg = <K extends string>({ label, value, set, list, big }: { label: string; value: K; set: (k: K) => void; list: readonly (readonly [K, string])[]; big?: boolean }) =>
  <div className={big ? 'seg big' : 'seg'} role="group" aria-label={label}>{list.map(([k, t]) => <button type="button" key={k} className={k === value ? 'on' : ''} aria-pressed={k === value} onClick={() => set(k)}>{t}</button>)}</div>
export const Search = ({ value, set, label, placeholder }: { value: string; set: (v: string) => void; label: string; placeholder: string }) => <label className="sbox"><Icon n="search" /><input className="inp" type="search" value={value} maxLength={100} placeholder={placeholder} aria-label={label} onChange={(e) => set(e.target.value)} /></label>

export const Money = ({ irr }: { irr: string }) => <span className="mo">{irrToToman(irr)}<small>تومان</small></span>
const size = (px: number) => ({ '--s': `${px}px` }) as CSSProperties
export const Pic = ({ url, s = 48, alt = '' }: { url: string | null | undefined; s?: number; alt?: string }) => url ? <img className="ph" src={url} alt={alt} width={s} height={s} loading="lazy" style={size(s)} /> : <span className="ph none" style={size(s)}><Icon n="image" s={Math.round(s * 0.42)} /></span>
export const Swatch = ({ hex, s = 16 }: { hex: string; s?: number }) => <span className="sw" style={{ '--c': hex, '--w': `${s}px` } as CSSProperties} />
const TONE = { PUBLISHED: ['ok', 'منتشرشده'], DRAFT: ['wait', 'پیش‌نویس'], ARCHIVED: ['mute', 'بایگانی'] } as const
export const State = ({ s }: { s: keyof typeof TONE }) => <Tag k={TONE[s][0]}>{TONE[s][1]}</Tag>
export const Tag = ({ k, children }: { k: string; children: ReactNode }) => <span className={`st ${k}`}><i />{children}</span>

export function Head({ title, up, text, children }: { title: ReactNode; up?: { to: string; name: string }; text?: ReactNode; children?: ReactNode }) {
  return <>{up && <div className="sect"><nav className="crumb" aria-label="مسیر"><Link to="/">داشبورد</Link><Icon n="next" s={13} /><Link to={up.to}>{up.name}</Link></nav></div>}
    <div className="head"><h1>{title}</h1>{children && <div className="acts">{children}</div>}{text && <p>{text}</p>}</div></>
}
export const Note = ({ i = 'eye', k = '', children }: { i?: IconName; k?: string; children: ReactNode }) => <p className={`note ${k}`}><Icon n={i} /><span>{children}</span></p>
export const Empty = ({ i, title, children, act }: { i: IconName; title: string; children?: ReactNode; act?: ReactNode }) => <div className="empty"><Icon n={i} s={28} /><b>{title}</b>{children && <span>{children}</span>}{act}</div>
export const Loading = () => <div className="wait0" role="status"><span className="spin" aria-hidden="true" /><span className="sr">در حال بارگذاری</span></div>
export const Failed = ({ error, retry }: { error: ApiError; retry: () => void }) => <div className="card"><Empty i="warn" title={say(error)} act={error.status === 403 ? undefined : <Btn i="refresh" onClick={retry}>دوباره</Btn>}>{error.requestId && error.status >= 500 && <span className="ltr sm">{error.requestId}</span>}</Empty></div>
export const Err = ({ children }: { children: ReactNode }) => children ? <p className="err" role="alert">{children}</p> : null
export function Pager({ page, size: per, total, set }: { page: number; size: number; total: number; set: (p: number) => void }) {
  const last = Math.max(1, Math.ceil(total / per))
  return <div className="row foot"><span className="mu sm">{total ? `${fa((page - 1) * per + 1)} تا ${fa(Math.min(total, page * per))} از ${fa(total)}` : ''}</span>{last > 1 && <span className="row end"><Btn k="s" disabled={page <= 1} onClick={() => set(page - 1)}>قبلی</Btn><span className="sm">{fa(page)} از {fa(last)}</span><Btn k="s" disabled={page >= last} onClick={() => set(page + 1)}>بعدی</Btn></span>}</div>
}
/** One share of a whole, as an open ring that fills from right to left. */
export function Ring({ x, size: s = 168, w = 15, color, track, name, children }: { x: number; size?: number; w?: number; color: string; track: string; name: string; children: ReactNode }) {
  const r = (s - w) / 2, c = 2 * Math.PI * r, arc = 0.76, o = { cx: s / 2, cy: s / 2, r, fill: 'none', strokeWidth: w, strokeLinecap: 'round' as const }
  return <div className="ring" style={{ width: s, height: s }} role="img" aria-label={name}><svg width={s} height={s} style={{ transform: 'scaleX(-1) rotate(133deg)' }}><circle {...o} stroke={track} strokeDasharray={`${c * arc} ${c}`} />{x > 0 && <circle {...o} stroke={color} strokeDasharray={`${c * arc * Math.min(1, x)} ${c}`} />}</svg><div>{children}</div></div>
}
