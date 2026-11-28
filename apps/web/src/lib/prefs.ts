// User preferences (language, theme). Stored in cookies so the server can
// render the right language and theme on the first request.

export const locales = ['en', 'hr'] as const
export type Locale = (typeof locales)[number]
export const defaultLocale: Locale = 'en'

export const localeNames: Record<Locale, string> = {
  en: 'English',
  hr: 'Hrvatski',
}

export const themes = ['light', 'dark', 'system'] as const
export type Theme = (typeof themes)[number]

export const LOCALE_COOKIE = 'unplugd-locale'
export const THEME_COOKIE = 'unplugd-theme'
const ONE_YEAR = 60 * 60 * 24 * 365

export interface Prefs {
  locale: Locale
  theme: Theme
}

export function isLocale(v: unknown): v is Locale {
  return locales.includes(v as Locale)
}

export function isTheme(v: unknown): v is Theme {
  return themes.includes(v as Theme)
}

/** Picks the first supported language from an Accept-Language header */
export function localeFromHeader(header: string | undefined | null): Locale {
  for (const part of (header ?? '').split(',')) {
    const code = part.split(';')[0]?.trim().slice(0, 2).toLowerCase()
    if (isLocale(code)) return code
  }
  return defaultLocale
}

export function readCookie(cookieString: string, name: string): string | undefined {
  for (const pair of cookieString.split(';')) {
    const [k, ...v] = pair.trim().split('=')
    if (k === name) return decodeURIComponent(v.join('='))
  }
  return undefined
}

export function writeCookie(name: string, value: string) {
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${ONE_YEAR}; SameSite=Lax`
}
