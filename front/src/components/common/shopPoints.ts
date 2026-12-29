import type { ShopPoint } from '../../lib/api'
import type { IconName } from './iconPaths'

export const POINT_ICONS: Record<ShopPoint['icon'], IconName> = {
  leaf: 'spa', sewing: 'content_cut', colour: 'palette', exchange: 'lock_reset', delivery: 'local_shipping', shield: 'verified_user', support: 'support_agent', gift: 'favorite',
}
/** One to four points fill the row on a wide screen. */
export const POINT_COLUMNS = ['', '', 'lg:grid-cols-2', 'lg:grid-cols-3', 'lg:grid-cols-4']
