import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { withViewTransition } from '../motion'
import { LOCALE_COOKIE, THEME_COOKIE, writeCookie, type Locale, type Prefs, type Theme } from '../prefs'
import { formatUsdc } from '../solana/amount'
import en, { type Messages } from './en'
import hr from './hr'

const dictionaries: Record<Locale, Messages> = { en, hr }

interface PrefsContextValue {
  locale: Locale
  theme: Theme
  t: Messages
  setLocale: (l: Locale) => void
  setTheme: (t: Theme) => void
  /** formats a USDC amount (bigint base units) for the current language */
  usdc: (amount: bigint) => string
}

const PrefsContext = createContext<PrefsContextValue | null>(null)

export function applyTheme(theme: Theme) {
  const dark =
    theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', dark)
}

export function PrefsProvider({ initial, children }: { initial: Prefs; children: ReactNode }) {
  const [locale, setLocaleState] = useState(initial.locale)
  const [theme, setThemeState] = useState(initial.theme)

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l)
    writeCookie(LOCALE_COOKIE, l)
    document.documentElement.lang = l
  }, [])

  const setTheme = useCallback((t: Theme) => {
    setThemeState(t)
    writeCookie(THEME_COOKIE, t)
    withViewTransition(() => applyTheme(t))
  }, [])

  const value = useMemo<PrefsContextValue>(
    () => ({
      locale,
      theme,
      t: dictionaries[locale],
      setLocale,
      setTheme,
      usdc: (amount) => formatUsdc(amount, locale),
    }),
    [locale, theme, setLocale, setTheme],
  )

  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>
}

/** All UI text comes from here: `const { t } = useI18n()` then `t.home.leftToday` */
export function useI18n() {
  const ctx = useContext(PrefsContext)
  if (!ctx) throw new Error('useI18n must be used inside PrefsProvider')
  return ctx
}
