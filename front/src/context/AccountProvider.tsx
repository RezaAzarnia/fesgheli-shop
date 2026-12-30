import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { formatPersianDate } from '../lib/dates'
import { localPhone, orderOf } from '../lib/orders'
import { call, requestCode, session, signOut, verifyCode, whenSignedOut, type AddressDto, type AddressInput, type CustomerDto, type MeDto, type OrderCardDto } from '../lib/server'
import type { Profile } from '../types'
import { AccountContext, type AccountState, type Mine } from './account'

const NOBODY: Profile = { firstName: '', lastName: '', phone: '' }
const profileOf = (c: CustomerDto): Profile => ({ firstName: c.firstName ?? '', lastName: c.lastName ?? '', phone: localPhone(c.phone) })

/** A reload while waiting for the message must not cost a second message. It ends with the tab. */
const PENDING = 'fesgholi:code'
function readPending(): AccountState['pending'] { try { return JSON.parse(window.sessionStorage.getItem(PENDING) ?? 'null') as AccountState['pending'] } catch { return null } }
function keepPending(p: AccountState['pending']) { try { if (p) window.sessionStorage.setItem(PENDING, JSON.stringify(p)); else window.sessionStorage.removeItem(PENDING) } catch { /* only in memory then */ } }
// What the demonstration left behind in this browser: a cart, orders and a person that never existed.
try { for (const k of ['session', 'pending-phone', 'profile', 'addresses', 'default-address', 'orders', 'cart', 'promo', 'checkout']) window.localStorage.removeItem(`fesgholi:${k}`) } catch { /* nothing is stored then */ }

export function AccountProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const [status, setStatus] = useState<AccountState['status']>('asking')
  const [profile, setProfile] = useState<Profile>(NOBODY)
  const [pending, setPendingState] = useState(readPending)
  const [mine, setMine] = useState<Mine | null>(null)
  const [mineFailed, setMineFailed] = useState(false)
  const asking = useRef(false)

  const leave = useCallback(() => { setStatus('guest'); setProfile(NOBODY); setMine(null) }, [])
  const ask = useCallback(async () => {
    if (asking.current) return
    asking.current = true
    try {
      const s = await session()
      if (s.customer) { setProfile(profileOf(s.customer)); setStatus('in') } else leave()
    } catch { setStatus('away') } finally { asking.current = false }
  }, [leave])
  useEffect(() => { whenSignedOut(leave); void ask() }, [ask, leave])
  // After a failure the next page asks again.
  const last = useRef(status)
  useEffect(() => { last.current = status }, [status])
  useEffect(() => { if (last.current === 'away') void ask() }, [pathname, ask])

  const setPending = useCallback((p: AccountState['pending']) => { keepPending(p); setPendingState(p) }, [])
  const sendCode = useCallback(async (phone: string) => { const s = await requestCode(phone); setPending({ phone, challenge: s.challenge, again: Date.now() + s.resendAfterSeconds * 1000 }) }, [setPending])
  const confirmCode = useCallback(async (code: string) => {
    if (!pending) return
    const c = await verifyCode(pending.phone, pending.challenge, code)
    setProfile(profileOf(c)); setMine(null); setStatus('in')
  }, [pending])
  const logout = useCallback(async () => { await signOut(); setPending(null); leave() }, [leave, setPending])

  const loadMine = useCallback(async () => {
    setMineFailed(false)
    try {
      const [me, addresses, orders] = await Promise.all([call<MeDto>('GET', '/me'), call<AddressDto[]>('GET', '/me/addresses'), call<{ items: OrderCardDto[]; total: number }>('GET', '/me/orders?pageSize=100')])
      setProfile(profileOf(me))
      setMine({ memberSince: formatPersianDate(new Date(me.memberSince)), addresses, orders: orders.items.map(orderOf), orderCount: orders.total })
    } catch { setMineFailed(true) }
  }, [])
  const updateProfile = useCallback(async (names: { firstName: string; lastName: string }) => setProfile(profileOf(await call<MeDto>('PUT', '/me', names))), [])
  const readAddresses = useCallback(async () => { const addresses = await call<AddressDto[]>('GET', '/me/addresses'); setMine((m) => m && { ...m, addresses }) }, [])
  const saveAddress = useCallback(async (id: string | null, a: AddressInput) => { const saved = await (id ? call<AddressDto>('PUT', `/me/addresses/${id}`, a) : call<AddressDto>('POST', '/me/addresses', a)); await readAddresses(); return saved }, [readAddresses])
  const deleteAddress = useCallback(async (id: string) => { await call<null>('DELETE', `/me/addresses/${id}`); await readAddresses() }, [readAddresses])

  const value = useMemo<AccountState>(
    () => ({ status, loggedIn: status === 'in', pending, sendCode, confirmCode, logout, profile, updateProfile, mine, mineFailed, loadMine, saveAddress, deleteAddress, retry: () => void ask() }),
    [status, pending, sendCode, confirmCode, logout, profile, updateProfile, mine, mineFailed, loadMine, saveAddress, deleteAddress, ask],
  )
  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>
}
