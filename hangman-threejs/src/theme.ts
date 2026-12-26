export interface Theme {
  bg: string
  fg: string
}

/** Keep in sync with the --bg / --fg defaults in src/style.css. */
export const DEFAULT_THEME: Readonly<Theme> = { bg: '#000000', fg: '#ffffff' }

// Same key and rules as the other web versions: only non-default colours are saved.
const STORAGE_KEY = 'superhangman-theme-v2'
const HEX = /^#[0-9a-f]{6}$/i

export function loadTheme(): Theme {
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

export function isDefaultTheme({ bg, fg }: Theme): boolean {
  return bg === DEFAULT_THEME.bg && fg === DEFAULT_THEME.fg
}

/** Apply the colours as CSS custom properties on <html> and save them. */
export function applyTheme(theme: Theme): void {
  const root = document.documentElement.style
  root.setProperty('--bg', theme.bg)
  root.setProperty('--fg', theme.fg)
  try {
    if (isDefaultTheme(theme)) localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(theme))
  } catch {
    // Storage full or blocked: colours still apply for this visit.
  }
}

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

/** Colours for the 3D scene, derived from the theme. */
export interface Palette {
  bg: string
  fg: string
  gallows: string
  danger: string
}

export function palette({ bg, fg }: Theme): Palette {
  return { bg, fg, gallows: mix(fg, '#6b4a52', 0.35), danger: '#e11d48' }
}
