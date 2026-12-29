import type { Gender, Product, Spec } from '../lib/types'

export type Form = { name: string; slug: string; subtitle: string; description: string; gender: Gender | null; brandId: string; sizeSystemId: string; sizeGuideId: string; primaryCategoryId: string; categoryIds: string[]; attributeIds: string[]; specs: Spec[]; seoTitle: string; seoDescription: string; searchExtra: string; sizeChecked: boolean }
export const formOf = (p: Product): Form => ({
  name: p.name, slug: p.slug, subtitle: p.subtitle ?? '', description: p.description ?? '', gender: p.gender, brandId: p.brandId ?? '', sizeSystemId: p.sizeSystemId ?? '', sizeGuideId: p.sizeGuideId ?? '',
  primaryCategoryId: p.primaryCategoryId ?? '', categoryIds: [...p.categoryIds].sort(), attributeIds: [...p.attributeIds].sort(), specs: p.specs.map(({ label, value }) => ({ label, value })), seoTitle: p.seoTitle ?? '', seoDescription: p.seoDescription ?? '', searchExtra: p.searchExtra ?? '', sizeChecked: p.sizeChecked,
})
/** The main category is always one of the categories; an empty line of the features is no feature. */
export const bodyOf = (v: Form, version: number) => ({
  name: v.name.trim(), slug: v.slug, subtitle: v.subtitle || null, description: v.description || null, gender: v.gender, brandId: v.brandId || null, sizeSystemId: v.sizeSystemId || null, sizeGuideId: v.sizeGuideId || null,
  primaryCategoryId: v.primaryCategoryId || null, categoryIds: [...new Set([...(v.primaryCategoryId ? [v.primaryCategoryId] : []), ...v.categoryIds])], attributeIds: v.attributeIds, specs: v.specs.filter((s) => s.label.trim() || s.value.trim()), seoTitle: v.seoTitle || null, seoDescription: v.seoDescription || null, searchExtra: v.searchExtra || null, sizeChecked: v.sizeChecked, version,
})
/** What all have in common: undefined when they differ. */
export const common = <T,>(l: T[]): T | undefined => l.length && l.every((x) => x === l[0]) ? l[0] : undefined
/** Jobs on one product, one after the other: each sees the version the last one left. */
export type Write = (job: (p: Product) => Promise<Product | void>) => Promise<Product>
export const flip = <T,>(l: T[], x: T) => l.includes(x) ? l.filter((y) => y !== x) : [...l, x]

/** Only what somebody has changed here, and what stood there when they began. The rest always comes from the server. */
export type Draft = { base: Partial<Form>; v: Partial<Form> }
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const keys = (d: Draft) => Object.keys(d.v) as (keyof Form)[]
const only = (d: Draft, on: (k: keyof Form) => boolean): Draft => { const l = keys(d).filter(on), take = (x: Partial<Form>) => Object.fromEntries(l.map((k) => [k, x[k]])) as Partial<Form>; return { base: take(d.base), v: take(d.v) } }
export const NONE: Draft = { base: {}, v: {} }
export const edited = (d: Draft, server: Form, x: Partial<Form>): Draft => { const n = { base: { ...(Object.fromEntries(Object.keys(x).map((k) => [k, server[k as keyof Form]])) as Partial<Form>), ...d.base }, v: { ...d.v, ...x } }; return only(n, (k) => !same(n.v[k], server[k]) || !same(n.base[k], server[k])) }
/** Fields that differ from the server, and among them those that somebody else has changed since. */
export const open = (d: Draft, server: Form) => keys(d).filter((k) => !same(d.v[k], server[k]))
export const clashes = (d: Draft, server: Form) => open(d, server).filter((k) => !same(d.base[k], server[k]))
/** What was sent is done, unless it was typed in again in the meantime. */
export const without = (d: Draft, sent: Partial<Form>): Draft => only(d, (k) => !(k in sent) || !same(d.v[k], sent[k]))
export const rebased = (d: Draft, server: Form): Draft => ({ base: Object.fromEntries(keys(d).map((k) => [k, server[k]])) as Partial<Form>, v: d.v })
