import { useEffect, useMemo, useState } from 'react'
import { applyTheme, getPreferredTheme, getStoredTheme, setTheme, type Theme } from './theme'

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(() => getStoredTheme() ?? getPreferredTheme())

  useEffect(() => {
    applyTheme(theme)
    setTheme(theme)
  }, [theme])

  const api = useMemo(() => {
    return {
      theme,
      setTheme: (t: Theme) => setThemeState(t),
      toggle: () => setThemeState((t) => (t === 'dark' ? 'light' : 'dark')),
    }
  }, [theme])

  return api
}

