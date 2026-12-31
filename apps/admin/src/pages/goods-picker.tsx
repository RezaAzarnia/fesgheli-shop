import { useState } from 'react'
import { fa, latin } from '../lib/format'
import type { Goods } from '../lib/types'
import { useApi, useLater } from '../lib/use'
import { Btn, Err, Icon, Money, Search, Tag } from '../ui/parts'

/** Search and press: goods go into the form behind it. A scanner types the code and Enter. */
export function GoodsPicker({ chosen, add, price, sale }: { chosen: ReadonlySet<string>; add: (g: Goods) => void; price?: boolean; sale?: boolean }) {
  const [text, setText] = useState(''), q = useLater(latin(text).trim()), found = useApi<Goods[]>(q.length > 1 ? `/admin/goods?q=${encodeURIComponent(q)}` : null), list = found.data?.filter((g) => !sale || g.forSale)
  const enter = () => { const exact = list?.filter((g) => [g.sku, g.barcode].includes(latin(text).trim().toUpperCase())); if (exact?.length === 1) { add(exact[0]!); setText('') } }
  return <div className="picker" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); enter() } }}><Search value={text} set={setText} label="پیدا کردن کالا" placeholder="نام، کد یا بارکد کالا" />
    {q.length > 1 && (found.error ? <Err>کالاها پیدا نشد. دوباره جست‌وجو کنید.</Err> : !list ? <p className="mu sm">در حال جست‌وجو…</p> : list.length ? <ul className={`found ${found.loading ? 'stale' : ''}`}>{list.map((g) => { const on = chosen.has(g.variantId), none = sale && g.available === 0; return <li key={g.variantId}>
      <div className="grow cut"><b>{g.productName}</b> <small className="mu">{g.colorName}، {g.sizeLabel}، <span className="ltr">{g.sku}</span></small></div>{!sale && !g.forSale && <Tag k="mute">منتشرنشده</Tag>}{g.available !== null && <small className="mu nw">موجودی {fa(g.available)}</small>}{price && <Money irr={g.priceIrr} />}
      <Btn k="s" i={on ? 'check' : 'plus'} disabled={on || none} aria-label={`افزودن ${g.productName}، ${g.colorName}، ${g.sizeLabel}`} onClick={() => add(g)}>{on ? 'در فهرست' : none ? 'ناموجود' : 'افزودن'}</Btn></li> })}</ul> : <p className="mu sm"><Icon n="search" s={14} /> کالایی با این نام یا کد پیدا نشد.</p>)}</div>
}
