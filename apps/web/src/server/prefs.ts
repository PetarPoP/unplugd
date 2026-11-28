import { createServerFn } from '@tanstack/react-start'
import { getCookie, getRequestHeader } from '@tanstack/react-start/server'
import { LOCALE_COOKIE, THEME_COOKIE, isLocale, isTheme, localeFromHeader, type Prefs } from '../lib/prefs'

export const getPrefs = createServerFn({ method: 'GET' }).handler((): Prefs => {
  const locale = getCookie(LOCALE_COOKIE)
  const theme = getCookie(THEME_COOKIE)
  return {
    locale: isLocale(locale) ? locale : localeFromHeader(getRequestHeader('accept-language')),
    theme: isTheme(theme) ? theme : 'system',
  }
})
