import { useState, type FormEvent } from 'react'
import { Modal } from '../../components/common/Modal'
import { NeshanLocationPicker } from '../../components/map/NeshanLocationPicker'
import { useAccount, useMineHere } from '../../context/account'
import { useToast } from '../../context/toast'
import { CITIES, PROVINCES, provinceOf, validateDestination } from '../../lib/checkout'
import { cx, formatPhone, toEn, toFa } from '../../lib/format'
import { localPhone } from '../../lib/orders'
import { explain, type AddressDto, type AddressInput } from '../../lib/server'

const FIELD = 'w-full bg-surface-sand/50 rounded-xl border border-border-warm/80 px-3 py-2 text-text-espresso outline-none focus:border-accent-terracotta focus:bg-white transition-all'
const PIN = (
  <>
    <path d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" strokeLinecap="round" strokeLinejoin="round"></path>
    <path d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" strokeLinecap="round" strokeLinejoin="round"></path>
  </>
)
const HOME_ICON =
  'M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25'
const OFFICE_ICON =
  'M3.75 21h16.5M4.5 3h15M5.25 3v18m13.5-18v18M9 6.75h1.5m-1.5 3h1.5m-1.5 3h1.5m3-6H15m-1.5 3H15m-1.5 3H15M9 21v-3.375c0-.621.504-1.125 1.125-1.125h3.75c.621 0 1.125.504 1.125 1.125V21'
const EDIT_ICON =
  'M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487zm0 0L19.5 7.125'
const TRASH_ICON =
  'M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0'
const PLUS = <path d="M12 4.5v15m7.5-7.5h-15" strokeLinecap="round" strokeLinejoin="round"></path>

type Draft = {
  recipient: string
  phone: string
  province: string
  city: string
  street: string
  postalCode: string
  title: string
  isDefault: boolean
  lat?: number
  lng?: number
}
const EMPTY: Draft = { recipient: '', phone: '', province: '', city: '', street: '', postalCode: '', title: '', isDefault: false }

const inputOf = (a: AddressDto): AddressInput => ({ title: a.title, recipient: a.recipient, phone: a.phone, province: a.province, city: a.city, street: a.street, postalCode: a.postalCode, note: a.note, lat: a.lat, lng: a.lng })

function AddressCard({ address, isDefault, onEdit, onDelete, onDefault }: { address: AddressDto; isDefault: boolean; onEdit: () => void; onDelete: () => void; onDefault: () => void }) {
  return (
    <div
      className={cx(
        'address-card bg-surface-ivory rounded-[22px] p-4 sm:p-6 transition-all shadow-boutique relative flex flex-col gap-4 sm:gap-5 group',
        isDefault ? 'border-2 border-accent-terracotta/40 hover:border-accent-terracotta' : 'border border-border-warm hover:border-accent-terracotta/70',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border-warm/60">
        <div className="flex items-center gap-3">
          <div className={cx('w-10 h-10 rounded-2xl bg-surface-cream flex items-center justify-center border border-border-warm/70 shrink-0 shadow-sm', isDefault ? 'text-accent-terracotta' : 'text-text-cocoa')}>
            <svg className="w-5 h-5 stroke-current fill-none stroke-[1.8]" viewBox="0 0 24 24">
              <path d={/کار|دفتر|شرکت/.test(address.title) ? OFFICE_ICON : HOME_ICON} strokeLinecap="round" strokeLinejoin="round"></path>
            </svg>
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-text-espresso">{address.title}</h2>
          </div>
        </div>
        {isDefault ? (
          <span className="default-badge inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-stock-sage-bg text-stock-sage text-xs font-semibold border border-stock-sage/20 shadow-sm">
            <svg className="w-3.5 h-3.5 stroke-current fill-none stroke-2" viewBox="0 0 24 24">
              <path d="M4.5 12.75l6 6 9-13.5" strokeLinecap="round" strokeLinejoin="round"></path>
            </svg>
            <span>آدرس پیش‌فرض تحویل</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={onDefault}
            className="set-default-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface-cream hover:bg-accent-terracotta hover:text-white text-text-roasted text-xs font-semibold border border-border-warm transition-all cursor-pointer shadow-sm"
          >
            <span className="w-2 h-2 rounded-full border border-current"></span>
            <span>انتخاب به‌عنوان پیش‌فرض</span>
          </button>
        )}
      </div>
      <div className="flex flex-col gap-3 text-xs text-text-roasted leading-relaxed">
        <div className="flex flex-wrap items-center gap-y-2 gap-x-4 text-text-cocoa font-medium">
          <div className="flex items-center gap-1.5 bg-surface-sand/50 px-2.5 py-1 rounded-lg border border-border-warm/40">
            <span className="text-text-cocoa/70">تحویل‌گیرنده:</span>
            <strong className="text-text-espresso font-semibold">{address.recipient}</strong>
          </div>
          <div className="flex items-center gap-1.5 bg-surface-sand/50 px-2.5 py-1 rounded-lg border border-border-warm/40">
            <span className="text-text-cocoa/70">شماره تماس:</span>
            <span className="font-mono dir-ltr text-text-espresso font-semibold">{formatPhone(localPhone(address.phone))}</span>
          </div>
          <div className="flex items-center gap-1.5 bg-surface-sand/50 px-2.5 py-1 rounded-lg border border-border-warm/40">
            <span className="text-text-cocoa/70">استان و شهر:</span>
            <span className="text-text-espresso font-semibold">
              استان {address.province}، شهر {address.city}
            </span>
          </div>
        </div>
        <div className="flex items-start gap-2.5 pt-1.5">
          <svg className="w-4 h-4 text-accent-terracotta shrink-0 mt-0.5 stroke-current fill-none stroke-2" viewBox="0 0 24 24">
            {PIN}
          </svg>
          <p className="text-xs sm:text-sm font-medium text-text-espresso leading-relaxed">{address.street}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-text-cocoa">
          <span className="px-2.5 py-0.5 rounded-md bg-surface-sand text-text-roasted font-mono font-bold border border-border-warm/60">کد پستی: {toFa(address.postalCode)}</span>
          {address.lat && address.lng && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-stock-sage-bg text-stock-sage font-medium border border-stock-sage/20">
              <span>📍</span>
              <span>موقعیت روی نقشه ثبت شده است</span>
            </span>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3.5 border-t border-border-warm/50">
        <div className="flex items-center gap-2">
          {isDefault ? (
            <span className="text-[11px] text-stock-sage flex items-center gap-1.5 font-medium">
              <span className="w-2 h-2 rounded-full bg-stock-sage animate-pulse"></span>
              هنگام خرید، این نشانی از پیش انتخاب شده است
            </span>
          ) : address.note ? (
            <span className="text-[11px] text-text-cocoa flex items-center gap-1.5 font-medium">
              <svg className="w-3.5 h-3.5 text-accent-terracotta stroke-current fill-none stroke-2 shrink-0" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="10"></circle>
                <polyline points="12 6 12 12 16 14"></polyline>
              </svg>
              {address.note}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onEdit}
            className="px-3.5 py-1.5 rounded-full border border-border-warm hover:border-accent-terracotta hover:bg-surface-cream text-text-espresso hover:text-accent-terracotta text-xs font-semibold transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <svg className="w-3.5 h-3.5 stroke-current fill-none stroke-2" viewBox="0 0 24 24">
              <path d={EDIT_ICON} strokeLinecap="round" strokeLinejoin="round"></path>
            </svg>
            <span>ویرایش نشانی</span>
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="px-3.5 py-1.5 rounded-full border border-border-warm hover:border-error hover:bg-red-50/50 text-text-cocoa hover:text-error text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <svg className="w-3.5 h-3.5 stroke-current fill-none stroke-2" viewBox="0 0 24 24">
              <path d={TRASH_ICON} strokeLinecap="round" strokeLinejoin="round"></path>
            </svg>
            <span>حذف</span>
          </button>
        </div>
      </div>
    </div>
  )
}

/** «/account/addresses» — ui/_10. */
export function AddressesPage() {
  const { saveAddress, deleteAddress } = useAccount()
  const { addresses } = useMineHere()
  const { showToast } = useToast()
  const [busy, setBusy] = useState(false)
  const [map, setMap] = useState(0)
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft } | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [error, setError] = useState('')

  // Default address first, as in the approved layout.
  const sorted = [...addresses].sort((a, b) => Number(b.isDefault) - Number(a.isDefault))

  const openAdd = () => {
    setError('')
    setEditing({ id: null, draft: { ...EMPTY, isDefault: addresses.length === 0 } })
  }
  const openEdit = (a: AddressDto) => {
    setError('')
    setEditing({
      id: a.id,
      draft: {
        recipient: a.recipient,
        phone: localPhone(a.phone),
        province: a.province,
        city: a.city,
        street: a.street,
        postalCode: a.postalCode,
        title: a.title,
        isDefault: a.isDefault,
        lat: a.lat ?? undefined,
        lng: a.lng ?? undefined,
      },
    })
  }
  const setDraft = (patch: Partial<Draft>) => setEditing((e) => (e ? { ...e, draft: { ...e.draft, ...patch } } : e))

  /** Another town: the point on the map is not there any more. */
  const move = (patch: Partial<Draft>) => { setDraft({ ...patch, lat: undefined, lng: undefined }); setMap((n) => n + 1) }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!editing || busy) return
    const d = editing.draft
    const phone = toEn(d.phone).replace(/\D/g, '')
    const postal = toEn(d.postalCode).replace(/\D/g, '')
    if (!/^09\d{9}$/.test(phone)) return setError('شماره همراه باید ۱۱ رقم و با ۰۹ شروع شود.')
    if (!/^\d{10}$/.test(postal)) return setError('کد پستی باید ۱۰ رقم باشد.')
    const bad = validateDestination({ ...d, phone, postalCode: postal, note: '' })
    if (bad.recipient) return setError('نام تحویل‌گیرنده را کامل وارد کنید.')
    if (bad.province || bad.city) return setError('استان و شهر را وارد کنید.')
    if (bad.street) return setError('نشانی را کامل‌تر وارد کنید.')
    setBusy(true)
    setError('')
    try {
      await saveAddress(editing.id, {
        title: d.title.trim() || `آدرس ${d.city.trim()}`.slice(0, 40), recipient: d.recipient.trim(), phone, province: d.province, city: d.city.trim(), street: d.street.trim(), postalCode: postal,
        note: addresses.find((a) => a.id === editing.id)?.note ?? null, lat: d.lat ?? null, lng: d.lng ?? null, isDefault: d.isDefault,
      })
      setEditing(null)
    } catch (err) { setError(explain(err)) } finally { setBusy(false) }
  }

  return (
    <>
      <div className="bg-surface-ivory rounded-[24px] p-6 sm:p-7 border border-border-warm shadow-boutique transition-all">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex flex-col gap-2 max-w-xl">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-5 bg-accent-terracotta rounded-full"></span>
                <h1 className="text-xl sm:text-2xl font-bold text-text-espresso tracking-tight">آدرس‌های من</h1>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-cream text-accent-terracotta-deep text-xs font-semibold border border-border-warm/70 shadow-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-accent-terracotta"></span>
                {toFa(addresses.length)} نشانی ثبت‌شده
              </span>
            </div>
            <p className="text-xs sm:text-sm text-text-cocoa leading-relaxed">آدرس‌های شخصی و آدرس‌های تحویل شما برای سفارشات سریع و دقیق در این بخش نگهداری می‌شوند.</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openAdd}
              className="px-5 py-2.5 rounded-full bg-accent-terracotta hover:bg-accent-terracotta-deep text-white text-xs font-bold shadow-boutique-sm transition-all flex items-center gap-2 hover:scale-[1.02] cursor-pointer"
            >
              <svg className="w-4 h-4 stroke-current fill-none stroke-2" viewBox="0 0 24 24">
                {PLUS}
              </svg>
              <span>افزودن آدرس جدید</span>
            </button>
          </div>
        </div>
      </div>

      {sorted.length > 0 ? (
        <div className="flex flex-col gap-5">
          {sorted.map((a) => (
            <AddressCard
              key={a.id}
              address={a}
              isDefault={a.isDefault}
              onEdit={() => openEdit(a)}
              onDelete={() => setDeleting(a.id)}
              onDefault={() => void saveAddress(a.id, { ...inputOf(a), isDefault: true }).catch((e: unknown) => showToast(explain(e)))}
            />
          ))}
        </div>
      ) : (
        <div className="bg-surface-ivory rounded-[20px] p-10 sm:p-14 border border-border-warm shadow-boutique flex flex-col items-center text-center">
          <div className="w-20 h-20 rounded-full bg-surface-sand/80 flex items-center justify-center text-text-cocoa/70 mb-4 border border-border-warm/70">
            <svg className="w-9 h-9 stroke-current fill-none stroke-[1.5]" viewBox="0 0 24 24">
              {PIN}
            </svg>
          </div>
          <h2 className="text-base sm:text-lg font-bold text-text-espresso mb-1.5">هنوز آدرسی ثبت نکردی</h2>
          <p className="text-xs sm:text-sm text-text-cocoa max-w-sm mb-6 leading-relaxed">برای راحت‌تر و سریع‌تر شدن خریدهای بعدی، اولین آدرس تحویل خودت رو اضافه کن.</p>
          <button
            type="button"
            onClick={openAdd}
            className="px-6 py-2.5 rounded-full bg-accent-terracotta hover:bg-accent-terracotta-deep text-white text-xs font-semibold shadow-boutique-sm transition-colors inline-flex items-center gap-2 cursor-pointer"
          >
            <svg className="w-4 h-4 stroke-current fill-none stroke-2" viewBox="0 0 24 24">
              {PLUS}
            </svg>
            <span>افزودن اولین آدرس</span>
          </button>
        </div>
      )}

      <div className="bg-surface-cream/50 rounded-[20px] p-4 sm:p-5 border border-border-warm/80 flex items-center gap-3.5 text-xs text-text-cocoa shadow-sm">
        <div className="w-9 h-9 rounded-xl bg-surface-ivory flex items-center justify-center text-accent-terracotta border border-border-warm/70 shrink-0 shadow-sm">
          <svg className="w-4.5 h-4.5 stroke-current fill-none stroke-2" viewBox="0 0 24 24">
            <path
              d="M12 21a9.004 9.004 0 008.716-6.747M12 21a9.004 9.004 0 01-8.716-6.747M12 21V3m0 0a9 9 0 018.716 5.253M12 3a9 9 0 00-8.716 5.253"
              strokeLinecap="round"
              strokeLinejoin="round"
            ></path>
          </svg>
        </div>
        <p className="leading-relaxed">
          <strong className="text-text-espresso font-semibold ml-1">نکته مهم تحویل:</strong> برای تجربه خرید سریع‌تر و تحویل بدون دغدغه، آدرس‌های پرکاربرد خود را به‌روز نگه دارید.
        </p>
      </div>

      {/* Add / edit address */}
      <Modal open={editing !== null} onClose={() => setEditing(null)} overlayClassName="theme-account tw-forms bg-black/50 backdrop-blur-sm p-4 overflow-y-auto" label="افزودن یا ویرایش آدرس">
        {editing && (
          <div className="bg-surface-ivory rounded-[24px] max-w-xl w-full border border-border-warm shadow-boutique-lg overflow-hidden my-8 relative flex flex-col">
            <div className="px-6 py-4 bg-surface-cream/60 border-b border-border-warm/70 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-4 bg-accent-terracotta rounded-full"></span>
                <h3 className="text-sm sm:text-base font-bold text-text-espresso">{editing.id ? 'ویرایش نشانی' : 'افزودن آدرس جدید'}</h3>
              </div>
              <button
                type="button"
                aria-label="بستن"
                onClick={() => setEditing(null)}
                className="w-8 h-8 rounded-full bg-surface-sand hover:bg-border-warm text-text-cocoa flex items-center justify-center transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4 stroke-current fill-none stroke-2" viewBox="0 0 24 24">
                  <path d="M6 18L18 6M6 6l12 12" strokeLinecap="round" strokeLinejoin="round"></path>
                </svg>
              </button>
            </div>
            <form className="p-6 flex flex-col gap-4 text-xs" onSubmit={onSubmit}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="font-medium text-text-espresso" htmlFor="input-recipient">
                    نام و نام خانوادگی تحویل‌گیرنده <span className="text-error">*</span>
                  </label>
                  <input className={FIELD} id="input-recipient" placeholder="مثال: سارا احمدی" required type="text" value={editing.draft.recipient} onChange={(e) => setDraft({ recipient: e.target.value })} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="font-medium text-text-espresso" htmlFor="input-phone">
                    شماره تلفن همراه <span className="text-error">*</span>
                  </label>
                  <input
                    className={cx(FIELD, 'text-left font-mono')}
                    dir="ltr"
                    id="input-phone"
                    placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                    required
                    type="tel"
                    inputMode="numeric"
                    value={editing.draft.phone}
                    onChange={(e) => setDraft({ phone: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="font-medium text-text-espresso" htmlFor="input-province">
                    استان <span className="text-error">*</span>
                  </label>
                  <select
                    className={FIELD}
                    id="input-province"
                    required
                    value={editing.draft.province}
                    onChange={(e) => move({ province: e.target.value, city: '' })}
                  >
                    <option value="" disabled>انتخاب کنید</option>
                    {PROVINCES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="font-medium text-text-espresso" htmlFor="input-city">
                    شهر <span className="text-error">*</span>
                  </label>
                  <input className={FIELD} id="input-city" type="text" list="input-cities" required maxLength={60} value={editing.draft.city} onChange={(e) => move({ city: e.target.value })} />
                  <datalist id="input-cities">
                    {(CITIES[editing.draft.province] ?? []).map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="font-medium text-text-espresso" htmlFor="input-address-detail">
                  نشانی دقیق پستی <span className="text-error">*</span>
                </label>
                <textarea
                  className={cx(FIELD, 'resize-none leading-relaxed')}
                  id="input-address-detail"
                  placeholder="نام خیابان، کوچه، پلاک، واحد یا طبقه..."
                  required
                  rows={2}
                  value={editing.draft.street}
                  onChange={(e) => setDraft({ street: e.target.value })}
                />
              </div>

              {/* Neshan Interactive Location Picker */}
              <div className="flex flex-col gap-1.5">
                <NeshanLocationPicker
                  heading="موقعیت نشانی روی نقشه"
                  key={map}
                  lat={editing.draft.lat}
                  lng={editing.draft.lng}
                  initialProvince={editing.draft.province || undefined}
                  initialCity={editing.draft.city || undefined}
                  address={editing.draft.street}
                  onChange={({ lat, lng, province, city, address }) => {
                    const known = provinceOf(province)
                    setDraft({
                      lat,
                      lng,
                      ...(known ? { province: known } : {}),
                      ...(city ? { city } : {}),
                      ...(address ? { street: address } : {}),
                    })
                  }}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="font-medium text-text-espresso" htmlFor="input-postal">
                    کد پستی ۱۰ رقمی <span className="text-error">*</span>
                  </label>
                  <input
                    className={cx(FIELD, 'text-left font-mono')}
                    dir="ltr"
                    id="input-postal"
                    maxLength={10}
                    placeholder="۱۹۹۱۷۳۴۵۱۲"
                    required
                    type="text"
                    inputMode="numeric"
                    value={editing.draft.postalCode}
                    onChange={(e) => setDraft({ postalCode: e.target.value })}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="font-medium text-text-espresso" htmlFor="input-title">عنوان آدرس (اختیاری)</label>
                  <input className={FIELD} id="input-title" maxLength={40} placeholder="مثال: منزل، محل کار، خانه مادربزرگ" type="text" value={editing.draft.title} onChange={(e) => setDraft({ title: e.target.value })} />
                </div>
              </div>
              <label className="flex items-center gap-2 pt-1 cursor-pointer select-none text-text-roasted">
                <input
                  className="rounded text-accent-terracotta focus:ring-accent-terracotta w-4 h-4 border-border-warm"
                  type="checkbox"
                  checked={editing.draft.isDefault}
                  onChange={(e) => setDraft({ isDefault: e.target.checked })}
                />
                <span>ثبت به‌عنوان آدرس پیش‌فرض جهت تحویل سفارش‌ها</span>
              </label>
              {error && (
                <p className="text-[11px] text-error font-medium" role="alert">
                  {error}
                </p>
              )}
              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-border-warm/60">
                <button
                  className="px-4 py-2 rounded-full border border-border-warm text-text-cocoa hover:text-text-espresso hover:bg-surface-sand text-xs font-medium transition-colors cursor-pointer"
                  type="button"
                  onClick={() => setEditing(null)}
                >
                  انصراف
                </button>
                <button className="px-6 py-2 rounded-full bg-accent-terracotta hover:bg-accent-terracotta-deep text-white text-xs font-bold shadow-boutique-sm transition-all cursor-pointer" type="submit" disabled={busy}>
                  ذخیره نشانی
                </button>
              </div>
            </form>
          </div>
        )}
      </Modal>

      {/* Delete confirmation */}
      <Modal open={deleting !== null} onClose={() => setDeleting(null)} overlayClassName="theme-account bg-black/50 backdrop-blur-sm p-4" label="حذف آدرس">
        <div className="bg-surface-ivory rounded-[24px] max-w-sm w-full border border-border-warm shadow-boutique-lg p-6 text-center flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-red-50 text-error flex items-center justify-center border border-error/20 mb-1">
            <svg className="w-6 h-6 stroke-current fill-none stroke-2" viewBox="0 0 24 24">
              <path
                d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
                strokeLinecap="round"
                strokeLinejoin="round"
              ></path>
            </svg>
          </div>
          <h3 className="text-sm sm:text-base font-bold text-text-espresso">آیا از حذف این آدرس مطمئن هستید؟</h3>
          <p className="text-xs text-text-cocoa leading-relaxed">این آدرس از لیست آدرس‌های حساب کاربری شما حذف خواهد شد و دیگر در مراحل تسویه حساب نمایش داده نمی‌شود.</p>
          <div className="flex items-center justify-center gap-2.5 w-full pt-3">
            <button
              className="w-1/2 py-2 rounded-full border border-border-warm text-text-cocoa hover:text-text-espresso hover:bg-surface-sand text-xs font-medium transition-colors cursor-pointer"
              type="button"
              onClick={() => setDeleting(null)}
            >
              انصراف
            </button>
            <button
              className="w-1/2 py-2 rounded-full bg-error hover:bg-red-700 text-white text-xs font-bold shadow-boutique-sm transition-colors cursor-pointer"
              type="button"
              onClick={() => {
                if (deleting) deleteAddress(deleting).catch((e: unknown) => showToast(explain(e)))
                setDeleting(null)
              }}
            >
              بله، حذف کن
            </button>
          </div>
        </div>
      </Modal>
    </>
  )
}
