import { useCallback, useEffect, useState } from 'react'

export interface Theme {
  bg: string
  fg: string
}

/** Keep in sync with the --bg / --fg defaults in src/style.css. */
export const DEFAULT_THEME: Readonly<Theme> = { bg: '#000000', fg: '#ffffff' }

// Only non-default colours are saved. Bump the suffix when changing the defaults.
const STORAGE_KEY = 'superhangman-theme-v2'
const HEX = /^#[0-9a-f]{6}$/i

function load(): Theme {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (saved && typeof saved === 'object') {
      const { bg, fg } = saved as Partial<Theme>
      if (typeof bg === 'string' && HEX.test(bg) && typeof fg === 'string' && HEX.test(fg)) {
        return { bg, fg }
      }
    }
  } catch {
    // Unreadable or blocked storage: fall back to the defaults.
  }
  return { ...DEFAULT_THEME }
}

/** Page colours, applied as CSS custom properties on <html> and saved to localStorage. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(load)

  useEffect(() => {
    const { bg, fg } = theme
    const root = document.documentElement.style
    root.setProperty('--bg', bg)
    root.setProperty('--fg', fg)
    try {
      if (bg === DEFAULT_THEME.bg && fg === DEFAULT_THEME.fg) {
        localStorage.removeItem(STORAGE_KEY)
      } else {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ bg, fg }))
      }
    } catch {
      // Storage full or blocked: colours still apply for this visit.
    }
  }, [theme])

  const reset = useCallback(() => setTheme({ ...DEFAULT_THEME }), [])

  return { theme, setTheme, reset }
}
