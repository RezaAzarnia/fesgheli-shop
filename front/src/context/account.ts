import { createContext, useContext } from 'react'
import type { Address, Order, Profile } from '../types'

export type AccountState = {
  /** Demo session flag. There is no backend: logging in only flips this locally. */
  loggedIn: boolean
  /** Number awaiting OTP verification (set on /auth/login, read on /auth/otp). */
  pendingPhone: string
  startLogin: (phone: string) => void
  completeLogin: () => void
  logout: () => void
  profile: Profile
  updateProfile: (patch: Partial<Profile>) => void
  addresses: Address[]
  defaultAddressId: string
  saveAddress: (address: Address, makeDefault?: boolean) => void
  deleteAddress: (id: string) => void
  setDefaultAddress: (id: string) => void
  orders: Order[]
  getOrder: (id: string | undefined) => Order | undefined
  addOrder: (order: Order) => void
}

export const AccountContext = createContext<AccountState | null>(null)

export function useAccount(): AccountState {
  const ctx = useContext(AccountContext)
  if (!ctx) throw new Error('useAccount must be used inside <AccountProvider>')
  return ctx
}
