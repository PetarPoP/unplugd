// A day report of a staked (on-chain) challenge (T45): checked against the
// challenge on-chain, then stored. It reaches the chain once, after the last
// day, through `report_days` (final.ts).
import { ChallengeState, findParticipantPda } from '../../generated'
import { PROGRAM_ADDRESS } from '../../lib/solana/config'
import { insertChainReport } from '../db/chainReports'
import type { Db } from '../db/store'
import { newRpc, programAccount, readChallenge, type ChainChallenge, type Rpc } from './chain'
import { lastDayEnd } from './final'
import type { DayReport } from './report'

export type StakedResult =
  | { ok: true; stored: boolean; lastDayOver: boolean }
  /** Final: unknown challenge, not a participant, day out of range, settled. */
  | { ok: false; reason: 'rejected'; error: string }
  /** Not yet (the day is not over by the chain's clock), or the chain is unreachable. */
  | { ok: false; reason: 'later'; error: string; retryAfter?: number }

export interface StakedDeps {
  rpc?: Rpc
  now?: () => number
}

/** The challenge, if the wallet joined it; otherwise why the report is rejected. */
async function challengeOf(rpc: Rpc, report: DayReport): Promise<ChainChallenge | StakedResult> {
  const challenge = await readChallenge(rpc, report.challenge)
  if (!challenge) return { ok: false, reason: 'rejected', error: 'unknown-challenge' }
  const [participant] = await findParticipantPda({ challenge: report.challenge, user: report.user }, { programAddress: PROGRAM_ADDRESS })
  if (!(await programAccount(rpc, participant))) return { ok: false, reason: 'rejected', error: 'not-a-participant' }
  return challenge
}

/** Checks and stores one day of a staked challenge. The first report of a day wins. */
export async function storeStakedReport(db: Db, report: DayReport, deps: StakedDeps = {}): Promise<StakedResult> {
  let found: ChainChallenge | StakedResult
  try {
    found = await challengeOf(deps.rpc ?? newRpc(), report)
  } catch (error) {
    return { ok: false, reason: 'later', error: String(error) }
  }
  if ('ok' in found) return found
  const challenge = found
  if (challenge.state !== ChallengeState.Active) return { ok: false, reason: 'rejected', error: 'ChallengeSettled' }
  if (report.day >= challenge.days) return { ok: false, reason: 'rejected', error: 'DayOutOfRange' }

  // The phone's clock can run ahead of the chain's; a day that is not over yet is retried, not dropped.
  const now = BigInt(Math.floor((deps.now ?? Date.now)() / 1000))
  const dayEnd = challenge.start + BigInt(report.day + 1) * BigInt(challenge.daySeconds)
  if (now < dayEnd) return { ok: false, reason: 'later', error: 'DayNotOver', retryAfter: Number(dayEnd - now) + 1 }

  const stored = await insertChainReport(db, {
    challenge: report.challenge,
    wallet: report.user,
    day: report.day,
    minutes: report.minutes,
    device: report.device,
    now: Number(now),
  })
  return { ok: true, stored, lastDayOver: now >= lastDayEnd(challenge) }
}
