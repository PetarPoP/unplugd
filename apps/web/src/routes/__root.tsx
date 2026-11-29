/// <reference types="vite/client" />
import { ClientProvider } from '@solana/react'
import { HeadContent, Scripts, createRootRoute } from '@tanstack/react-router'
import { type ReactNode, useEffect } from 'react'
import { ErrorScreen, NotFoundScreen } from '../components/StatusScreens'
import { PrefsProvider } from '../lib/i18n'
import en from '../lib/i18n/en'
import { THEME_COOKIE } from '../lib/prefs'
import { rememberAppLaunch } from '../lib/androidApp'
import { rememberSession } from '../lib/session'
import { setupPwa } from '../lib/pwa'
import { client, registerMobileWallet } from '../lib/solana/client'
import { registerTestWallet } from '../lib/solana/testWallet'
import { getPrefs } from '../server/prefs'
import appCss from '../styles.css?url'

// Runs before first paint so "system" theme does not flash light -> dark.
const themeScript = `(()=>{try{var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=([^;]+)/);var t=m?m[1]:'system';var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d)}catch(e){}})()`

export const Route = createRootRoute({
  loader: () => getPrefs(),
  staleTime: Infinity,
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { name: 'theme-color', content: '#F4F2FB', media: '(prefers-color-scheme: light)' },
      { name: 'theme-color', content: '#14131D', media: '(prefers-color-scheme: dark)' },
      { title: 'unplugd' },
      { name: 'apple-mobile-web-app-capable', content: 'yes' },
      { name: 'apple-mobile-web-app-title', content: 'unplugd' },
      { name: 'apple-mobile-web-app-status-bar-style', content: 'default' },
      { name: 'description', content: en.meta.description },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      { rel: 'manifest', href: '/manifest.webmanifest' },
      { rel: 'apple-touch-icon', href: '/icons/apple-touch-icon.png' },
    ],
  }),
  shellComponent: RootDocument,
  notFoundComponent: NotFoundScreen,
  errorComponent: ErrorScreen,
})

function RootDocument({ children }: { children: ReactNode }) {
  const prefs = Route.useLoaderData()
  useEffect(setupPwa, [])
  useEffect(registerMobileWallet, [])
  // Devnet only (SOLANA_CHAIN): play without a wallet app.
  useEffect(registerTestWallet, [])
  useEffect(rememberAppLaunch, [])
  useEffect(rememberSession, [])
  return (
    <html lang={prefs.locale} className={prefs.theme === 'dark' ? 'dark' : undefined} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <HeadContent />
      </head>
      <body>
        <ClientProvider client={client}>
          <PrefsProvider initial={prefs}>{children}</PrefsProvider>
        </ClientProvider>
        <Scripts />
      </body>
    </html>
  )
}
