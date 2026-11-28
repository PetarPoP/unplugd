import { beforeEach, describe, expect, it, vi } from 'vitest'
import { challengeUrl, isInAndroidApp, linkUrl, parseDevice, rememberDevice, tellAppAboutChallenge } from './androidApp'

const device = '9Xraswx9bNSiSNKxz8uwQ4BYMoL5p8ykUZELDxZeqdmQ'

beforeEach(() => {
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
  })
  vi.stubGlobal('window', { location: { href: 'http://localhost/home' } })
})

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

  it('opens the deep link once per challenge inside the app', () => {
    rememberDevice(device)
    expect(isInAndroidApp()).toBe(true)
    tellAppAboutChallenge(device)
    expect(window.location.href).toBe(challengeUrl(device))

    window.location.href = 'http://localhost/home'
    tellAppAboutChallenge(device)
    expect(window.location.href).toBe('http://localhost/home')
  })
})
