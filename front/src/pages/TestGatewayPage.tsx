import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { QuietPage } from '../components/account/SignedIn'
import { ServerAwayPage } from '../components/common/ServerAway'
import { ApiError } from '../lib/api'
import { toman } from '../lib/catalog'
import { resultPage } from '../lib/checkout'
import { formatPrice, toFa } from '../lib/format'
import { call, explain, type TestPaymentDto } from '../lib/server'
import { NotFoundPage } from './NotFoundPage'

const CHOICES = [
  { outcome: 'PAID', label: 'پرداخت موفق', look: 'bg-stock-sage text-white border-stock-sage' },
  { outcome: 'FAILED', label: 'پرداخت ناموفق', look: 'bg-surface-ivory text-badge-discount border-badge-discount/40' },
  { outcome: 'CANCELLED', label: 'انصراف از پرداخت', look: 'bg-surface-ivory text-text-espresso border-border-warm' },
  { outcome: 'SILENT', label: 'قطع ارتباط با درگاه', look: 'bg-surface-ivory text-text-cocoa border-border-warm' },
] as const

/** Plays the bank until a real gateway is connected. On a server without the test gateway its address does not exist. */
export function TestGatewayPage() {
  const { token = '' } = useParams()
  const navigate = useNavigate()
  const [p, setP] = useState<TestPaymentDto | 'missing' | 'away' | null>(null)
  const [turn, setTurn] = useState(0)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const path = `/payments/test-gateway/${encodeURIComponent(token)}`
  useEffect(() => {
    let here = true
    call<TestPaymentDto>('GET', path).then((x) => here && setP(x), (e: unknown) => here && setP(e instanceof ApiError && e.status === 404 ? 'missing' : 'away'))
    return () => { here = false }
  }, [path, turn])

  if (p === null) return <QuietPage />
  if (p === 'missing') return <NotFoundPage />
  if (p === 'away') return <ServerAwayPage retry={() => { setP(null); setTurn((n) => n + 1) }} />
  const back = resultPage(p.orderNumber)

  const decide = async (outcome: (typeof CHOICES)[number]['outcome']) => {
    if (busy) return
    setBusy(true)
    setProblem('')
    try { await call<null>('POST', path, { outcome }); navigate(back, { replace: true }) } catch (e) { setProblem(explain(e)); setBusy(false) }
  }

  return (
    <main className="main-trim w-full bg-bg-canvas px-4 py-12">
      <section className="max-w-md mx-auto bg-surface-ivory rounded-2xl border-2 border-dashed border-border-warm p-6 sm:p-8 flex flex-col gap-5 text-center">
        <span className="self-center px-3.5 py-1 rounded-full bg-badge-discount-bg text-badge-discount text-xs font-bold">آزمایشی</span>
        <h1 className="text-xl font-bold text-text-espresso">درگاه پرداخت آزمایشی</h1>
        <p className="text-sm text-text-cocoa leading-relaxed">اینجا هیچ پولی جابه‌جا نمی‌شود و اطلاعات کارت پرسیده نمی‌شود. نتیجه‌ی پرداخت را خودتان انتخاب کنید.</p>
        <dl className="bg-surface-cream/60 rounded-xl p-4 text-sm flex flex-col gap-2">
          <div className="flex justify-between"><dt className="text-text-cocoa">شماره سفارش</dt><dd className="font-bold text-text-espresso">{toFa(p.orderNumber)}</dd></div>
          <div className="flex justify-between"><dt className="text-text-cocoa">مبلغ</dt><dd className="font-bold text-accent-terracotta">{formatPrice(toman(p.amountIrr))} تومان</dd></div>
        </dl>
        {p.open ? (
          <div className="flex flex-col gap-2.5">
            {CHOICES.map((c) => (
              <button key={c.outcome} className={`w-full h-11 rounded-xl border text-sm font-bold transition-opacity hover:opacity-90 disabled:opacity-60 ${c.look}`} type="button" disabled={busy} onClick={() => void decide(c.outcome)}>
                {c.label}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-text-espresso" role="status">این پرداخت پایان یافته است.</p>
        )}
        {problem && <p className="text-xs text-rose-700 font-medium" role="alert">{problem}</p>}
        <Link className="text-xs font-semibold text-accent-terracotta hover:underline" to={back}>بازگشت به فروشگاه</Link>
      </section>
    </main>
  )
}
