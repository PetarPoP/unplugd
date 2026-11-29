// Rules for a new free challenge (T40), the same as the program's
// `create_challenge` (T33), so a free challenge plays like a staked one.
import { MAX_DAYS, MIN_DAY_SECONDS, SECONDS_PER_DAY } from '../../lib/solana/limits'

const MAX_GOAL_BYTES = 40
/** A short-day challenge starts this soon, so the crew can join before day 1 ends. */
const SHORT_DAY_START_DELAY_S = 60

export interface NewFreeChallenge {
  goalLabel: string
  team: boolean
  dailyLimitMin: number
  days: number
  daySeconds: number
}

const bytes = (text: string) => new TextEncoder().encode(text).length
const isIntIn = (value: unknown, min: number, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max

function checkSchedule({ days, daySeconds, dailyLimitMin }: NewFreeChallenge) {
  if (!isIntIn(days, 1, MAX_DAYS)) throw new Error(`A challenge lasts 1 to ${MAX_DAYS} days.`)
  const realDay = daySeconds === SECONDS_PER_DAY
  if (!realDay && (!isIntIn(daySeconds, MIN_DAY_SECONDS, SECONDS_PER_DAY) || daySeconds % 60 !== 0)) throw new Error('Invalid day length.')
  // A short day needs a limit it can go over.
  const maxLimit = realDay ? 1440 : daySeconds / 60 - 1
  if (!isIntIn(dailyLimitMin, 1, maxLimit)) throw new Error('The daily limit must fit in a day.')
}

/** Throws a readable error when the input breaks a rule; returns the trimmed goal. */
export function checkNew(input: NewFreeChallenge): string {
  const goal = String(input.goalLabel ?? '').trim()
  if (bytes(goal) < 1 || bytes(goal) > MAX_GOAL_BYTES) throw new Error(`Name what you are saving for, in up to ${MAX_GOAL_BYTES} characters.`)
  checkSchedule(input)
  return goal
}

/** Day 1 of a real challenge starts at the player's next local midnight (sent by the page), a demo one a minute from now. */
export function startOf(daySeconds: number, nextMidnight: unknown, now: number): number {
  if (daySeconds !== SECONDS_PER_DAY) return now + SHORT_DAY_START_DELAY_S
  const valid = isIntIn(nextMidnight, now + 1, now + SECONDS_PER_DAY)
  return valid ? nextMidnight : now + SHORT_DAY_START_DELAY_S
}

/**
 * When a free challenge's results become final: like the program's oracle, the
 * phone gets one more day after the last one to report (catching up on missed
 * days). Day reports, duels and the history all close at this moment.
 */
export function reportingClosesAt(c: { start: number; days: number; day_seconds: number }): number {
  return c.start + (c.days + 1) * c.day_seconds
}
