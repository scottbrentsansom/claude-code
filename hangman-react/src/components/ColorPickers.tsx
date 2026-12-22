import { DEFAULT_THEME, useTheme } from '../theme'

export default function ColorPickers() {
  const { theme, setTheme, reset } = useTheme()
  const isDefault = theme.bg === DEFAULT_THEME.bg && theme.fg === DEFAULT_THEME.fg

  return (
    <div className="pickers">
      <label>
        Background
        <input
          type="color"
          value={theme.bg}
          onChange={(e) => setTheme({ ...theme, bg: e.target.value })}
        />
      </label>
      <label>
        Text
        <input
          type="color"
          value={theme.fg}
          onChange={(e) => setTheme({ ...theme, fg: e.target.value })}
        />
      </label>
      <button type="button" className="reset" disabled={isDefault} onClick={reset}>
        Reset
      </button>
    </div>
  )
}
