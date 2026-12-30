import { createContext, useContext } from 'react'
import type { Me } from './types'

export type Session = { me: Me; can: (p: string) => boolean; signOut: (everywhere?: boolean) => Promise<void>; /** Reads the account again after a change to it. */ renew: () => Promise<void> }
export const SessionContext = createContext<Session | null>(null)
export function useSession(): Session {
  const s = useContext(SessionContext)
  if (!s) throw new Error('only inside the panel')
  return s
}
export const ROLE_NAMES: Record<string, string> = { owner: 'مالک', manager: 'مدیر', catalog: 'محصولات', warehouse: 'انبار', support: 'پشتیبانی', finance: 'مالی', content: 'محتوا', auditor: 'ناظر' }
