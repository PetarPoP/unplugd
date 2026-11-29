import { useEffect } from 'react'
import { askAppForToday, isFresh, minutesSince, todayFromApp } from './androidApp'
import type { Challenge } from './data/types'

/** Start of the challenge's day that runs at `nowSec` (Unix seconds). */
export function currentDayStart(challenge: Pick<Challenge, 'startsAt' | 'daySeconds'>, nowSec: number): number {
  const days = Math.floor((nowSec - challenge.startsAt) / challenge.daySeconds)
  return challenge.startsAt + days * challenge.daySeconds
}

const nowSec = () => Math.floor(Date.now() / 1000)

/**
 * Minutes left today for the connected wallet, from the Android app (T32):
 * the limit minus the screen time since the current day started. Null outside
 * the app, or until the app answers. Asking reopens the page, so it asks only
 * when Home is opened or comes back to the front with old minutes, not while
 * the player is looking at it.
 */
export function useMyLeftToday(challenge: Challenge, now: number): number | null {
  const from = currentDayStart(challenge, now)
  const running = now >= challenge.startsAt && now < challenge.endsAt
  const used = running ? minutesSince(todayFromApp(), from) : null

  useEffect(() => {
    if (!running) return
    const askIfOld = () => {
      if (document.visibilityState === 'visible' && !isFresh(todayFromApp(), from, nowSec())) askAppForToday(from, nowSec())
    }
    askIfOld()
    document.addEventListener('visibilitychange', askIfOld)
    return () => document.removeEventListener('visibilitychange', askIfOld)
  }, [running, from])

  return used === null ? null : challenge.dailyLimitMin - used
}
