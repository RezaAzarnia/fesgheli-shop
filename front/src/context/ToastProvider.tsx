import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ToastContext } from './toast'
import { cx } from '../lib/format'

/** Floating notification — markup and styling from the toast in ui/_1. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState('')
  const [visible, setVisible] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  const showToast = useCallback((text: string) => {
    setMessage(text)
    setVisible(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setVisible(false), 2600)
  }, [])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const value = useMemo(() => ({ showToast }), [showToast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className={cx(
          'fixed bottom-6 left-6 z-[70] transform transition-all duration-300 pointer-events-none',
          visible ? 'translate-y-0 opacity-100' : 'translate-y-24 opacity-0',
        )}
        role="status"
        aria-live="polite"
      >
        <div className="bg-text-espresso text-surface-ivory px-5 py-3 rounded-2xl shadow-xl flex items-center gap-3 border border-accent-terracotta/30">
          <div className="w-6 h-6 rounded-full bg-stock-sage text-surface-ivory flex items-center justify-center text-xs">✓</div>
          <span className="text-body-sm font-medium">{message}</span>
        </div>
      </div>
    </ToastContext.Provider>
  )
}
