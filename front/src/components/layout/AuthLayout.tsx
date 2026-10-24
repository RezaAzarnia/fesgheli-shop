import { Outlet } from 'react-router'

/**
 * Standalone shell for /auth/login and /auth/otp — no storefront Header or Footer.
 * Reproduces the <body> styling of ui/_13 and ui/otp.
 */
export function AuthLayout() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background font-body-md text-text-espresso antialiased p-4 relative overflow-x-hidden">
      <Outlet />
    </div>
  )
}
