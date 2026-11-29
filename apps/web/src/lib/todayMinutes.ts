import { useEffect, useRef } from 'react'
import { askAppForToday, isFresh, minutesSince, todayFromApp } from './androidApp'
import type { Challenge } from './data/types'

/** Start of the challenge's day that runs at `nowSec` (Unix seconds). */
export function currentDayStart(challenge: Pick<Challenge, 'startsAt' | 'daySeconds'>, nowSec: number): number {
  const days = Math.floor((nowSec - challenge.startsAt) / challenge.daySeconds)
  return challenge.startsAt + days * challenge.daySeconds
}

const nowSec = () => Math.floor(Date.now() / 1000)

/** Asks the app for today's minutes unless it answered for this day recently. */
export function askIfOld(challenge: Pick<Challenge, 'inviteCode' | 'startsAt' | 'endsAt' | 'daySeconds'>) {
  const now = nowSec()
  if (document.visibilityState !== 'visible' || now < challenge.startsAt || now >= challenge.endsAt) return
  const from = currentDayStart(challenge, now)
  if (!isFresh(todayFromApp(), from, now)) askAppForToday(challenge.inviteCode, from, now)
}

/**
 * Minutes left today for the connected wallet, from the Android app (T32):
 * the limit minus the screen time since the current day started. Null outside
 * the app, or until the app answers. Asking reopens the page, so it asks only
 * when Home opens or comes back to the front, never while the player is
 * looking at it (not even when a new challenge day starts).
 */
export function useMyLeftToday(challenge: Challenge, now: number): number | null {
  const running = now >= challenge.startsAt && now < challenge.endsAt
  const used = running ? minutesSince(todayFromApp(), currentDayStart(challenge, now)) : null

  const latest = useRef(challenge)
  latest.current = challenge
  useEffect(() => {
    const onShow = () => askIfOld(latest.current)
    onShow()
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [])

  // Without a fresh answer from the app, the last minutes the phone sent the server (T43).
  return used === null ? challenge.leftTodayMin : challenge.dailyLimitMin - used
}
