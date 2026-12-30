import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useAccount } from '../../context/account'
import { ServerAwayPage } from '../common/ServerAway'

/** The page area while an answer is on its way. */
export function QuietPage() {
  return <main className="main-trim w-full bg-bg-canvas min-h-[calc(100vh-280px)]" aria-busy="true" />
}

/** Pages that belong to one customer. The server refuses their questions anyway; this only shows the way to the sign-in. */
export function SignedIn({ children }: { children: ReactNode }) {
  const { status, retry } = useAccount()
  const { pathname, search } = useLocation()
  if (status === 'asking') return <QuietPage />
  if (status === 'away') return <ServerAwayPage retry={retry} />
  if (status === 'guest') return <Navigate to={`/auth/login?next=${encodeURIComponent(pathname + search)}`} replace />
  return children
}
