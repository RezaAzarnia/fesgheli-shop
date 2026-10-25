import { useEffect, useState, type ReactNode } from 'react'
import { ThemeContext, type Theme } from './theme'

const THEME_KEY = 'theme'

function getInitialTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (saved === 'dark' || saved === 'cream' || saved === 'white') return saved
    if (saved === 'light') return 'white'
  } catch {}
  return 'white'
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(getInitialTheme)

  useEffect(() => {
    const root = document.documentElement
    root.setAttribute('data-theme', theme)

    if (theme === 'dark') {
      root.classList.add('dark')
      root.classList.remove('cream')
    } else if (theme === 'cream') {
      root.classList.add('cream')
      root.classList.remove('dark')
    } else {
      root.classList.remove('dark', 'cream')
    }

    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {}

    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) {
      const color = theme === 'dark' ? '#111318' : theme === 'cream' ? '#AE6047' : '#9B513D'
      meta.setAttribute('content', color)
    }
  }, [theme])

  const setTheme = (t: Theme) => setThemeState(t)
  const toggleTheme = () =>
    setThemeState((prev) => {
      if (prev === 'white') return 'cream'
      if (prev === 'cream') return 'dark'
      return 'white'
    })

  return <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>{children}</ThemeContext.Provider>
}
