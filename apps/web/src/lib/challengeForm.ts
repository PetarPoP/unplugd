// Checks for the New challenge form, the same rules create_pool and
// create_challenge enforce on-chain, so the user sees them before signing.
import type { NewChallenge } from './data/types'
import { MAX_DAYS, MAX_NAME_BYTES, MAX_U64, SECONDS_PER_DAY } from './solana/limits'

/** A demo day: long enough to watch, short enough to see a whole challenge (T33). */
export const DEMO_DAY_SECONDS = 10 * 60
/** The limit the form switches to for demo days. */
export const DEMO_LIMIT_MIN = 5

export type ChallengeForm = Pick<NewChallenge, 'goalLabel' | 'dailyLimitMin' | 'stake' | 'goal' | 'days' | 'daySeconds'>

export type FormProblem = 'name' | 'nameTooLong' | 'limit' | 'limitDemo' | 'days' | 'stake' | 'goal'

const inRange = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max

function nameProblem(label: string): FormProblem | null {
  const bytes = new TextEncoder().encode(label.trim()).length
  if (bytes === 0) return 'name'
  return bytes > MAX_NAME_BYTES ? 'nameTooLong' : null
}

function limitProblem({ dailyLimitMin, daySeconds }: ChallengeForm): FormProblem | null {
  const dayMinutes = daySeconds / 60
  if (!Number.isInteger(dailyLimitMin) || dailyLimitMin < 1) return 'limit'
  // A short day needs a limit it can go over.
  if (daySeconds !== SECONDS_PER_DAY) return dailyLimitMin < dayMinutes ? null : 'limitDemo'
  return dailyLimitMin <= dayMinutes ? null : 'limit'
}

/** The first problem with the form, or null when it can be sent. */
export function formProblem(form: ChallengeForm): FormProblem | null {
  const problem = nameProblem(form.goalLabel) ?? limitProblem(form)
  if (problem) return problem
  if (!inRange(form.days, 1, MAX_DAYS)) return 'days'
  // Free play (stake 0) is fine; otherwise the daily loss, stake / days, must be at least one base unit.
  const free = form.stake === 0n
  if ((!free && form.stake < BigInt(form.days)) || form.stake > MAX_U64) return 'stake'
  return form.goal > 0n && form.goal <= MAX_U64 ? null : 'goal'
}

/** A challenge with nothing at stake: nobody pays, nothing goes to the pool. */
export const isFreePlay = (stake: bigint) => stake === 0n
