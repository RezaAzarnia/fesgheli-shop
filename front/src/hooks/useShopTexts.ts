import { useEffect, useState } from 'react'
import { api, type ShopTextsDto } from '../lib/api'

let asked: Promise<ShopTextsDto> | null = null
let known: ShopTextsDto | null = null
/** Asked once for a visit. After a failure the next page asks again. */
const ask = () =>
  (asked ??= api<ShopTextsDto>('/shop-texts').then(
    (t) => (known = t),
    (e: unknown) => {
      asked = null
      throw e
    },
  ))

/** What the owner recorded about the shop (docs/modules/shop-texts.md). null: not known yet, or no answer; the places stay hidden. */
export function useShopTexts(): ShopTextsDto | null {
  const [texts, setTexts] = useState(known)
  useEffect(() => {
    let here = true
    ask().then((t) => here && setTexts(t), () => {})
    return () => {
      here = false
    }
  }, [])
  return texts
}
