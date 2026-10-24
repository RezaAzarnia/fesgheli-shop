import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Icon } from '../../components/common/Icon'
import { useAccount } from '../../context/account'
import { toEn } from '../../lib/format'

/** «/auth/login» — ui/_13. Collects the mobile number; the OTP step is a separate page. */
export function LoginPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { pendingPhone, startLogin } = useAccount()
  const [phone, setPhone] = useState(pendingPhone)
  const [error, setError] = useState(false)

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    const digits = toEn(phone).replace(/\D/g, '')
    if (!/^09\d{9}$/.test(digits)) {
      setError(true)
      return
    }
    startLogin(digits)
    const next = params.get('next')
    navigate(`/auth/otp${next ? `?next=${encodeURIComponent(next)}` : ''}`)
  }

  const goBack = () => (window.history.length > 1 ? navigate(-1) : navigate('/'))

  return (
    <main className="main-trim w-full flex items-center justify-center">
      <div className="fixed inset-0 pointer-events-none flex items-center justify-center overflow-hidden z-0">
        <div className="w-[520px] h-[520px] rounded-full bg-gradient-to-tr from-[#F5EDE4]/70 via-[#F3E5D8]/40 to-transparent blur-3xl opacity-80 transform -translate-y-8"></div>
        <div className="absolute w-[360px] h-[360px] rounded-full bg-[#AE6047]/5 blur-[100px]"></div>
      </div>
      <div className="w-full max-w-[460px] mx-auto p-8 sm:p-10 rounded-3xl bg-[#FFFDF9] border border-[#EADDCF] shadow-[0_20px_60px_-15px_rgba(56,37,30,0.07),0_4px_16px_rgba(56,37,30,0.03)] relative text-center z-10 backdrop-blur-sm">
        <button
          type="button"
          onClick={goBack}
          className="absolute top-6 right-6 w-10 h-10 rounded-full flex items-center justify-center text-[#85736B] hover:text-[#2C1810] hover:bg-[#F5EDE4]/70 border border-[#EADDCF]/60 transition-colors duration-200 group"
          aria-label="بازگشت"
        >
          <svg className="w-5 h-5 rtl:rotate-180 text-[#85736B] group-hover:text-[#2C1810] transition-transform duration-200 group-hover:scale-105" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path>
          </svg>
        </button>
        <div className="flex flex-col items-center mt-1 mb-6">
          <Link
            to="/"
            className="w-20 h-20 rounded-full bg-[#AE6047] flex items-center justify-center shadow-[0_8px_24px_rgba(174,96,71,0.28)] text-white mb-3.5 ring-4 ring-[#FFFDF9] outline outline-1 outline-[#AE6047]/20 transform transition-transform duration-300 hover:scale-105"
            aria-label="صفحه اصلی فسقلی"
          >
            <Icon name="child_care" fill className="text-[42px] leading-none" />
          </Link>
          <div className="font-headline-md text-[26px] font-bold text-[#2C1810] tracking-tight">بوتیک فسقلی</div>
          <div className="text-xs text-[#85736B] font-medium mt-1 tracking-wide">پوشاک لطیف نوزاد و کودک</div>
        </div>
        <h1 className="font-bold text-2xl text-[#2C1810] tracking-tight">ورود یا ثبت‌نام</h1>
        <p className="text-sm text-[#7A695C] font-medium leading-relaxed mt-2 mb-7 max-w-[340px] mx-auto">
          برای ورود یا ثبت‌نام، شماره موبایل خود را وارد نمایید تا کد تأیید برایتان ارسال شود.
        </p>
        <form className="w-full flex flex-col text-right" onSubmit={onSubmit} noValidate>
          <div className="flex flex-col gap-1.5 mb-6 w-full">
            <div className="flex items-center justify-between px-1">
              <label htmlFor="mobile-input" className="text-xs font-semibold text-[#2C1810] flex items-center gap-1.5">
                <Icon name="smartphone" className="text-[17px] text-[#AE6047]" />
                <span>شماره تلفن همراه</span>
              </label>
              <span className="text-[11px] text-[#668974] bg-[#EFF5F1] px-2.5 py-0.5 rounded-full font-medium border border-[#668974]/20 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#668974]"></span>
                پیامک رایگان
              </span>
            </div>
            <div className="relative w-full group">
              <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-[#85736B] group-focus-within:text-[#AE6047] transition-colors duration-200">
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
                  setError(false)
                }}
                aria-invalid={error}
                aria-describedby={error ? 'error-message' : undefined}
                className="w-full h-13 py-3 pr-11 pl-20 rounded-2xl bg-[#FBF9F5] border border-[#E9D9CA] text-[#2C1810] font-semibold text-base text-center tracking-widest placeholder:text-[#85736B]/40 placeholder:font-normal placeholder:tracking-normal outline-none focus:bg-[#FFFDF9] focus:border-[#AE6047] focus:ring-2 focus:ring-[#AE6047]/20 shadow-[inset_0_1px_2px_rgba(56,37,30,0.02)] transition-all duration-200"
              />
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <span className="text-xs font-semibold text-[#85736B] bg-[#EFE6DB]/80 px-2.5 py-1 rounded-lg border border-[#E0D3C4] flex items-center gap-1">
                  <span className="text-[10px] tracking-normal">🇮🇷</span>
                  <span>+۹۸</span>
                </span>
              </div>
            </div>
            {error && (
              <p id="error-message" className="text-xs text-error flex items-center gap-1 mt-1.5 px-1" role="alert">
                <Icon name="error" className="text-[15px]" />
                <span>لطفاً شماره موبایل معتبر (۱۱ رقم با ۰۹) وارد کنید.</span>
              </p>
            )}
          </div>
          <button
            type="submit"
            className="w-full h-13 py-3.5 rounded-2xl bg-[#AE6047] hover:bg-[#8F3E29] text-white font-bold text-base shadow-[0_8px_24px_rgba(174,96,71,0.28)] hover:shadow-[0_10px_28px_rgba(174,96,71,0.36)] active:scale-[0.99] transition-all duration-300 flex items-center justify-center gap-2 group cursor-pointer"
          >
            <span>دریافت کد تأیید</span>
            <Icon name="arrow_back" className="text-[19px] transition-transform duration-200 group-hover:-translate-x-1" />
          </button>
        </form>
        <div className="mt-7 pt-5 border-t border-[#F2EBE3] flex items-center justify-center gap-1.5 text-center text-xs text-[#85736B] leading-relaxed">
          <Icon name="lock" className="text-[15px] text-[#85736B]/70" />
          <span>
            ورود شما به منزله پذیرش{' '}
            <Link to="/contact" className="text-[#AE6047] hover:underline font-medium">
              قوانین
            </Link>{' '}
            و{' '}
            <Link to="/contact" className="text-[#AE6047] hover:underline font-medium">
              حریم خصوصی
            </Link>{' '}
            بوتیک فسقلی است.
          </span>
        </div>
      </div>
    </main>
  )
}
