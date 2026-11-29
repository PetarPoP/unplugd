// Day reports of free challenges (T38): stored in the game database instead of
// sent on-chain. Same answers as the oracle (src/server/oracle/endpoint.ts), so
// the Android app needs no new rules: 200 done, 400 never, 503 later.
import type { DayReport } from '../oracle/report'
import { reportingClosesAt } from './rules'
import { getChallenge, insertReport, isMember, type ChallengeRow, type Db } from './store'

export type StoreResult =
  | { ok: true; stored: boolean }
  | { ok: false; reason: 'rejected'; error: string }
  | { ok: false; reason: 'later'; error: string; retryAfter: number }

/** Why a day cannot be stored now, or null if it can. */
function checkDay(challenge: ChallengeRow, day: number, now: number): StoreResult | null {
  if (day >= challenge.days) return { ok: false, reason: 'rejected', error: 'DayOutOfRange' }
  const dayEnd = challenge.start + (day + 1) * challenge.day_seconds
  if (now < dayEnd) return { ok: false, reason: 'later', error: 'DayNotOver', retryAfter: dayEnd - now + 1 }
  // Like the program: the phone gets one more day after the last one, then the results are final.
  const closes = reportingClosesAt(challenge)
  if (now >= closes) return { ok: false, reason: 'rejected', error: 'ReportingClosed' }
  return null
}

/** Null when the challenge is not a free one (then it is on-chain). */
export async function storeFreeReport(db: Db, report: DayReport, now: number): Promise<StoreResult | null> {
  const challenge = await getChallenge(db, report.challenge)
  if (!challenge) return null
  // The phone is the player: its device key, whatever wallet it may be linked to.
  if (!(await isMember(db, challenge.id, report.device))) return { ok: false, reason: 'rejected', error: 'not-a-participant' }
  const problem = checkDay(challenge, report.day, now)
  if (problem) return problem
  const stored = await insertReport(db, { challengeId: challenge.id, playerId: report.device, day: report.day, minutes: report.minutes, now })
  return { ok: true, stored }
}
