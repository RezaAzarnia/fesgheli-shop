import type { Category, Media } from '../lib/types'
import type { Option } from '../ui/parts'

/** Main categories with their own below them, in the order of the shop. */
export const treeOf = (l: Category[] | null) => (l ?? []).filter((c) => !c.parentId).flatMap((c) => [c, ...l!.filter((s) => s.parentId === c.id)])
export const categoryOptions = (l: Category[] | null): Option[] => treeOf(l).map((c) => [c.id, `${c.parentId ? '\u00a0\u00a0\u00a0' : ''}${c.name}${c.isVisible ? '' : ' (پنهان)'}`])
/** What a list offers: what is in use, and what this thing already has. */
export const offered = <T extends { id: string; isActive: boolean }>(l: T[] | null, has: (id: string) => boolean = () => false) => (l ?? []).filter((x) => x.isActive || has(x.id))

/** The picture nearest to what the place needs, not the largest. */
export const pictureOf = (m: Pick<Media, 'sources'> | undefined, w = 320): string | null => m ? ([...m.sources].sort((a, b) => a.width - b.width).find((s) => s.width >= w) ?? m.sources.at(-1))?.url ?? null : null
/** What went wrong with an action, and with which field, when the form has no place of its own for it. */
export function Trouble({ work }: { work: { text: string | null; faults: Record<string, string> } }) {
  const more = [...new Set(Object.values(work.faults))]
  return work.text ? <p className="err" role="alert">{more.length ? more.join(' ') : work.text}</p> : null
}
