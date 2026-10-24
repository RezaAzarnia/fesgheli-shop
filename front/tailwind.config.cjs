const forms = require('@tailwindcss/forms')
const colorKeys = require('./src/styles/color-keys.json')

// Every design-token colour resolves to a CSS variable (see src/styles/theme.css).
// The defaults come from ui/index (the authoritative Header/Footer/theme export);
// page families that shipped with slightly different token values in their Stitch
// export re-declare those variables on a `.theme-*` wrapper, so each page keeps its
// approved colours while Header/Footer stay on the index palette.
const colors = Object.fromEntries(colorKeys.map((k) => [k, `rgb(var(--c-${k}) / <alpha-value>)`]))

// @tailwindcss/forms was only enabled on some Stitch exports. Its base styles are
// scoped under `.tw-forms` so they only reach the pages that originally used it.
function scopedForms() {
  const inner = forms({ strategy: 'base' })
  const scope = (styles) => {
    if (Array.isArray(styles)) return styles.map(scope)
    const out = {}
    for (const [sel, decl] of Object.entries(styles)) {
      if (sel.startsWith('@')) out[sel] = scope(decl)
      else out[sel.split(',').map((s) => `:where(.tw-forms) ${s.trim()}`).join(', ')] = decl
    }
    return out
  }
  return {
    handler: (api) => inner.handler({ ...api, addBase: (styles) => api.addBase(scope(styles)) }),
  }
}

const vazir = ['Vazirmatn']

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors,
      borderRadius: { DEFAULT: '0.25rem', lg: '0.5rem', xl: '0.75rem', full: '9999px' },
      spacing: {
        'margin-desktop': '3.5rem',
        'gutter-desktop': '2rem',
        'space-2xl': '3.5rem',
        'space-xs': '0.5rem',
        'space-3xl': '5rem',
        'space-sm': '0.75rem',
        margin: '1rem',
        'space-xl': '2.25rem',
        'margin-tablet': '2rem',
        gutter: '1.25rem',
        'space-md': '1rem',
        'space-lg': '1.5rem',
        'space-2xs': '0.25rem',
      },
      fontFamily: {
        sans: ['Vazirmatn', 'sans-serif'],
        body: ['Vazirmatn', 'sans-serif'],
        'headline-md': vazir,
        'display-hero-mobile': vazir,
        'headline-sm': vazir,
        'body-md': vazir,
        'display-hero': vazir,
        'body-lg': vazir,
        'headline-lg-mobile': vazir,
        caption: vazir,
        'price-hero': vazir,
        'title-card': vazir,
        'headline-lg': vazir,
        'price-card': vazir,
        'label-md': vazir,
        'label-sm': vazir,
        'body-sm': vazir,
      },
      fontSize: {
        'headline-md': ['22px', { lineHeight: '34px', fontWeight: '600' }],
        'display-hero-mobile': ['28px', { lineHeight: '42px', letterSpacing: '-0.01em', fontWeight: '800' }],
        'headline-sm': ['18px', { lineHeight: '28px', fontWeight: '600' }],
        'body-md': ['15px', { lineHeight: '26px', fontWeight: '400' }],
        'display-hero': ['44px', { lineHeight: '64px', letterSpacing: '-0.02em', fontWeight: '800' }],
        'body-lg': ['17px', { lineHeight: '30px', fontWeight: '400' }],
        'headline-lg-mobile': ['24px', { lineHeight: '36px', fontWeight: '700' }],
        caption: ['11px', { lineHeight: '16px', fontWeight: '400' }],
        'price-hero': ['26px', { lineHeight: '36px', fontWeight: '800' }],
        'title-card': ['16px', { lineHeight: '26px', fontWeight: '600' }],
        'headline-lg': ['32px', { lineHeight: '48px', letterSpacing: '-0.01em', fontWeight: '700' }],
        'price-card': ['17px', { lineHeight: '24px', fontWeight: '700' }],
        'label-md': ['14px', { lineHeight: '20px', fontWeight: '500' }],
        'label-sm': ['12px', { lineHeight: '18px', fontWeight: '500' }],
        'body-sm': ['13px', { lineHeight: '22px', fontWeight: '400' }],
      },
      boxShadow: {
        'boutique-sm': '0 2px 10px rgba(56, 37, 30, 0.03)',
        boutique: '0 4px 20px -2px rgba(56, 37, 30, 0.05)',
        'boutique-lg': '0 12px 32px -4px rgba(56, 37, 30, 0.07)',
      },
    },
  },
  plugins: [scopedForms()],
}
