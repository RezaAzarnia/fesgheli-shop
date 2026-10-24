import { useCallback, useMemo, type ReactNode } from 'react'
import { initialAddresses, initialOrders, initialProfile } from '../data/account'
import { usePersistentState } from '../hooks/usePersistentState'
import type { Address, Order, Profile } from '../types'
import { AccountContext, type AccountState } from './account'

export function AccountProvider({ children }: { children: ReactNode }) {
  const [loggedIn, setLoggedIn] = usePersistentState('session', true)
  const [pendingPhone, setPendingPhone] = usePersistentState('pending-phone', '')
  const [profile, setProfile] = usePersistentState<Profile>('profile', initialProfile)
  const [addresses, setAddresses] = usePersistentState<Address[]>('addresses', initialAddresses)
  const [defaultAddressId, setDefaultAddressId] = usePersistentState('default-address', initialAddresses[0].id)
  const [orders, setOrders] = usePersistentState<Order[]>('orders', initialOrders)

  const startLogin = useCallback((phone: string) => setPendingPhone(phone), [setPendingPhone])
  const completeLogin = useCallback(() => {
    setLoggedIn(true)
    if (pendingPhone) setProfile((p) => ({ ...p, phone: pendingPhone }))
  }, [pendingPhone, setLoggedIn, setProfile])
  const logout = useCallback(() => setLoggedIn(false), [setLoggedIn])

  const updateProfile = useCallback((patch: Partial<Profile>) => setProfile((p) => ({ ...p, ...patch })), [setProfile])

  const saveAddress = useCallback(
    (address: Address, makeDefault = false) => {
      setAddresses((prev) => (prev.some((a) => a.id === address.id) ? prev.map((a) => (a.id === address.id ? address : a)) : [...prev, address]))
      if (makeDefault) setDefaultAddressId(address.id)
    },
    [setAddresses, setDefaultAddressId],
  )
  const deleteAddress = useCallback(
    (id: string) => {
      setAddresses((prev) => {
        const next = prev.filter((a) => a.id !== id)
        if (id === defaultAddressId && next[0]) setDefaultAddressId(next[0].id)
        return next
      })
    },
    [defaultAddressId, setAddresses, setDefaultAddressId],
  )

  const getOrder = useCallback((id: string | undefined) => orders.find((o) => o.id === id), [orders])
  const addOrder = useCallback((order: Order) => setOrders((prev) => [order, ...prev.filter((o) => o.id !== order.id)]), [setOrders])

  const value = useMemo<AccountState>(
    () => ({
      loggedIn,
      pendingPhone,
      startLogin,
      completeLogin,
      logout,
      profile,
      updateProfile,
      addresses,
      defaultAddressId,
      saveAddress,
      deleteAddress,
      setDefaultAddress: setDefaultAddressId,
      orders,
      getOrder,
      addOrder,
    }),
    [loggedIn, pendingPhone, startLogin, completeLogin, logout, profile, updateProfile, addresses, defaultAddressId, saveAddress, deleteAddress, setDefaultAddressId, orders, getOrder, addOrder],
  )

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>
}
