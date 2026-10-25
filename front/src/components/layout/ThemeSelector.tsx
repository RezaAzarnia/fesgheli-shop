import { useEffect, useRef, useState } from 'react'
import { useTheme, type Theme } from '../../context/theme'
import { Icon } from '../common/Icon'
import { cx } from '../../lib/format'

interface ThemeOption {
  id: Theme
  label: string
  icon: 'light_mode' | 'palette' | 'dark_mode'
  title: string
}

const THEME_OPTIONS: ThemeOption[] = [
  { id: 'white', label: 'سفید', icon: 'light_mode', title: 'حالت سفید' },
  { id: 'cream', label: 'کرمی', icon: 'palette', title: 'حالت کرمی (اصلی)' },
  { id: 'dark', label: 'تاریک', icon: 'dark_mode', title: 'حالت تاریک' },
]

interface ThemeSelectorProps {
  className?: string
  compact?: boolean
  showLabelsOnMobile?: boolean
  idPrefix?: string
}

export function ThemeSelector({
  className,
  compact = false,
  showLabelsOnMobile = false,
  idPrefix = '',
}: ThemeSelectorProps) {
  const { theme, setTheme, toggleTheme } = useTheme()
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  // Close dropdown on click outside
  useEffect(() => {
    if (!dropdownOpen) return
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [dropdownOpen])

  const currentOption = THEME_OPTIONS.find((o) => o.id === theme) ?? THEME_OPTIONS[0]

  return (
    <>
      {/* 1. Desktop & Tablet: Compact Segmented 3-Way Control (visible sm and up, or when forced on mobile menu drawer) */}
      <div
        role="radiogroup"
        aria-label="انتخاب پوسته ظاهری"
        className={cx(
          showLabelsOnMobile
            ? 'inline-flex items-center p-0.5 rounded-full bg-surface-container-low/90 border border-border-warm shadow-xs transition-colors'
            : 'hidden sm:inline-flex items-center p-0.5 rounded-full bg-surface-container-low/90 border border-border-warm shadow-xs transition-colors',
          className,
        )}
      >
        {THEME_OPTIONS.map((opt) => {
          const active = theme === opt.id
          return (
            <button
              key={opt.id}
              id={`${idPrefix}theme-btn-${opt.id}`}
              data-testid={`theme-btn-${opt.id}`}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={opt.title}
              title={opt.title}
              onClick={() => setTheme(opt.id)}
              data-theme-option={opt.id}
              data-active={active ? 'true' : 'false'}
              className={cx(
                'relative flex items-center justify-center gap-1.5 rounded-full transition-all duration-200 cursor-pointer select-none',
                compact
                  ? 'px-2 py-1 text-xs'
                  : 'px-2.5 py-1 text-xs sm:px-3 sm:py-1.5',
                active
                  ? 'bg-surface-card text-accent-terracotta font-bold shadow-sm'
                  : 'text-text-muted hover:text-text-espresso hover:bg-surface-container/60',
              )}
            >
              <Icon
                name={opt.icon}
                className={cx('text-[16px] shrink-0', active ? 'text-accent-terracotta' : 'text-text-muted')}
              />
              <span
                className={cx(
                  showLabelsOnMobile
                    ? 'inline text-xs'
                    : compact
                      ? 'hidden md:inline text-[11px] sm:text-xs'
                      : 'inline text-xs',
                )}
              >
                {opt.label}
              </span>
            </button>
          )
        })}

        {/* Hidden toggle button for legacy / cycling tests */}
        <button
          id={`${idPrefix}theme-toggle-btn`}
          data-testid="theme-toggle"
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={toggleTheme}
          className="sr-only"
          title="تغییر دوره‌ای پوسته"
        />
      </div>

      {/* 2. Mobile Phone (< sm): Elegant Dropdown Selector that preserves tight header space without overflow */}
      {!showLabelsOnMobile && (
        <div ref={dropdownRef} className="relative sm:hidden inline-block text-right">
          <button
            type="button"
            id="mobile-theme-dropdown-trigger"
            aria-label={`تغییر پوسته (فعلی: ${currentOption.label})`}
            aria-expanded={dropdownOpen}
            onClick={() => setDropdownOpen((open) => !open)}
            title={`پوسته ظاهری: ${currentOption.label}`}
            className="w-9 h-9 rounded-full bg-surface-container-low hover:bg-surface-container border border-border-warm flex items-center justify-center text-accent-terracotta shadow-xs transition-colors cursor-pointer"
          >
            <Icon name={currentOption.icon} className="text-[19px]" />
          </button>

          {dropdownOpen && (
            <div
              role="menu"
              aria-orientation="vertical"
              className="absolute left-0 mt-2 w-36 rounded-2xl bg-surface-card border border-border-warm shadow-boutique-lg py-1.5 z-50 animate-in fade-in zoom-in-95 duration-150"
            >
              <div className="px-3 py-1 text-[11px] font-medium text-text-cocoa border-b border-border-warm/60 mb-1">
                انتخاب پوسته
              </div>
              {THEME_OPTIONS.map((opt) => {
                const active = theme === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setTheme(opt.id)
                      setDropdownOpen(false)
                    }}
                    className={cx(
                      'w-full px-3 py-1.5 flex items-center justify-between text-xs transition-colors cursor-pointer',
                      active
                        ? 'bg-surface-container text-accent-terracotta font-bold'
                        : 'text-text-espresso hover:bg-surface-container-low',
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <Icon name={opt.icon} className={cx('text-[17px]', active ? 'text-accent-terracotta' : 'text-text-muted')} />
                      <span>{opt.label}</span>
                    </div>
                    {active && <Icon name="check" className="text-[15px] text-accent-terracotta" />}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}
    </>
  )
}
