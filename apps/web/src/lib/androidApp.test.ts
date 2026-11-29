import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  askAppForToday,
  challengeUrl,
  isFresh,
  isInAndroidApp,
  linkUrl,
  minutesSince,
  parseDevice,
  parseToday,
  rememberAppLaunch,
  tellAppAboutChallenge,
  TODAY_STALE_S,
  todayFromApp,
} from './androidApp'

const device = '9Xraswx9bNSiSNKxz8uwQ4BYMoL5p8ykUZELDxZeqdmQ'

const other = '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU'

const storage = () => {
  const store = new Map<string, string>()
  return { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) }
}

beforeEach(() => {
  vi.stubGlobal('sessionStorage', storage())
  vi.stubGlobal('localStorage', storage())
  open('http://localhost/home')
})

/** A page load at `url`, as the app or a normal tab opens it. */
function open(url: string) {
  const { search } = new URL(url)
  vi.stubGlobal('window', { location: { href: url, search } })
}

describe('deep links for the Android app', () => {
  it('keeps "+" and "/" of a base64 signature through query decoding', () => {
    const url = linkUrl('Wallet111', 'a+b/c==')
    expect(url).toBe('unplugd://link?wallet=Wallet111&signature=a%2Bb%2Fc%3D%3D')
    // What Android's getQueryParameter does: form decoding, where a raw "+" would become a space.
    expect(new URL(url).searchParams.get('signature')).toBe('a+b/c==')
  })

  it('names the challenge by its address only', () => {
    expect(challengeUrl(device)).toBe(`unplugd://challenge?address=${device}`)
  })

  it('accepts only a valid address as the device', () => {
    expect(parseDevice(device)).toBe(device)
    expect(parseDevice('not-an-address')).toBeNull()
    expect(parseDevice(undefined)).toBeNull()
  })
})

describe('tellAppAboutChallenge', () => {
  it('does nothing outside the app', () => {
    tellAppAboutChallenge(device)
    expect(window.location.href).toBe('http://localhost/home')
  })

  it('opens the deep link only for a challenge the app does not track', () => {
    open(`http://localhost/home?tracked=${other}`)
    expect(isInAndroidApp()).toBe(true)
    tellAppAboutChallenge(other)
    expect(window.location.href).toBe(`http://localhost/home?tracked=${other}`)
    tellAppAboutChallenge(device)
    expect(window.location.href).toBe(challengeUrl(device))
  })

  it('remembers the app in this tab after the page moves on, and sends each challenge once', () => {
    open('http://localhost/home?tracked=')
    rememberAppLaunch()
    open('http://localhost/pool')
    tellAppAboutChallenge(device)
    expect(window.location.href).toBe(challengeUrl(device))
    open('http://localhost/home')
    tellAppAboutChallenge(device)
    expect(window.location.href).toBe('http://localhost/home')
  })

  it('sends again when the app comes back without it (the deep link was lost)', () => {
    open('http://localhost/home?tracked=')
    tellAppAboutChallenge(device)
    open('http://localhost/home?tracked=')
    tellAppAboutChallenge(device)
    expect(window.location.href).toBe(challengeUrl(device))
  })
})

describe("today's minutes from the app (T32)", () => {
  it('reads today=<from>:<minutes>:<at> and keeps it for the tab', () => {
    open('http://localhost/home?tracked=A1&today=1800000000:47:1800003600')
    expect(todayFromApp()).toEqual({ from: 1_800_000_000, minutes: 47, at: 1_800_003_600 })
    open('http://localhost/pool')
    expect(todayFromApp()?.minutes).toBe(47)
  })

  it('ignores a broken value', () => {
    expect(parseToday('1:2')).toBeNull()
    expect(parseToday('a:b:c')).toBeNull()
    expect(parseToday('1:-2:3')).toBeNull()
    expect(parseToday('1:2.5:3')).toBeNull()
  })

  it('reads an answer without minutes, so the page does not ask again', () => {
    expect(parseToday('1800000000::1800003600')).toEqual({ from: 1_800_000_000, minutes: null, at: 1_800_003_600 })
  })

  it('uses the minutes only for the same day start, and asks again when old', () => {
    const today = { from: 1000, minutes: 30, at: 2000 }
    expect(minutesSince(today, 1000)).toBe(30)
    expect(minutesSince(today, 4600)).toBeNull()
    expect(isFresh(today, 1000, 2000 + TODAY_STALE_S)).toBe(true)
    expect(isFresh(today, 1000, 2001 + TODAY_STALE_S)).toBe(false)
  })

  it('asks only inside the app, once it tracks the challenge, and at most once a minute', () => {
    askAppForToday(other, 1000, 5000)
    expect(window.location.href).toBe('http://localhost/home')
    open('http://localhost/home?tracked=')
    askAppForToday(other, 1000, 5000) // the app does not track it yet
    expect(window.location.href).toBe('http://localhost/home?tracked=')
    const tracking = `http://localhost/home?tracked=${other}`
    open(tracking)
    askAppForToday(other, 1000, 5000)
    expect(window.location.href).toBe('unplugd://today?from=1000')
    // A reopened page in a new tab (fresh sessionStorage) still waits a minute.
    vi.stubGlobal('sessionStorage', storage())
    open(tracking)
    askAppForToday(other, 1000, 5030)
    expect(window.location.href).toBe(tracking)
    askAppForToday(other, 1000, 5060)
    expect(window.location.href).toBe('unplugd://today?from=1000')
  })
})
