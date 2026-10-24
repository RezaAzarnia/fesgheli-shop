import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { Icon } from '../../components/common/Icon'
import { useAccount } from '../../context/account'
import { toEn, toFa } from '../../lib/format'

const LENGTH = 5
const RESEND_SECONDS = 105

function formatTimer(secs: number) {
  const pad = (n: number) => toFa(String(n).padStart(2, '0'))
  return `${pad(Math.floor(secs / 60))}:${pad(secs % 60)}`
}

/**
 * «/auth/otp» — ui/otp. Frontend demo: no SMS is sent and any 5-digit code is accepted;
 * a real verification call belongs to the future backend.
 */
export function OtpPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { pendingPhone, completeLogin } = useAccount()
  const [digits, setDigits] = useState<string[]>(Array(LENGTH).fill(''))
  const [remaining, setRemaining] = useState(RESEND_SECONDS)
  const [error, setError] = useState(false)
  const [stage, setStage] = useState<'idle' | 'verifying' | 'done'>('idle')
  const inputs = useRef<(HTMLInputElement | null)[]>([])
  const timers = useRef<number[]>([])

  useEffect(() => {
    const t = window.setTimeout(() => inputs.current[0]?.focus(), 150)
    return () => window.clearTimeout(t)
  }, [])

  useEffect(() => {
    if (remaining <= 0) return
    const t = window.setTimeout(() => setRemaining((s) => s - 1), 1000)
    return () => window.clearTimeout(t)
  }, [remaining])

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])

  if (!pendingPhone) return <Navigate to="/auth/login" replace />

  const loginHref = `/auth/login${params.get('next') ? `?next=${encodeURIComponent(params.get('next')!)}` : ''}`

  const setDigit = (idx: number, raw: string) => {
    const value = toEn(raw).replace(/\D/g, '').slice(-1)
    const next = [...digits]
    next[idx] = value
    setDigits(next)
    if (next.every(Boolean)) setError(false)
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

  const resend = () => {
    setDigits(Array(LENGTH).fill(''))
    setRemaining(RESEND_SECONDS)
    inputs.current[0]?.focus()
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (digits.some((d) => !d)) {
      setError(true)
      inputs.current[digits.findIndex((d) => !d)]?.focus()
      return
    }
    setError(false)
    setStage('verifying')
    timers.current.push(
      window.setTimeout(() => setStage('done'), 800),
      window.setTimeout(() => {
        completeLogin()
        navigate(params.get('next') || '/account', { replace: true })
      }, 1400),
    )
  }

  return (
    <main className="main-trim w-full flex items-center justify-center font-['Vazirmatn']">
      <div className="relative w-full max-w-[460px] mx-auto">
        <div className="absolute -inset-4 bg-gradient-to-tr from-[#F5EDE4]/70 via-[#FAF2E9]/40 to-[#EFE6DB]/50 rounded-[40px] blur-xl -z-10"></div>
        <div className="w-full p-8 sm:p-10 rounded-3xl bg-[#FFFBF7] border border-[#E9D9CA] shadow-[0_12px_40px_rgba(56,37,30,0.07)] relative text-center flex flex-col items-center">
          <Link
            to={loginHref}
            className="absolute top-6 right-6 w-10 h-10 rounded-full bg-[#F5EDE4] hover:bg-[#EFE6DB] text-[#38251E] flex items-center justify-center transition-all duration-200 border border-[#E9D9CA]/40"
            aria-label="بازگشت"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"></path>
            </svg>
          </Link>
          <div className="flex flex-col items-center mt-2 mb-6">
            <div className="w-16 h-16 rounded-full bg-[#AE6047] text-white flex items-center justify-center shadow-md mb-3">
              <Icon name="child_care" className="text-[36px]" />
            </div>
            <span className="font-bold text-2xl text-[#38251E] tracking-tight">فسقلی</span>
            <span className="text-xs text-[#85736B] mt-0.5 font-medium">پوشاک لطیف نوزاد و کودک</span>
          </div>
          <div className="w-full mb-6">
            <h1 className="font-bold text-2xl text-[#2C1810] mb-2">تأیید شماره موبایل</h1>
            <div className="text-sm text-[#85736B] leading-relaxed flex items-center justify-center gap-1.5 flex-wrap">
              <span>کد پیامک‌شده به شماره</span>
              <span className="font-bold text-[#2C1810] tracking-wider dir-ltr inline-block">{toFa(pendingPhone)}</span>
              <span>را وارد کنید.</span>
              <Link
                to={loginHref}
                className="inline-flex items-center gap-1 text-[#AE6047] hover:underline text-xs font-semibold mr-1 bg-[#F5EDE4]/60 hover:bg-[#F5EDE4] px-2.5 py-1 rounded-full transition-colors"
              >
                <Icon name="edit" className="text-[13px]" />
                <span>ویرایش شماره</span>
              </Link>
            </div>
          </div>
          <form className="w-full flex flex-col gap-6" onSubmit={onSubmit} noValidate>
            <div className="flex justify-center items-center gap-2.5 sm:gap-3 w-full" dir="ltr">
              {digits.map((d, i) => (
                <input
                  key={i}
                  ref={(el) => {
                    inputs.current[i] = el
                  }}
                  autoComplete={i === 0 ? 'one-time-code' : 'off'}
                  aria-label={`رقم ${toFa(i + 1)} کد تأیید`}
                  className="otp-digit w-12 sm:w-14 h-14 rounded-2xl bg-[#FFFDF9] border border-[#E5D5C5] focus:border-[#AE6047] focus:outline-none focus:ring-2 focus:ring-[#AE6047]/30 text-center font-bold text-2xl text-[#2C1810] shadow-sm transition-all"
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
              <p className="text-xs text-[#ba1a1a] -mt-3" role="alert">
                لطفاً تمامی ارقام کد تأیید را وارد کنید.
              </p>
            )}
            <p className="text-[11px] text-[#85736B] -mt-3">نسخه نمایشی: پیامکی ارسال نمی‌شود و هر کد ۵ رقمی پذیرفته می‌شود.</p>
            <div className="flex items-center justify-center gap-1.5 text-xs text-[#85736B] py-0.5">
              {remaining > 0 ? (
                <div className="inline-flex items-center gap-1.5">
                  <Icon name="schedule" className="text-[16px] text-[#AE6047]" />
                  <span>ارسال مجدد کد تا</span>
                  <span className="font-bold text-[#38251E] dir-ltr" aria-live="off">
                    {formatTimer(remaining)}
                  </span>
                </div>
              ) : (
                <button type="button" onClick={resend} className="inline-flex items-center gap-1 text-[#AE6047] hover:underline font-semibold cursor-pointer">
                  <Icon name="refresh" className="text-[15px]" />
                  <span>ارسال مجدد پیامک</span>
                </button>
              )}
            </div>
            <button
              type="submit"
              disabled={stage !== 'idle'}
              className="w-full h-[52px] rounded-2xl bg-[#AE6047] hover:bg-[#8F3E29] text-white font-bold text-base shadow-[0_6px_20px_rgba(174,96,71,0.28)] hover:shadow-[0_8px_25px_rgba(174,96,71,0.38)] transition-all flex items-center justify-center gap-2"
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
          <div className="mt-7 pt-5 border-t border-[#E9D9CA]/60 w-full flex items-center justify-center gap-1 text-xs text-[#85736B]">
            <span>کد تأیید را دریافت نکردید؟</span>
            <a href="tel:02188990011" className="text-[#AE6047] hover:underline font-semibold">
              پشتیبانی تلفنی فسقلی
            </a>
          </div>
        </div>
      </div>
    </main>
  )
}
