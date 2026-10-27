import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useAccount } from '../../context/account'
import { formatPhone, toEn } from '../../lib/format'

const INPUT = 'w-full bg-surface-sand/40 rounded-xl border border-border-warm/80 px-4 py-3 text-xs sm:text-sm text-text-espresso outline-none focus:border-accent-terracotta focus:bg-white transition-all'
const CHECK_BADGE =
  'M9 12.75L11.25 15 15 9.75M21 12c0 1.268-.63 2.39-1.593 3.068a3.745 3.745 0 01-1.043 3.296 3.745 3.745 0 01-3.296 1.043A3.745 3.745 0 0112 21c-1.268 0-2.39-.63-3.068-1.593a3.746 3.746 0 01-3.296-1.043 3.745 3.745 0 01-1.043-3.296A3.745 3.745 0 013 12c0-1.268.63-2.39 1.593-3.068a3.745 3.745 0 011.043-3.296 3.746 3.746 0 013.296-1.043A3.746 3.746 0 0112 3c1.268 0 2.39.63 3.068 1.593a3.746 3.746 0 013.296 1.043 3.746 3.746 0 011.043 3.296A3.745 3.745 0 0121 12z'

/** «/account/personal-info» — ui/_9 (view + edit). Changes are saved locally only. */
export function PersonalInfoPage() {
  const { profile, updateProfile } = useAccount()
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ name: '', phone: '', email: '' })
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const fullName = `${profile.firstName} ${profile.lastName}`.trim()

  const startEdit = () => {
    setForm({ name: fullName, phone: profile.phone, email: profile.email })
    setError('')
    setSaved(false)
    setEditing(true)
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    const phone = toEn(form.phone).replace(/\D/g, '')
    if (form.name.trim().split(/\s+/).length < 2) return setError('لطفاً نام و نام خانوادگی را کامل وارد کنید.')
    if (!/^09\d{9}$/.test(phone)) return setError('شماره همراه باید ۱۱ رقم و با ۰۹ شروع شود.')
    const [firstName, ...rest] = form.name.trim().split(/\s+/)
    updateProfile({ firstName, lastName: rest.join(' '), phone, email: form.email.trim() })
    setEditing(false)
    setSaved(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setSaved(false), 4000)
  }

  return (
    <>
      <div className="bg-surface-ivory rounded-[20px] p-6 sm:p-7 border border-border-warm shadow-boutique flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1.5 max-w-xl">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-4 bg-accent-terracotta rounded-full"></span>
            <h1 className="text-lg sm:text-xl font-bold text-text-espresso">اطلاعات شخصی</h1>
          </div>
          <p className="text-xs sm:text-sm text-text-cocoa leading-relaxed">مشاهده و مدیریت اطلاعات حساب کاربری و هویتی شما.</p>
        </div>
        {!editing && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={startEdit}
              className="px-4 py-2.5 rounded-full border border-border-warm hover:border-accent-terracotta hover:bg-surface-cream text-text-espresso hover:text-accent-terracotta text-xs font-semibold shadow-boutique-sm transition-all flex items-center gap-2 group hover:scale-[1.02]"
            >
              <svg className="w-4 h-4 stroke-current fill-none stroke-2 text-accent-terracotta" viewBox="0 0 24 24">
                <path
                  d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487zm0 0L19.5 7.125"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                ></path>
              </svg>
              <span>ویرایش اطلاعات</span>
            </button>
          </div>
        )}
      </div>

      <div className="bg-surface-ivory rounded-[20px] p-4 sm:p-8 border border-border-warm shadow-boutique transition-all duration-300 relative">
        {saved && (
          <div className="flex mb-5 p-3.5 bg-stock-sage-bg border border-stock-sage/20 rounded-xl text-stock-sage text-xs font-semibold items-center gap-2" role="status">
            <svg className="w-4 h-4 stroke-current fill-none stroke-2 shrink-0" viewBox="0 0 24 24">
              <path d={CHECK_BADGE} strokeLinecap="round" strokeLinejoin="round"></path>
            </svg>
            <span>اطلاعات کاربری با موفقیت به‌روزرسانی شد.</span>
          </div>
        )}
        {!editing ? (
          <div className="flex flex-col gap-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-y-7 gap-x-8">
              <div className="flex flex-col gap-2 pb-5 border-b border-border-warm/40 md:border-b-0">
                <span className="text-text-cocoa text-xs font-medium">نام و نام خانوادگی</span>
                <span className="font-bold text-text-espresso text-base sm:text-lg">{fullName}</span>
              </div>
              <div className="flex flex-col gap-2 pb-5 border-b border-border-warm/40 md:border-b-0">
                <span className="text-text-cocoa text-xs font-medium">شماره تلفن همراه</span>
                <div className="flex items-center gap-2.5">
                  <span className="font-bold text-text-espresso text-base sm:text-lg font-mono dir-ltr">{formatPhone(profile.phone)}</span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-stock-sage-bg text-stock-sage text-[11px] font-semibold border border-stock-sage/20">
                    <svg className="w-3 h-3 stroke-current fill-none stroke-2" viewBox="0 0 24 24">
                      <path d="M4.5 12.75l6 6 9-13.5" strokeLinecap="round" strokeLinejoin="round"></path>
                    </svg>
                    تایید شده
                  </span>
                </div>
              </div>
              <div className="flex flex-col gap-2 pt-2">
                <span className="text-text-cocoa text-xs font-medium">پست الکترونیک (ایمیل)</span>
                <span className="font-medium text-text-espresso text-sm sm:text-base font-mono dir-ltr text-right">{profile.email || '—'}</span>
              </div>
              <div className="flex flex-col gap-2 pt-2">
                <span className="text-text-cocoa text-xs font-medium">عضویت در باشگاه مشتریان</span>
                <span className="font-medium text-text-espresso text-sm sm:text-base">{profile.memberSince}</span>
              </div>
            </div>
            <div className="mt-2 pt-6 border-t border-border-warm/60 flex items-center gap-2.5 text-xs text-text-cocoa">
              <svg className="w-4 h-4 text-accent-terracotta shrink-0 stroke-current fill-none stroke-2" viewBox="0 0 24 24">
                <path
                  d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                ></path>
              </svg>
              <span>اطلاعات هویتی و شماره همراه شما جهت ارسال مرسولات و صدور فاکتور رسمی محافظت می‌شود.</span>
            </div>
          </div>
        ) : (
          <form className="flex flex-col gap-6" onSubmit={onSubmit}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="flex flex-col gap-2">
                <label className="font-medium text-xs text-text-espresso flex items-center gap-1.5" htmlFor="edit-fullname-input">
                  <svg className="w-4 h-4 text-accent-terracotta stroke-current fill-none stroke-2" viewBox="0 0 24 24">
                    <path
                      d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    ></path>
                  </svg>
                  <span>نام و نام خانوادگی</span>
                  <span className="text-error">*</span>
                </label>
                <input className={INPUT} id="edit-fullname-input" required type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="flex flex-col gap-2">
                <label className="font-medium text-xs text-text-espresso flex items-center gap-1.5" htmlFor="edit-phone-input">
                  <svg className="w-4 h-4 text-accent-terracotta stroke-current fill-none stroke-2" viewBox="0 0 24 24">
                    <path
                      d="M10.5 1.5H8.25A2.25 2.25 0 006 3.75v16.5a2.25 2.25 0 002.25 2.25h7.5A2.25 2.25 0 0018 20.25V3.75a2.25 2.25 0 00-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18.75h3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    ></path>
                  </svg>
                  <span>شماره تلفن همراه</span>
                  <span className="text-error">*</span>
                </label>
                <input
                  className={`${INPUT} text-left font-mono`}
                  dir="ltr"
                  id="edit-phone-input"
                  required
                  type="tel"
                  inputMode="numeric"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
                <span className="text-[11px] text-text-cocoa leading-relaxed">در صورت تغییر شماره همراه، کد تایید پیامکی ارسال خواهد شد.</span>
              </div>
              <div className="flex flex-col gap-2 md:col-span-2">
                <label className="font-medium text-xs text-text-espresso flex items-center gap-1.5" htmlFor="edit-email-input">
                  <svg className="w-4 h-4 text-accent-terracotta stroke-current fill-none stroke-2" viewBox="0 0 24 24">
                    <path
                      d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    ></path>
                  </svg>
                  <span>پست الکترونیک (ایمیل)</span>
                </label>
                <input
                  className={`${INPUT} text-left font-mono`}
                  dir="ltr"
                  id="edit-email-input"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
            </div>
            {error && (
              <p className="text-[11px] text-error font-medium" role="alert">
                {error}
              </p>
            )}
            <div className="flex items-center justify-end gap-3 pt-6 border-t border-border-warm/60">
              <button
                className="px-6 py-2.5 rounded-full border border-border-warm text-text-cocoa hover:text-text-espresso hover:bg-surface-sand text-xs font-medium transition-colors"
                type="button"
                onClick={() => setEditing(false)}
              >
                انصراف
              </button>
              <button
                className="px-6 py-2.5 rounded-full bg-accent-terracotta hover:bg-accent-terracotta-deep text-white text-xs font-bold shadow-boutique-sm transition-all flex items-center gap-1.5 hover:scale-[1.02]"
                type="submit"
              >
                <svg className="w-3.5 h-3.5 stroke-current fill-none stroke-2" viewBox="0 0 24 24">
                  <path d="M4.5 12.75l6 6 9-13.5" strokeLinecap="round" strokeLinejoin="round"></path>
                </svg>
                <span>ذخیره تغییرات</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </>
  )
}
