import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../lib/api'
import { slugOk } from '../lib/format'
import { GENDER } from '../lib/messages'
import { propose } from '../lib/slug'
import type { Category, Gender, Product } from '../lib/types'
import { useApi, useWork } from '../lib/use'
import { useTitle, useUnsaved } from '../ui/guard'
import { Btn, Chip, Chips, Err, Go, Head, Inp, Note, Sel } from '../ui/parts'
import { useToast } from '../ui/toast'
import { categoryOptions } from './shared'

/** Only what a draft needs. Everything else follows on its own page, where each part saves itself. */
export default function ProductNew() {
  useTitle('محصول تازه')
  const go = useNavigate(), work = useWork(), cats = useApi<Category[]>('/admin/categories'), [name, setName] = useState(''), [slug, setSlug] = useState<string | null>(null), [cat, setCat] = useState(''), [gender, setGender] = useState<Gender | null>(null), address = slug ?? propose(name), [made, setMade] = useState<string | null>(null), tell = useToast()
  useUnsaved(!made && name.trim() !== '')
  useEffect(() => { if (made) void go(`/products/${made}`, { replace: true }) }, [made, go])
  const save = () => work.run(async () => {
    const p = await api<Product>('/admin/products', { method: 'POST', body: { name, slug: address } })
    // The draft stands. Should the second step fail, its page opens all the same and shows what is missing.
    if (cat || gender) await api(`/admin/products/${p.id}`, { method: 'PUT', body: { name, slug: address, gender, primaryCategoryId: cat || null, categoryIds: cat ? [cat] : [], attributeIds: [], specs: [], version: p.version } }).catch(() => tell('پیش‌نویس ساخته شد، ولی دسته و «مناسبِ» ذخیره نشد. همین‌جا دوباره انتخابشان کنید.', true))
    setMade(p.id)
  })
  return <><Head title="محصول تازه" up={{ to: '/products', name: 'محصولات' }} text="با نام و دسته شروع کنید. عکس، رنگ و سایز، قیمت و موجودی در قدم بعدی می‌آید." />
    <form className="card fs" style={{ maxWidth: 820 }} noValidate onSubmit={(e) => { e.preventDefault(); void save() }}><h2>۱. معرفی</h2><Inp label="نام محصول" autoFocus maxLength={120} value={name} set={setName} error={work.faults['name']} placeholder="مثلاً رامپر دکمه چوبی بافت وافل" />
      <div className="g2"><Sel label="دسته" value={cat} set={setCat} empty="انتخاب کنید" options={categoryOptions(cats.data)} /><Chips label="مناسبِ">{GENDER.map(([k, t]) => <Chip key={k} on={gender === k} set={() => setGender(gender === k ? null : k)}>{t}</Chip>)}</Chips></div>
      <Inp label="نشانی صفحه در فروشگاه" dir="ltr" maxLength={100} value={address} set={(v) => setSlug(v.trim().toLowerCase())} error={work.faults['slug'] ?? (address && !slugOk(address) ? 'فقط حروف کوچک انگلیسی، عدد و خط تیره.' : undefined)} hint="از روی نام پیشنهاد شده است؛ می‌توانید بهترش کنید." />
      <Note i="lock">محصول پیش‌نویس می‌ماند و تا وقتی منتشرش نکنید، مشتری آن را نمی‌بیند.</Note><Err>{work.text}</Err><footer className="row"><Btn type="submit" k="p" busy={work.busy} disabled={!name.trim() || !slugOk(address)}>ساختن پیش‌نویس و ادامه</Btn><Go to="/products" k="t">انصراف</Go></footer></form></>
}
