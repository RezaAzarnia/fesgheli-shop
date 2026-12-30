import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { Icon } from '../../components/common/Icon'
import { useAccount } from '../../context/account'
import { useShopTexts } from '../../hooks/useShopTexts'
import { ApiError } from '../../lib/api'
import { inside } from '../../lib/account'
import { toEn, toFa } from '../../lib/format'
import { explain } from '../../lib/server'

const LENGTH = 6
/** Until the code may be sent once more. */
const waitOf = (again: number) => Math.max(0, Math.ceil((again - Date.now()) / 1000))

function formatTimer(secs: number) {
  const pad = (n: number) => toFa(String(n).padStart(2, '0'))
  return `${pad(Math.floor(secs / 60))}:${pad(secs % 60)}`
}

/** «/auth/otp» — ui/otp. The server sends the code and checks it. */
export function OtpPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { pending, sendCode, confirmCode } = useAccount()
  const phone = useShopTexts()?.phone
  const [digits, setDigits] = useState<string[]>(Array(LENGTH).fill(''))
  const [remaining, setRemaining] = useState(() => waitOf(pending?.again ?? 0))
  const [error, setError] = useState('')
  const [stage, setStage] = useState<'idle' | 'verifying' | 'done'>('idle')
  const [resending, setResending] = useState(false)
  const inputs = useRef<(HTMLInputElement | null)[]>([])

  // At once, never after a delay: a late focus() pulls the cursor back while the code is being typed and loses digits.
  useEffect(() => inputs.current[0]?.focus(), [])

  const again = pending?.again ?? 0
  useEffect(() => {
    setRemaining(waitOf(again))
    const t = window.setInterval(() => setRemaining(waitOf(again)), 1000)
    return () => window.clearInterval(t)
  }, [again])

  if (!pending) return <Navigate to="/auth/login" replace />

  const loginHref = `/auth/login${params.get('next') ? `?next=${encodeURIComponent(params.get('next')!)}` : ''}`

  const setDigit = (idx: number, raw: string) => {
    const digitsOnly = toEn(raw).replace(/\D/g, '')
    if (digitsOnly.length > 1) {
      const chars = digitsOnly.slice(0, LENGTH - idx).split('')
      setDigits((prev) => {
        const next = [...prev]
        chars.forEach((c, i) => {
          if (idx + i < LENGTH) next[idx + i] = c
        })
        if (next.every(Boolean)) setError('')
        return next
      })
      inputs.current[Math.min(idx + chars.length, LENGTH - 1)]?.focus()
      return
    }
    const value = digitsOnly.slice(-1)
    setDigits((prev) => {
      const next = [...prev]
      next[idx] = value
      if (next.every(Boolean)) setError('')
      return next
    })
    if (value && idx < LENGTH - 1) {
      inputs.current[idx + 1]?.focus()
      inputs.current[idx + 1]?.select()
    }
  }

  // The digit row is dir="ltr", so the arrow keys move in visual order.
  const onKeyDown = (idx: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      inputs.current[idx - 1]?.focus()
      setDigits((d) => d.map((v, i) => (i === idx - 1 ? '' : v)))
    } else if (e.key === 'ArrowRight' && idx < LENGTH - 1) inputs.current[idx + 1]?.focus()
    else if (e.key === 'ArrowLeft' && idx > 0) inputs.current[idx - 1]?.focus()
  }

  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault()
    const pasted = toEn(e.clipboardData.getData('text')).replace(/\D/g, '').slice(0, LENGTH).split('')
    setDigits((d) => d.map((v, i) => pasted[i] ?? v))
    inputs.current[Math.min(pasted.length, LENGTH - 1)]?.focus()
  }

  const resend = async () => {
    if (resending) return
    setResending(true)
    setDigits(Array(LENGTH).fill(''))
    setError('')
    try { await sendCode(pending.phone) } catch (e) { setError(explain(e)) } finally { setResending(false) }
    inputs.current[0]?.focus()
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (stage !== 'idle') return
    if (digits.some((d) => !d)) {
      setError('لطفاً تمامی ارقام کد تأیید را وارد کنید.')
      inputs.current[digits.findIndex((d) => !d)]?.focus()
      return
    }
    setError('')
    setStage('verifying')
    try {
      await confirmCode(digits.join(''))
      setStage('done')
      navigate(inside(params.get('next')), { replace: true })
    } catch (err) {
      setStage('idle')
      const wrong = err instanceof ApiError && err.code === 'OTP_INVALID'
      setError(wrong ? 'کد واردشده درست نیست یا زمان آن تمام شده است.' : explain(err))
      if (wrong) { setDigits(Array(LENGTH).fill('')); inputs.current[0]?.focus() }
    }
  }

  return (
    <main className="main-trim w-full flex items-center justify-center font-['Vazirmatn']">
      <div className="relative w-full max-w-[460px] mx-auto">
        <div className="absolute -inset-4 bg-gradient-to-tr from-primary/10 via-primary/5 to-transparent rounded-[40px] blur-xl -z-10"></div>
        <div className="w-full p-4 sm:p-10 rounded-3xl bg-surface-card border border-border-warm shadow-xl relative text-center flex flex-col items-center">
          <Link
            to={loginHref}
            className="absolute top-4 right-4 sm:top-6 sm:right-6 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-surface-container hover:bg-surface-container-high text-text-espresso flex items-center justify-center transition-all duration-200 border border-border-warm"
            aria-label="بازگشت"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"></path>
            </svg>
          </Link>
          <div className="flex flex-col items-center mt-2 mb-6">
            <div className="w-16 h-16 rounded-full bg-primary text-on-primary flex items-center justify-center shadow-md mb-3">
              <Icon name="child_care" className="text-[36px]" />
            </div>
            <span className="font-bold text-2xl text-text-espresso tracking-tight">فسقلی</span>
            <span className="text-xs text-text-muted mt-0.5 font-medium">پوشاک لطیف نوزاد و کودک</span>
          </div>
          <div className="w-full mb-6">
            <h1 className="font-bold text-xl sm:text-2xl text-text-espresso mb-2">تأیید شماره موبایل</h1>
            <div className="text-xs sm:text-sm text-text-muted leading-relaxed flex items-center justify-center gap-1.5 flex-wrap">
              <span>کد پیامک‌شده به شماره</span>
              <span className="font-bold text-text-espresso tracking-wider dir-ltr inline-block">{toFa(pending.phone)}</span>
              <span>را وارد کنید.</span>
              <Link
                to={loginHref}
                className="inline-flex items-center gap-1 text-primary hover:underline text-xs font-semibold mr-1 bg-surface-container hover:bg-surface-container-high px-2.5 py-1 rounded-full transition-colors"
              >
                <Icon name="edit" className="text-[13px]" />
                <span>ویرایش شماره</span>
              </Link>
            </div>
          </div>
          <form className="w-full flex flex-col gap-6" onSubmit={onSubmit} noValidate>
            <div className="flex justify-center items-center gap-1.5 sm:gap-2.5 w-full" dir="ltr">
              {digits.map((d, i) => (
                <input
                  key={i}
                  ref={(el) => {
                    inputs.current[i] = el
                  }}
                  autoComplete={i === 0 ? 'one-time-code' : 'off'}
                  aria-label={`رقم ${toFa(i + 1)} کد تأیید`}
                  className="otp-digit w-10 sm:w-[52px] h-12 sm:h-14 rounded-xl sm:rounded-2xl bg-surface-container-low border border-border-warm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 text-center font-bold text-xl sm:text-2xl text-text-espresso shadow-sm transition-all"
                  maxLength={1}
                  inputMode="numeric"
                  type="text"
                  value={d}
                  onChange={(e) => setDigit(i, e.target.value)}
                  onKeyDown={(e) => onKeyDown(i, e)}
                  onPaste={onPaste}
                  onFocus={(e) => e.target.select()}
                />
              ))}
            </div>
            {error && (
              <p className="text-xs text-error -mt-3" role="alert">
                {error}
              </p>
            )}
            <div className="flex items-center justify-center gap-1.5 text-xs text-text-muted py-0.5">
              {remaining > 0 ? (
                <div className="inline-flex items-center gap-1.5">
                  <Icon name="schedule" className="text-[16px] text-primary" />
                  <span>ارسال مجدد کد تا</span>
                  <span className="font-bold text-text-espresso dir-ltr" aria-live="off">
                    {formatTimer(remaining)}
                  </span>
                </div>
              ) : (
                <button type="button" onClick={() => void resend()} disabled={resending} className="inline-flex items-center gap-1 text-primary hover:underline font-semibold cursor-pointer">
                  <Icon name="refresh" className="text-[15px]" />
                  <span>ارسال مجدد پیامک</span>
                </button>
              )}
            </div>
            <button
              type="submit"
              disabled={stage !== 'idle'}
              className="w-full h-[52px] rounded-2xl bg-primary hover:bg-accent-terracotta-deep text-on-primary font-bold text-base shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2"
            >
              {stage === 'idle' && (
                <>
                  <span>تأیید و ورود به فسقلی</span>
                  <Icon name="arrow_back" className="text-[20px]" />
                </>
              )}
              {stage === 'verifying' && (
                <>
                  <Icon name="progress_activity" className="animate-spin text-[20px]" />
                  <span>در حال تایید...</span>
                </>
              )}
              {stage === 'done' && (
                <>
                  <Icon name="task_alt" className="text-[20px]" />
                  <span>خوش آمدید!</span>
                </>
              )}
            </button>
          </form>
          {phone && <div className="mt-7 pt-5 border-t border-border-warm w-full flex items-center justify-center gap-1 text-xs text-text-muted">
            <span>کد تأیید را دریافت نکردید؟</span>
            <a href={`tel:${toEn(phone).replace(/[^\d+]/g, '')}`} className="text-primary hover:underline font-semibold">
              پشتیبانی تلفنی فسقلی
            </a>
          </div>}
        </div>
      </div>
    </main>
  )
}
