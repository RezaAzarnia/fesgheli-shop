import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cx } from '../../lib/format'

type ModalProps = {
  open: boolean
  onClose: () => void
  /** Overlay classes from the page's own modal design (colour, blur, padding). */
  overlayClassName: string
  label: string
  children: ReactNode
}

/**
 * Behaviour-only modal shell: Escape / backdrop click to close and body scroll lock.
 * Every page supplies the visual markup of its approved modal as children.
 */
export function Modal({ open, onClose, overlayClassName, label, children }: ModalProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  if (!open) return null
  // Portalled to <body> (where the exports place their modals): an ancestor such as the
  // sticky account sidebar creates its own stacking context and would trap the overlay
  // underneath later page content.
  return createPortal(
    <div
      className={cx('fixed inset-0 z-[60] flex items-center justify-center', overlayClassName)}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      {children}
    </div>,
    document.body,
  )
}
