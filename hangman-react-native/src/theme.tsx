import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'

export interface Theme {
  bg: string
  fg: string
}

/** Same defaults as the web versions. */
export const DEFAULT_THEME: Readonly<Theme> = { bg: '#000000', fg: '#ffffff' }

/** React Native has no native colour picker, so offer a few preset pairs. */
export const PRESETS: readonly { name: string; theme: Theme }[] = [
  { name: 'Dark', theme: DEFAULT_THEME },
  { name: 'Light', theme: { bg: '#ffffff', fg: '#111111' } },
  { name: 'Terminal', theme: { bg: '#001a00', fg: '#33ff33' } },
  { name: 'Sepia', theme: { bg: '#f4ecd8', fg: '#4a3520' } },
  { name: 'Ocean', theme: { bg: '#0b1e33', fg: '#8fd3ff' } },
]

const STORAGE_KEY = 'superhangman-theme-v2'
const HEX = /^#[0-9a-f]{6}$/i

export const DANGER = '#e11d48'

/** Mix two #rrggbb colours: `amount` of `a`, the rest of `b` (like CSS color-mix). */
function mix(a: string, b: string, amount: number): string {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)
  const out = [0, 1, 2].map((i) =>
    Math.round(channel(a, i) * amount + channel(b, i) * (1 - amount))
      .toString(16)
      .padStart(2, '0'),
  )
  return `#${out.join('')}`
}

export interface Colors extends Theme {
  fgStrong: string
  surface: string
  gallows: string
  danger: string
}

function derive({ bg, fg }: Theme): Colors {
  return {
    bg,
    fg,
    fgStrong: mix(fg, '#000000', 0.75),
    surface: mix(bg, fg, 0.88),
    gallows: mix(fg, '#6b4a52', 0.35),
    danger: DANGER,
  }
}

interface ThemeContextValue {
  theme: Theme
  colors: Colors
  setTheme: (theme: Theme) => void
  reset: () => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>({ ...DEFAULT_THEME })

  // Load any saved colours once on start.
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        const saved: unknown = JSON.parse(raw ?? 'null')
        if (saved && typeof saved === 'object') {
          const { bg, fg } = saved as Partial<Theme>
          if (typeof bg === 'string' && HEX.test(bg) && typeof fg === 'string' && HEX.test(fg)) {
            setThemeState({ bg, fg })
          }
        }
      })
      .catch(() => {
        // Unreadable storage: keep the defaults.
      })
  }, [])

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next)
    // Only non-default colours are saved.
    const isDefault = next.bg === DEFAULT_THEME.bg && next.fg === DEFAULT_THEME.fg
    const write = isDefault
      ? AsyncStorage.removeItem(STORAGE_KEY)
      : AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    write.catch(() => {
      // Colours still apply for this session.
    })
  }, [])

  const reset = useCallback(() => setTheme({ ...DEFAULT_THEME }), [setTheme])

  const value = useMemo(
    () => ({ theme, colors: derive(theme), setTheme, reset }),
    [theme, setTheme, reset],
  )
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider')
  return ctx
}
