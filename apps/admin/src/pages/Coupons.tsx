import { useState } from 'react'
import { api } from '../lib/api'
import { fa, irrToToman, momentOf, tomanToIrr, whole } from '../lib/format'
import type { Coupon } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { useTitle } from '../ui/guard'
import { Modal } from '../ui/layers'
import { Area, Btn, Empty, Failed, Head, Ib, Inp, Loading, Money, Sel, Tag, Tog } from '../ui/parts'

const KINDS = [['PERCENT', 'درصدی'], ['FIXED', 'مبلغ ثابت']] as const

export default function Coupons() {
  useTitle('کدهای تخفیف')
  const list = useApi<Coupon[]>('/admin/coupons')
  const [form, setForm] = useState<Coupon | 'new' | null>(null)
  const l = list.data
  if (!l) return list.error ? <Failed error={list.error} retry={() => void list.reload()} /> : <Loading />
  const add = <Btn k="p" i="plus" onClick={() => setForm('new')}>کد تخفیف تازه</Btn>
  return <>
    <Head title="کدهای تخفیف" text="تخفیف درصدی یا مبلغ ثابت با تاریخ اعتبار، حداقل خرید و سقف استفاده. هیچ سفارشی با کد تخفیف رایگان کامل نمی‌شود.">{l.length > 0 && add}</Head>
    {l.length ? (
      <div className="card flat">
        <table className="tb li orders">
          <thead><tr><th>کد</th><th>مقدار</th><th>حداقل خرید</th><th>استفاده</th><th>اعتبار تا</th><th>وضعیت</th><th><span className="sr">کارها</span></th></tr></thead>
          <tbody>
            {l.map((c) => (
              <tr key={c.id} className={!c.isActive ? 'gone' : ''}>
                <td><b className="ltr">{c.code}</b></td>
                <td className="nw">{c.kind === 'PERCENT' ? `${fa(c.percent ?? 0)}٪` : <Money irr={c.amountIrr ?? '0'} />}</td>
                <td className="nw">{c.minGoodsIrr === '0' ? '—' : <Money irr={c.minGoodsIrr} />}</td>
                <td className="nw">{fa(c.usedCount)}{c.maxUses !== null ? ` از ${fa(c.maxUses)}` : ''}</td>
                <td className="mu nw">{momentOf(c.endsAt)}</td>
                <td>{c.isActive ? <Tag k="ok">فعال</Tag> : <Tag k="mute">خاموش</Tag>}</td>
                <td><Ib name={`ویرایش ${c.code}`} i="edit" onClick={() => setForm(c)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : <div className="card"><Empty i="percent" title="هنوز کد تخفیفی ثبت نشده است" act={add} /></div>}
    {form && <CouponForm c={form === 'new' ? null : form} close={() => { setForm(null); void list.reload() }} />}
  </>
}

function CouponForm({ c, close }: { c: Coupon | null; close: () => void }) {
  const [code, setCode] = useState(c?.code ?? '')
  const [kind, setKind] = useState<'PERCENT' | 'FIXED'>(c?.kind ?? 'PERCENT')
  const [percent, setPercent] = useState(c?.percent ? String(c.percent) : '10')
  const [amount, setAmount] = useState(c?.amountIrr ? irrToToman(c.amountIrr) : '')
  const [minGoods, setMinGoods] = useState(c && c.minGoodsIrr !== '0' ? irrToToman(c.minGoodsIrr) : '')
  const [maxDisc, setMaxDisc] = useState(c?.maxDiscountIrr ? irrToToman(c.maxDiscountIrr) : '')
  const [maxUses, setMaxUses] = useState(c?.maxUses ? String(c.maxUses) : '')
  const [perUser, setPerUser] = useState(c?.maxUsesPerCustomer ? String(c.maxUsesPerCustomer) : '')
  const [startsAt, setStartsAt] = useState(() => (c ? c.startsAt.slice(0, 16) : new Date().toISOString().slice(0, 16)))
  const [endsAt, setEndsAt] = useState(() => (c ? c.endsAt.slice(0, 16) : new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 16)))
  const [isActive, setIsActive] = useState(c?.isActive ?? true)
  const [note, setNote] = useState(c?.note ?? '')
  const work = useWork()

  const save = () => work.run(() => api(`/admin/coupons${c ? `/${c.id}` : ''}`, {
    method: c ? 'PUT' : 'POST',
    body: {
      code: code.trim().toUpperCase(),
      kind,
      percent: kind === 'PERCENT' ? whole(percent) : null,
      amountIrr: kind === 'FIXED' ? tomanToIrr(amount) : null,
      minGoodsIrr: minGoods.trim() ? (tomanToIrr(minGoods) ?? '0') : '0',
      maxDiscountIrr: kind === 'PERCENT' && maxDisc.trim() ? tomanToIrr(maxDisc) : null,
      maxUses: maxUses.trim() ? whole(maxUses) : null,
      maxUsesPerCustomer: perUser.trim() ? whole(perUser) : null,
      startsAt: new Date(startsAt).toISOString(),
      endsAt: new Date(endsAt).toISOString(),
      isActive,
      note: note.trim() || null,
      ...(c ? { version: c.version } : {}),
    },
  }), 'کد تخفیف ذخیره شد').then((ok) => { if (ok) close() })

  return (
    <Modal title={c ? `ویرایش ${c.code}` : 'کد تخفیف تازه'} busy={work.busy} off={code.trim().length < 3} error={work.text} close={close} save={save}>
      <div className="g2">
        <Inp label="کد (انگلیسی)" dir="ltr" maxLength={32} value={code} set={setCode} error={work.faults['code']} />
        <Sel label="نوع تخفیف" value={kind} set={(v) => setKind(v as 'PERCENT' | 'FIXED')} options={KINDS} />
      </div>
      <div className="g2">
        {kind === 'PERCENT'
          ? <Inp label="درصد (۱ تا ۹۰)" inputMode="numeric" maxLength={3} value={percent} set={setPercent} />
          : <Inp label="مبلغ تخفیف (تومان)" inputMode="numeric" maxLength={16} value={amount} set={setAmount} />}
        <Inp label="حداقل خرید (تومان، اختیاری)" inputMode="numeric" maxLength={16} value={minGoods} set={setMinGoods} />
      </div>
      <div className="g3">
        {kind === 'PERCENT' && <Inp label="سقف تخفیف (تومان)" inputMode="numeric" maxLength={16} value={maxDisc} set={setMaxDisc} />}
        <Inp label="سقف کل استفاده" inputMode="numeric" maxLength={7} value={maxUses} set={setMaxUses} />
        <Inp label="سقف برای هر مشتری" inputMode="numeric" maxLength={4} value={perUser} set={setPerUser} />
      </div>
      <div className="g2">
        <label className="fld"><span>شروع</span><input className="inp" dir="ltr" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} /></label>
        <label className="fld"><span>پایان</span><input className="inp" dir="ltr" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} /></label>
      </div>
      <Area label="یادداشت (اختیاری)" rows={2} maxLength={300} value={note} set={setNote} />
      <Tog on={isActive} set={setIsActive}>فعال باشد</Tog>
    </Modal>
  )
}
