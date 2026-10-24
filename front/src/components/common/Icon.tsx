import type { CSSProperties } from 'react'
import { iconPaths, type IconName } from './iconPaths'

type IconProps = {
  name: IconName
  /** Filled variant — the exports' `font-variation-settings: 'FILL' 1`. */
  fill?: boolean
  className?: string
  style?: CSSProperties
  title?: string
  id?: string
}

/**
 * Inline-SVG replacement for the `material-symbols-outlined` font spans used in the
 * Stitch exports. The wrapper keeps the font's box model (1em square, line-height 1),
 * so the original `text-[18px]` / colour utilities size and tint it exactly as before.
 */
export function Icon({ name, fill = false, className, style, title, id }: IconProps) {
  const [outline, filled] = iconPaths[name]
  return (
    <span className={className ? `msym ${className}` : 'msym'} style={style} id={id} aria-hidden={title ? undefined : true} title={title}>
      <svg viewBox="0 -960 960 960" width="1em" height="1em" fill="currentColor" focusable="false">
        <path d={fill ? filled : outline} />
      </svg>
    </span>
  )
}
