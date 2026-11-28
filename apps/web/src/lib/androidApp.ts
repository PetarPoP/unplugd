// The page's side of the Android app (T24, T31). The app opens
// /link-device?device=… and handles `unplugd://` deep links in its
// MainActivity; it checks both itself (apps/android/README.md), so these
// are hints, not trusted input.
import { isAddress } from '@solana/kit'

const DEVICE_KEY = 'unplugd-device'
const SENT_KEY = 'unplugd-app-challenges'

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

// Storage can be blocked (private mode); then the page just treats itself as not in the app.
function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Not remembering only means the app is told again later.
  }
}

/** Called on /link-device: only the app opens that page with a device. */
export function rememberDevice(device: string) {
  write(DEVICE_KEY, device)
}

export function isInAndroidApp(): boolean {
  return read(DEVICE_KEY) !== null
}

/**
 * Tells the app to report a challenge the player is in. Opening the deep link
 * brings the app back, which reopens the page, so each challenge is sent once.
 */
export function tellAppAboutChallenge(address: string) {
  if (!isInAndroidApp()) return
  const sent = new Set((read(SENT_KEY) ?? '').split(',').filter(Boolean))
  if (sent.has(address)) return
  sent.add(address)
  write(SENT_KEY, [...sent].join(','))
  window.location.href = challengeUrl(address)
}
