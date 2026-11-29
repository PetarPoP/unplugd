// The page's side of the Android app (T24, T31). The app opens
// /link-device?device=… and handles `unplugd://` deep links in its
// MainActivity; it checks both itself (apps/android/README.md), so these
// are hints, not trusted input.
import { isAddress } from '@solana/kit'

/**
 * The app opens every page with `?tracked=<addresses>`: the challenges it
 * already reports. Kept per tab (sessionStorage), because the app's Chrome
 * shares localStorage with normal Chrome tabs, where deep links do nothing.
 */
const TRACKED_PARAM = 'tracked'
const TRACKED_KEY = 'unplugd-app-tracked'

/** The device address from /link-device's search, if it is a valid address. */
export function parseDevice(value: unknown): string | null {
  return typeof value === 'string' && isAddress(value) ? value : null
}

export function linkUrl(wallet: string, signatureBase64: string): string {
  // URLSearchParams writes "+" as %2B, so base64 survives Android's query decoding.
  return `unplugd://link?${new URLSearchParams({ wallet, signature: signatureBase64 })}`
}

export function challengeUrl(address: string): string {
  return `unplugd://challenge?${new URLSearchParams({ address })}`
}

// Storage can be blocked; then the page treats itself as not in the app.
function read(): string | null {
  try {
    return sessionStorage.getItem(TRACKED_KEY)
  } catch {
    return null
  }
}

function write(value: string) {
  try {
    sessionStorage.setItem(TRACKED_KEY, value)
  } catch {
    // Not remembering only means the app is told again on its next launch.
  }
}

/** What the app said it tracks, from this launch's URL or earlier in this tab; null outside the app. */
function trackedByApp(): Set<string> | null {
  const fromUrl = new URLSearchParams(window.location.search).get(TRACKED_PARAM)
  if (fromUrl !== null) write(fromUrl)
  const value = fromUrl ?? read()
  return value === null ? null : new Set(value.split(',').filter(Boolean))
}

/** On the first render, before the router can drop `tracked` from the URL. */
export function rememberAppLaunch() {
  trackedByApp()
}

export function isInAndroidApp(): boolean {
  return trackedByApp() !== null
}

/**
 * Tells the app to report a challenge it does not track yet. The app reopens
 * the page with its new list, so a deep link that never arrived is sent again.
 */
export function tellAppAboutChallenge(address: string) {
  const tracked = trackedByApp()
  if (!tracked || tracked.has(address)) return
  tracked.add(address)
  write([...tracked].join(','))
  window.location.href = challengeUrl(address)
}
