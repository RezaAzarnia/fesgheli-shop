import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { Icon } from '../../components/common/Icon'
import { useAccount } from '../../context/account'
import { inside } from '../../lib/account'
import { toEn } from '../../lib/format'
import { explain } from '../../lib/server'

/** «/auth/login» — ui/_13. Collects the mobile number; the OTP step is a separate page. */
export function LoginPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { pending, sendCode, loggedIn } = useAccount()
  const [phone, setPhone] = useState(pending?.phone ?? '')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (sending) return
    const digits = toEn(phone).replace(/\D/g, '')
    if (!/^09\d{9}$/.test(digits)) {
      setError('لطفاً شماره موبایل معتبر (۱۱ رقم با ۰۹) وارد کنید.')
      return
    }
    // Back from the next page with the same number: the message that was sent is still good.
    if (!(pending?.phone === digits && pending.again > Date.now())) {
      setSending(true)
      try { await sendCode(digits) } catch (err) { return setError(explain(err)) } finally { setSending(false) }
    }
    const next = params.get('next')
    navigate(`/auth/otp${next ? `?next=${encodeURIComponent(next)}` : ''}`)
  }

  const goBack = () => (window.history.length > 1 ? navigate(-1) : navigate('/'))

  if (loggedIn) return <Navigate to={inside(params.get('next'))} replace />

  return (
    <main className="main-trim w-full flex items-center justify-center">
      <div className="fixed inset-0 pointer-events-none flex items-center justify-center overflow-hidden z-0">
        <div className="w-[520px] h-[520px] rounded-full bg-gradient-to-tr from-primary/10 via-primary/5 to-transparent blur-3xl opacity-80 transform -translate-y-8"></div>
        <div className="absolute w-[360px] h-[360px] rounded-full bg-primary/5 blur-[100px]"></div>
      </div>
      <div className="w-full max-w-[460px] mx-auto p-5 sm:p-10 rounded-3xl bg-surface-card border border-border-warm shadow-xl relative text-center z-10 backdrop-blur-sm">
        <button
          type="button"
          onClick={goBack}
          className="absolute top-4 right-4 sm:top-6 sm:right-6 w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-text-muted hover:text-text-espresso hover:bg-surface-container border border-border-warm transition-colors duration-200 group"
          aria-label="بازگشت"
        >
          <svg className="w-5 h-5 rtl:rotate-180 text-text-muted group-hover:text-text-espresso transition-transform duration-200 group-hover:scale-105" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path>
          </svg>
        </button>
        <div className="flex flex-col items-center mt-1 mb-6">
          <Link
            to="/"
            className="w-20 h-20 rounded-full bg-primary flex items-center justify-center shadow-lg text-on-primary mb-3.5 ring-4 ring-surface-card outline outline-1 outline-primary/20 transform transition-transform duration-300 hover:scale-105"
            aria-label="صفحه اصلی فسقلی"
          >
            <Icon name="child_care" fill className="text-[42px] leading-none" />
          </Link>
          <div className="font-headline-md text-[26px] font-bold text-text-espresso tracking-tight">بوتیک فسقلی</div>
          <div className="text-xs text-text-muted font-medium mt-1 tracking-wide">پوشاک لطیف نوزاد و کودک</div>
        </div>
        <h1 className="font-bold text-2xl text-text-espresso tracking-tight">ورود یا ثبت‌نام</h1>
        <p className="text-sm text-text-roasted font-medium leading-relaxed mt-2 mb-7 max-w-[340px] mx-auto">
          برای ورود یا ثبت‌نام، شماره موبایل خود را وارد نمایید تا کد تأیید برایتان ارسال شود.
        </p>
        <form className="w-full flex flex-col text-right" onSubmit={onSubmit} noValidate>
          <div className="flex flex-col gap-1.5 mb-6 w-full">
            <div className="flex items-center justify-between px-1">
              <label htmlFor="mobile-input" className="text-xs font-semibold text-text-espresso flex items-center gap-1.5">
                <Icon name="smartphone" className="text-[17px] text-primary" />
                <span>شماره تلفن همراه</span>
              </label>
              <span className="text-[11px] text-stock-in bg-stock-in-bg px-2.5 py-0.5 rounded-full font-medium border border-stock-in/20 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-stock-in"></span>
                پیامک رایگان
              </span>
            </div>
            <div className="relative w-full group">
              <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-text-muted group-focus-within:text-primary transition-colors duration-200">
                <Icon name="call" className="text-[20px]" />
              </div>
              <input
                type="tel"
                id="mobile-input"
                inputMode="numeric"
                maxLength={11}
                autoComplete="tel-national"
                dir="ltr"
                placeholder="۰۹۱۲ ۳۴۵ ۶۷۸۹"
                value={phone}
                onChange={(e) => {
                  setPhone(toEn(e.target.value).replace(/\D/g, ''))
                  setError('')
                }}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'error-message' : undefined}
                className="w-full h-13 py-3 pr-11 pl-20 rounded-2xl bg-surface-container-low border border-border-warm text-text-espresso font-semibold text-base text-center tracking-widest placeholder:text-text-muted/40 placeholder:font-normal placeholder:tracking-normal outline-none focus:bg-surface-card focus:border-primary focus:ring-2 focus:ring-primary/20 shadow-sm transition-all duration-200"
              />
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <span className="text-xs font-semibold text-text-muted bg-surface-container px-2.5 py-1 rounded-lg border border-border-warm flex items-center gap-1">
                  <span className="text-[10px] tracking-normal">🇮🇷</span>
                  <span>+۹۸</span>
                </span>
              </div>
            </div>
            {error && (
              <p id="error-message" className="text-xs text-error flex items-center gap-1 mt-1.5 px-1" role="alert">
                <Icon name="error" className="text-[15px]" />
                <span>{error}</span>
              </p>
            )}
          </div>
          <button
            type="submit"
            disabled={sending}
            className="w-full h-13 py-3.5 rounded-2xl bg-primary hover:bg-accent-terracotta-deep text-on-primary font-bold text-base shadow-md hover:shadow-lg active:scale-[0.99] transition-all duration-300 flex items-center justify-center gap-2 group cursor-pointer"
          >
            <span>{sending ? 'در حال ارسال کد...' : 'دریافت کد تأیید'}</span>
            <Icon name="arrow_back" className="text-[19px] transition-transform duration-200 group-hover:-translate-x-1" />
          </button>
        </form>
        <div className="mt-7 pt-5 border-t border-border-warm flex items-center justify-center gap-1.5 text-center text-xs text-text-muted leading-relaxed">
          <Icon name="lock" className="text-[15px] text-text-muted/70" />
          <span>
            ورود شما به منزله پذیرش{' '}
            <Link to="/contact" className="text-primary hover:underline font-medium">
              قوانین
            </Link>{' '}
            و{' '}
            <Link to="/contact" className="text-primary hover:underline font-medium">
              حریم خصوصی
            </Link>{' '}
            بوتیک فسقلی است.
          </span>
        </div>
      </div>
    </main>
  )
}
