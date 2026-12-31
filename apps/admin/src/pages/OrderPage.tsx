import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useParams } from 'react-router'
import { api, ApiError, unclear } from '../lib/api'
import { code, dateOf, dg, fa, momentOf } from '../lib/format'
import { attemptOf, canAccept, canAsk, canCancel, gatewayName, localPhone, NEXT, place, STATES, type Step, WAY } from '../lib/orders'
import { useSession } from '../lib/session'
import type { Order, ShopTexts } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { Modal } from '../ui/layers'
import { useTitle } from '../ui/guard'
import { Area, Btn, Failed, Head, Icon, Inp, Loading, Money, Note, Pic, Tag } from '../ui/parts'
import { pictureOf } from './shared'

type Ask = 'ship' | 'code' | 'deliver' | 'cancel' | 'accept'
const ACTOR = { CUSTOMER: 'مشتری', SYSTEM: 'خودکار', STAFF: 'همکار' }, off = (i: Order['items'][number]) => BigInt(i.unitGrossIrr) > BigInt(i.unitPriceIrr)
/** Is this question still one that the order allows, as it stands now? */
const fits = (a: Ask, o: Order) => a === 'cancel' ? canCancel(o.status) : a === 'accept' ? canAccept(o) : a === 'ship' ? o.status === 'PROCESSING' : o.status === 'SHIPPED'

export default function OrderPage() {
  const { id } = useParams(), { can } = useSession(), page = useApi<Order>(`/admin/orders/${id}`), work = useWork(), [open, setOpen] = useState<Ask | null>(null), [tracking, setTracking] = useState(''), [reason, setReason] = useState(''), [blind, setBlind] = useState(false), o = page.data
  useTitle(o ? `سفارش ${dg(o.number)}` : 'سفارش')
  if (!o) return page.error ? <Failed error={page.error} retry={() => void page.reload()} /> : <Loading />
  const show = (a: Ask | null) => { work.clear(); setBlind(false); setTracking(a === 'code' ? o.trackingCode ?? '' : ''); setReason(''); setOpen(a) }
  /** After a refusal or a lost answer the order is read again first: what is offered then is what is possible now. */
  const send = (path: string, body: object | undefined, done?: string) => work.run(async () => {
    try { page.set(await api<Order>(`/admin/orders/${id}/${path}`, { method: 'POST', body, timeout: 40_000 })); setOpen(null) } catch (e) {
      if (e instanceof ApiError && (unclear(e) || e.status === 409)) { if (e.code === 'PAYMENT_UNKNOWN') setBlind(true); else if (e.code !== 'OUT_OF_STOCK') setOpen(null); await page.reload() }
      throw e
    }
  }, done)
  const step = (to: Step, done: string, trackingCode?: string | null) => send('steps', { version: o.version, to, ...(trackingCode === undefined ? {} : { trackingCode }) }, done)
  const next = can('orders.fulfil') ? NEXT[o.status] : undefined, ask = open && fits(open, o) ? open : null, moved = work.error && ['VERSION_CONFLICT', 'INVALID_STATE'].includes(work.error.code), lost = work.error && unclear(work.error), old = !!page.error, pii = can('customers.pii'), to = o.shipTo, paid = o.payments?.find((p) => p.status === 'SUCCEEDED')
  return <><Head title={<>سفارش {dg(o.number)} <Tag k={STATES[o.status][0]}>{STATES[o.status][1]}</Tag></>} up={{ to: '/orders', name: 'سفارش‌ها' }} text={`ثبت در ${momentOf(o.placedAt)}`}>
    {canCancel(o.status) && can('orders.cancel') && <Btn k="t" disabled={work.busy || old} onClick={() => show('cancel')}>لغو سفارش</Btn>}{o.paidAt && pii && <Btn i="receipt" onClick={() => print()}>چاپ فاکتور</Btn>}
    {canAccept(o) && can('orders.cancel') && <Btn k="p" i="check" disabled={work.busy || old} onClick={() => show('accept')}>پذیرفتن پرداخت</Btn>}
    {next && <Btn k="p" i={next[0] === 'SHIPPED' ? 'truck' : next[0] === 'DELIVERED' ? 'check' : 'box'} busy={work.busy && !ask} disabled={old} onClick={() => { if (next[0] === 'PROCESSING') void step(...([next[0], next[2]] as const)); else show(next[0] === 'SHIPPED' ? 'ship' : 'deliver') }}>{next[1]}</Btn>}</Head>
    <div className="stack16">
      {old && <Note i="warn" k="w">وضعیت تازه‌ی این سفارش خوانده نشد؛ آن‌چه می‌بینید شاید قدیمی باشد.<Btn k="s" i="refresh" onClick={() => void page.reload()}>دوباره</Btn></Note>}
      {!ask && work.text && <p className="err" role="alert">{moved ? 'سفارش در این فاصله عوض شده بود. کاری انجام نشد؛ وضعیت تازه‌ی آن را این‌جا می‌بینید.' : lost && !old ? 'پاسخ سرور نرسید. سفارش دوباره خوانده شد؛ وضعیت فعلی آن را این‌جا می‌بینید.' : work.text}</p>}
      {o.status === 'PAYMENT_REVIEW' && <Note i="warn" k="w">{canAccept(o) ? 'پول این سفارش رسیده، ولی دیرتر از زمانش یا بعد از پایان سفارش. اگر کالا هنوز هست پرداخت را بپذیرید، وگرنه سفارش را لغو کنید.' : 'روشن نیست که پول این سفارش درست پرداخت شده است و باید کسی تصمیم بگیرد. از درگاه بپرسید؛ تا روشن شدن آن چیزی نفرستید. اگر پولی نرسیده است سفارش را لغو کنید تا کالاهایش آزاد شود.'}</Note>}
      {o.refundDueIrr !== '0' && <Note i="coins" k="w"><b><Money irr={o.refundDueIrr} /></b> بدهکار به مشتری است. برای ثبت مرجوعی یا بازپرداخت، از بخش «مرجوعی و بازپرداخت» در منو اقدام کنید.</Note>}
      {(WAY as readonly string[]).includes(o.status) && <section className="card"><Way o={o} /></section>}
      <div className="duo"><div className="stack16">
        <section className="card"><h2>کالاها</h2><ul className="oi">{o.items.map((i) => <li className="row" key={i.variantId}><Pic url={pictureOf(i.picture ?? undefined, 160)} s={54} /><div className="grow cut"><b className="cut">{i.name}</b><small className="mu">{i.colorName}، {i.sizeLabel}، {fa(i.qty)} عدد{off(i) && ' (با تخفیف)'}<br /><span className="ltr">{i.sku}</span></small></div><Money irr={i.lineTotalIrr} /></li>)}</ul>
          <div className="kv"><span>کالاها</span><Money irr={o.itemsGrossIrr} /></div>{o.discountIrr !== '0' && <div className="kv"><span>تخفیف محصول‌ها</span><Money irr={o.discountIrr} /></div>}<div className="kv"><span>ارسال با {o.shippingName}</span>{o.shippingIrr === '0' ? <span className="up">رایگان</span> : <Money irr={o.shippingIrr} />}</div><div className="kv tot2"><b>جمع</b><b><Money irr={o.totalIrr} /></b></div></section>
        {o.payments && <section className="card"><div className="fpart"><h2>پرداخت</h2>{canAsk(o) && <Btn k="s" i="refresh" busy={work.busy && !ask} onClick={() => void send('payment/check', undefined, 'از درگاه پرسیده شد')}>پرسیدن از درگاه</Btn>}</div>
          {o.payments.length ? o.payments.map((p) => <div className="kv" key={p.id}><span>{gatewayName(p.provider)}، {momentOf(p.createdAt)}{(p.reference || p.maskedPan) && <small className="mu blk">{p.reference && <>شماره‌ی پیگیری <span className="ltr">{p.reference}</span></>}{p.maskedPan && <> کارت <span className="ltr">{p.maskedPan}</span></>}</small>}</span><span className="pay"><Tag k={attemptOf(p)[0]}>{attemptOf(p)[1]}</Tag><Money irr={p.receivedIrr ?? p.amountIrr} /></span></div>) : <p className="mu">هنوز پرداختی شروع نشده است.</p>}
          {o.payments.some((p) => p.provider === 'sandbox') && <Note i="eye">این پرداخت آزمایشی است و پولی جابه‌جا نشده است.</Note>}</section>}
      </div><div className="stack16">
        <section className="card"><h2>گیرنده</h2><p><b>{to.recipient}</b><br /><span className="ltr">{dg(localPhone(to.phone))}</span></p><p>{place(to)}{pii && <><br />{to.street}<br />کد پستی <span className="ltr">{dg(to.postalCode)}</span></>}</p>{to.note && <Note>{to.note}</Note>}{!pii && <p className="mu sm">تلفن و نشانی کامل در دسترسی شما نیست.</p>}</section>
        {(o.status === 'SHIPPED' || o.trackingCode) && <section className="card"><div className="fpart"><h2>کد رهگیری</h2>{o.status === 'SHIPPED' && can('orders.fulfil') && <Btn k="s" i="edit" disabled={work.busy || old} onClick={() => show('code')}>{o.trackingCode ? 'اصلاح' : 'نوشتن کد'}</Btn>}</div><p>{o.trackingCode ? <span className="ltr">{o.trackingCode}</span> : <span className="mu">هنوز نوشته نشده است.</span>}</p></section>}
        <section className="card"><h2>سابقه</h2><ul className="log">{[...o.steps].reverse().map((s, i) => <li key={i}><b>{STATES[s.status][1]}</b><small className="mu">{momentOf(s.at)}، {s.staffName ?? ACTOR[s.actor]}</small>{s.note && <span>{s.note}</span>}</li>)}</ul></section>
      </div></div></div>
    {(ask === 'ship' || ask === 'code') && <Modal title={ask === 'ship' ? 'سفارش ارسال شد؟' : 'کد رهگیری'} yes={ask === 'ship' ? 'ارسال شد' : 'ذخیره'} busy={work.busy} error={work.text && !work.faults['trackingCode'] && work.text} close={() => show(null)} save={() => step('SHIPPED', ask === 'ship' ? 'سفارش ارسال شد' : 'کد رهگیری ذخیره شد', code(tracking) || null).then(() => {})}>
      <Inp label="کد رهگیری (اختیاری)" dir="ltr" data-first maxLength={60} value={tracking} set={setTracking} error={work.faults['trackingCode'] && 'کد رهگیری دست‌کم ۳ نویسه است.'} hint="مشتری این کد را در صفحه‌ی سفارش می‌بیند. بعداً هم می‌شود آن را نوشت." /></Modal>}
    {ask === 'deliver' && <Modal plain title="سفارش به دست مشتری رسید؟" yes="رسید" busy={work.busy} error={work.text} close={() => show(null)} save={() => step('DELIVERED', 'سفارش تحویل شد').then(() => {})}><p>بعد از این، سفارش بسته است و به مرحله‌ی قبل برنمی‌گردد.</p></Modal>}
    {ask === 'accept' && <Modal plain title="پذیرفتن پرداخت" yes="می‌پذیرم" busy={work.busy} error={work.text} close={() => show(null)} save={() => send('accept', { version: o.version }, 'پرداخت پذیرفته شد').then(() => {})}><p>سفارش پرداخت‌شده می‌شود و کالاهایش از انبار کم می‌شود.</p></Modal>}
    {ask === 'cancel' && <Modal danger title={blind ? 'لغو بدون پاسخ درگاه' : 'لغو سفارش'} yes={blind ? 'با این حال لغو شود' : 'سفارش لغو شود'} busy={work.busy} off={reason.trim().length < 3} error={blind ? null : work.text} close={() => show(null)} save={() => send('cancel', { version: o.version, reason: reason.trim(), ...(blind ? { withoutAnswer: true } : {}) }, 'سفارش لغو شد').then(() => {})}>
      {blind ? <Note i="warn" k="w">درگاه هنوز نگفته است که پول این سفارش پرداخت شده یا نه. اگر حالا لغو کنید کالاها آزاد می‌شود. سیستم تا یک روز دیگر هم از درگاه می‌پرسد؛ اگر معلوم شود پول رسیده است، سفارش دوباره به «بررسی پرداخت» می‌آید.</Note>
        : <p>{o.status === 'PAID' || o.status === 'PROCESSING' ? 'کالاها به موجودی انبار برمی‌گردد و مبلغ پرداخت‌شده بدهی شما به مشتری می‌شود. پنل خودش پولی برنمی‌گرداند.' : 'کالاهای نگه‌داشته‌شده آزاد می‌شود. پیش از لغو، یک بار دیگر از درگاه پرسیده می‌شود.'}</p>}
      <Area label="دلیل" hint="فقط همکاران می‌بینند." maxLength={300} rows={2} value={reason} set={setReason} /></Modal>}
    {o.paidAt && pii && <Paper o={o} reference={paid?.reference ?? null} provider={paid?.provider ?? null} />}</>
}
const Way = ({ o }: { o: Order }) => { const at = (WAY as readonly string[]).indexOf(o.status), when = (s: string) => o.steps.findLast((x) => x.status === s)?.at; return <ol className="steps in">{WAY.map((s, i) => <li key={s} className={i === at ? 'on' : i < at ? 'past' : ''} aria-current={i === at ? 'step' : undefined}><i>{i < at ? <Icon n="check" s={13} /> : fa(i + 1)}</i><span>{STATES[s][1]}{i <= at && when(s) && <small className="mu blk">{momentOf(when(s)!)}</small>}</span></li>)}</ol> }

/** The invoice on paper. On the screen it is not there. No tax and no number of a tax office: the shop has given none (D-16). */
function Paper({ o, reference, provider }: { o: Order; reference: string | null; provider: string | null }) {
  const texts = useApi<Pick<ShopTexts, 'phone'>>('/shop-texts').data, to = o.shipTo
  return createPortal(<div className="paper"><header><div><h1>فسقلی</h1><p>فاکتور فروش{o.status === 'CANCELLED' && '، سفارش لغوشده'}</p>{texts?.phone && <p>تلفن <span className="ltr">{texts.phone}</span></p>}</div><div><b>{dg(o.number)}</b><p>{dateOf(o.placedAt)}</p></div></header>
    <section><b>{to.recipient}</b>، <span className="ltr">{dg(localPhone(to.phone))}</span><br />{place(to)}، {to.street}<br />کد پستی <span className="ltr">{dg(to.postalCode)}</span>{to.note && <><br />{to.note}</>}</section>
    <table><thead><tr><th>ردیف</th><th>کالا</th><th>تعداد</th><th>قیمت واحد</th><th>تخفیف</th><th>جمع (تومان)</th></tr></thead><tbody>{o.items.map((i, n) => <tr key={i.variantId}><td>{fa(n + 1)}</td><td>{i.name}<br /><small>{i.colorName}، {i.sizeLabel}، <span className="ltr">{i.sku}</span></small></td><td>{fa(i.qty)}</td><td><Money irr={i.unitGrossIrr} /></td><td><Money irr={String((BigInt(i.unitGrossIrr) - BigInt(i.unitPriceIrr)) * BigInt(i.qty))} /></td><td><Money irr={i.lineTotalIrr} /></td></tr>)}</tbody></table>
    <dl><div><dt>کالاها</dt><dd><Money irr={o.itemsGrossIrr} /></dd></div>{o.discountIrr !== '0' && <div><dt>تخفیف</dt><dd><Money irr={o.discountIrr} /></dd></div>}<div><dt>ارسال با {o.shippingName}</dt><dd>{o.shippingIrr === '0' ? 'رایگان' : <Money irr={o.shippingIrr} />}</dd></div><div className="sum"><dt>جمع پرداخت‌شده</dt><dd><Money irr={o.totalIrr} /></dd></div>{o.refundDueIrr !== '0' && <div><dt>قابل بازگشت به مشتری</dt><dd><Money irr={o.refundDueIrr} /></dd></div>}</dl>
    {provider && <p>{gatewayName(provider)}{reference && <>، شماره‌ی پیگیری <span className="ltr">{reference}</span></>}{provider === 'sandbox' && '. این پرداخت آزمایشی است و پولی جابه‌جا نشده است.'}</p>}</div>, document.body)
}
