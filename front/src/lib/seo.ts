import { useEffect } from 'react'

export interface SeoOptions {
  title: string
  description?: string | null
  path?: string
  image?: string | null
  type?: 'website' | 'product'
  noindex?: boolean
  jsonLd?: Record<string, unknown> | null
}

function setMeta(selector: string, attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function setCanonical(href: string) {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (!el) {
    el = document.createElement('link')
    el.setAttribute('rel', 'canonical')
    document.head.appendChild(el)
  }
  el.setAttribute('href', href)
}

const JSON_LD_ID = 'fesgheli-jsonld'

/** Sets per-page SEO meta tags, canonical URL, OpenGraph tags, and real JSON-LD structured data. */
export function useSeo(opts: SeoOptions) {
  const { title, description, path, image, type = 'website', noindex = false } = opts
  const jsonLdStr = opts.jsonLd ? JSON.stringify(opts.jsonLd) : ''

  useEffect(() => {
    document.title = title
    const canonical = path ? `${window.location.origin}${path}` : `${window.location.origin}${window.location.pathname}`
    setCanonical(canonical)
    setMeta('meta[name="robots"]', 'name', 'robots', noindex ? 'noindex,nofollow' : 'index,follow')
    setMeta('meta[property="og:title"]', 'property', 'og:title', title)
    setMeta('meta[property="og:type"]', 'property', 'og:type', type)
    setMeta('meta[property="og:url"]', 'property', 'og:url', canonical)
    if (description) {
      setMeta('meta[name="description"]', 'name', 'description', description)
      setMeta('meta[property="og:description"]', 'property', 'og:description', description)
    }
    if (image) {
      const abs = image.startsWith('http') ? image : `${window.location.origin}${image}`
      setMeta('meta[property="og:image"]', 'property', 'og:image', abs)
    }

    let script = document.getElementById(JSON_LD_ID) as HTMLScriptElement | null
    if (jsonLdStr) {
      if (!script) {
        script = document.createElement('script')
        script.id = JSON_LD_ID
        script.type = 'application/ld+json'
        document.head.appendChild(script)
      }
      script.textContent = jsonLdStr
    } else if (script) {
      script.remove()
    }
  }, [title, description, path, image, type, noindex, jsonLdStr])
}
