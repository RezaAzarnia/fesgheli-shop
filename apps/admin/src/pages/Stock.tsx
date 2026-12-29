import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { fa } from '../lib/format'
import { useSession } from '../lib/session'
import type { Category, Color, Page, Stock, Summary } from '../lib/types'
import { useApi, useLater } from '../lib/use'
import { useTitle } from '../ui/guard'
import { Btn, Empty, Failed, Go, Head, Loading, Pager, Pic, Search, Sel, State, Tabs } from '../ui/parts'
import { categoryOptions } from './shared'
import { Adjust, StockMatrix } from './stock-parts'

const PER = 100
export default function StockPage() {
  useTitle('موجودی')
  const { can } = useSession(), [at, setAt] = useSearchParams(), state = (at.get('state') ?? '') as '' | 'LOW' | 'OUT', cat = at.get('categoryId') ?? '', [text, setText] = useState(at.get('q') ?? ''), q = useLater(text.trim()), [page, setPage] = useState(1), [one, setOne] = useState<Stock | null>(null)
  const list = useApi<Page<Stock>>(`/admin/inventory?${new URLSearchParams({ pageSize: String(PER), page: String(page), ...(q ? { q } : {}), ...(state ? { state, forSale: 'true' } : {}), ...(cat ? { categoryId: cat } : {}) })}`), cats = useApi<Category[]>('/admin/categories'), colors = useApi<Color[]>('/admin/colors'), pics = useApi<Page<Summary>>('/admin/products?pageSize=100')
  const put = (k: string, v: string) => { const n = new URLSearchParams(at); if (v) n.set(k, v); else n.delete(k); setPage(1); setAt(n, { replace: true }) }
  const goods = new Map<string, Stock[]>(); for (const x of list.data?.items ?? []) goods.set(x.productId, [...(goods.get(x.productId) ?? []), x])
  // A product may go on, on the next page: a total is only said where all of it is here.
  const groups = [...goods.values()], last = list.data ? page * PER >= list.data.total : true, whole = (i: number) => !state && !q && (i > 0 || page === 1) && (i < groups.length - 1 || last), adjust = can('inventory.adjust')
  return <><Head title="موجودی"><Go to="/stock/moves" i="swap">گردش کالا</Go>{adjust && <Go to="/stock/count" k="p" i="count">انبارگردانی</Go>}</Head>
    <div className="tool glass"><Tabs label="نمای موجودی" value={state} set={(k) => put('state', k)} list={[['', 'همه'], ['LOW', 'رو به اتمام'], ['OUT', 'تمام‌شده']] as const} /><Search value={text} set={(v) => { setText(v); setPage(1) }} label="جست‌وجو در موجودی" placeholder="نام، SKU یا بارکد" /><Sel label="دسته" value={cat} set={(v) => put('categoryId', v)} empty="همه‌ی دسته‌ها" options={categoryOptions(cats.data)} /></div>
    <div className="sumline" style={{ marginTop: 0 }}>{list.data && <span><b>{fa(list.data.total)}</b> تنوع{state && ' از کالاهای منتشرشده'}</span>}<span className="key"><i className="z" />تمام شده</span><span className="key"><i className="l" />رو به اتمام</span></div>
    {list.error && !list.data ? <Failed error={list.error} retry={() => void list.reload()} /> : !list.data ? <Loading /> : groups.length ? <><div className={`sgrid ${list.loading ? 'stale' : ''}`}>{groups.map((l, i) => { const p = l[0]!, sum = l.reduce((a, x) => a + x.onHand, 0); return <article className="card sc" key={p.productId}><header className="row"><Pic url={pics.data?.items.find((x) => x.id === p.productId)?.imageUrl} s={46} /><div className="grow cut"><Link className="nm cut" to={`/products/${p.productId}#stock`}>{p.productName}</Link>{p.productStatus !== 'PUBLISHED' && <State s={p.productStatus} />}{l.some((x) => !x.counted) && <small className="mu"> موجودی اولیه ثبت نشده</small>}</div>{whole(i) && <div className={`tot ${sum ? '' : 'c-bad'}`}><b>{fa(sum)}</b><small>عدد</small></div>}</header><StockMatrix items={l} colors={colors.data} pick={adjust ? setOne : undefined} /></article> })}</div><Pager page={page} size={PER} total={list.data.total} set={(n) => { setPage(n); scrollTo(0, 0) }} /></>
      : <div className="card">{q || state || cat ? <Empty i="box" title="کالایی در این نما نیست" act={<Btn onClick={() => { setText(''); setPage(1); setAt({}, { replace: true }) }}>دیدن همه</Btn>} /> : <Empty i="box" title="هنوز کالایی برای موجودی نیست" act={can('catalog.write') && <Go to="/products/new" k="p" i="plus">ثبت اولین محصول</Go>}>موجودی پس از ساختن رنگ و سایز محصول این‌جا می‌آید.</Empty>}</div>}
    {one && <Adjust item={list.data?.items.find((x) => x.variantId === one.variantId) ?? one} close={() => setOne(null)} done={list.reload} />}</>
}
