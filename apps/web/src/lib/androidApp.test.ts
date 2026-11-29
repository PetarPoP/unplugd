import { beforeEach, describe, expect, it, vi } from 'vitest'
import { challengeUrl, isInAndroidApp, linkUrl, parseDevice, rememberAppLaunch, tellAppAboutChallenge } from './androidApp'

const device = '9Xraswx9bNSiSNKxz8uwQ4BYMoL5p8ykUZELDxZeqdmQ'

const other = '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU'

beforeEach(() => {
  const store = new Map<string, string>()
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
  })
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
