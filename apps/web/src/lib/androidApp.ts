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
function read(key: string, storage: () => Storage = () => sessionStorage): string | null {
  try {
    return storage().getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string, storage: () => Storage = () => sessionStorage) {
  try {
    storage().setItem(key, value)
  } catch {
    // Not remembering only means the app is told (or asked) again later.
  }
}

/** What the app said it tracks, from this launch's URL or earlier in this tab; null outside the app. */
function trackedByApp(): Set<string> | null {
  const fromUrl = new URLSearchParams(window.location.search).get(TRACKED_PARAM)
  if (fromUrl !== null) write(TRACKED_KEY, fromUrl)
  const value = fromUrl ?? read(TRACKED_KEY)
  return value === null ? null : new Set(value.split(',').filter(Boolean))
}

/** On the first render, before the router can drop `tracked` and `today` from the URL. */
export function rememberAppLaunch() {
  trackedByApp()
  todayFromApp()
}

export function isInAndroidApp(): boolean {
  return trackedByApp() !== null
}

/**
 * Tells the app to report a challenge it does not track yet. The app reopens
 * the page with its new list, so a deep link that never arrived is sent again.
 */
/**
 * Tells the app about the first of these challenges it does not track yet.
 * One per page load: each deep link bounces through the app, which reopens the
 * page with its new list, and then the next one goes (T42: several challenges).
 */
export function tellAppAboutChallenges(addresses: string[]) {
  const tracked = trackedByApp()
  const missing = tracked && addresses.find((a) => !tracked.has(a))
  if (missing) tellAppAboutChallenge(missing)
}

export function tellAppAboutChallenge(address: string) {
  const tracked = trackedByApp()
  if (!tracked || tracked.has(address)) return
  tracked.add(address)
  write(TRACKED_KEY, [...tracked].join(','))
  window.location.href = challengeUrl(address)
}

/**
 * Today's screen time from the app (T32): the app opens Home with
 * `today=<from>:<minutes>:<at>` after the page asked with
 * `unplugd://today?from=<from>`. Display only; the oracle never sees it.
 */
export interface TodayFromApp {
  /** Unix seconds the minutes count from: the start of the challenge's current day. */
  from: number
  /** Null when the app answered but Android could not tell (no events from before `from`). */
  minutes: number | null
  /** Unix seconds when the app counted them. */
  at: number
}

const TODAY_PARAM = 'today'
const TODAY_KEY = 'unplugd-app-today'
const ASKED_KEY = 'unplugd-app-today-asked'
/** Older minutes are asked for again when Home is shown. */
export const TODAY_STALE_S = 120
/** Never ask more often than this, so a lost answer cannot make a loop. */
const ASK_EVERY_S = 60

const whole = (value: string) => (/^\d+$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : null)

export function parseToday(value: string | null): TodayFromApp | null {
  const parts = value?.split(':')
  if (parts?.length !== 3) return null
  const [from, minutes, at] = parts.map(whole) as [number | null, number | null, number | null]
  if (from === null || at === null || (minutes === null && parts[1] !== '')) return null
  return { from, minutes, at }
}

/** The latest minutes the app sent in this tab, or null. */
export function todayFromApp(): TodayFromApp | null {
  const fromUrl = new URLSearchParams(window.location.search).get(TODAY_PARAM)
  if (fromUrl !== null) write(TODAY_KEY, fromUrl)
  return parseToday(fromUrl ?? read(TODAY_KEY))
}

/** The minutes used since `from`, if the app sent them for that day start; null otherwise. */
export function minutesSince(today: TodayFromApp | null, from: number): number | null {
  return today?.from === from ? today.minutes : null
}

/** Whether the app answered for `from` recently enough not to ask again. */
export function isFresh(today: TodayFromApp | null, from: number, nowSec: number): boolean {
  return today?.from === from && nowSec - today.at <= TODAY_STALE_S
}

/**
 * Asks the app for the minutes since `from` in `challenge` (it reopens Home
 * with them). Only inside the app, only once the app tracks the challenge
 * (until then `tellAppAboutChallenge` reopens the page anyway), and at most
 * once a minute. The time of the last ask is kept in localStorage, so a page
 * reopened in a new tab cannot ask in a loop.
 */
export function askAppForToday(challenge: string, from: number, nowSec: number) {
  const tracked = trackedByApp()
  if (!tracked?.has(challenge)) return
  const asked = Number(read(ASKED_KEY, () => localStorage))
  if (Number.isFinite(asked) && nowSec - asked < ASK_EVERY_S) return
  write(ASKED_KEY, String(nowSec), () => localStorage)
  window.location.href = `unplugd://today?${new URLSearchParams({ from: String(from) })}`
}
