import { createContext, useContext, useEffect } from 'react'
import { useLocation, useOutletContext } from 'react-router'
import type { AddressDto, AddressInput } from '../lib/server'
import type { Order, Profile } from '../types'

/** Only what the server gave. It is asked for by the pages that show it. */
export type Mine = { memberSince: string; addresses: AddressDto[]; orders: Order[]; orderCount: number }

export type AccountState = {
  /** away: the server gave no answer, so nobody knows. */
  status: 'asking' | 'guest' | 'in' | 'away'
  loggedIn: boolean
  /** The number a code was sent to, and until when no new one can be asked for. */
  pending: { phone: string; challenge: string; again: number } | null
  sendCode: (phone: string) => Promise<void>
  confirmCode: (code: string) => Promise<void>
  logout: () => Promise<void>
  profile: Profile
  updateProfile: (names: { firstName: string; lastName: string }) => Promise<void>
  mine: Mine | null
  mineFailed: boolean
  loadMine: () => Promise<void>
  saveAddress: (id: string | null, address: AddressInput) => Promise<AddressDto>
  deleteAddress: (id: string) => Promise<void>
  retry: () => void
}

export const AccountContext = createContext<AccountState | null>(null)

export function useAccount(): AccountState {
  const ctx = useContext(AccountContext)
  if (!ctx) throw new Error('useAccount must be used inside <AccountProvider>')
  return ctx
}

/** For the pages of the account: afresh for each visit of a page, while the last answer stays on the screen. */
export function useMine(): AccountState {
  const account = useAccount(), { loggedIn, loadMine } = account
  const { pathname } = useLocation()
  useEffect(() => { if (loggedIn) void loadMine() }, [loggedIn, loadMine, pathname])
  return account
}

/** Inside the account pages it is always there: AccountLayout waits for it. */
export const useMineHere = () => useOutletContext<Mine>()
