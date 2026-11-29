// Reporting a whole finished challenge (T45). A claim must never settle before
// the final reports landed, so `done` says whether every player is taken care
// of; callers that get `done: false` ask again.
import { type Address } from '@solana/kit'
import { ChallengeState } from '../../generated'
import { findParticipantsOfChallenge } from '../../lib/solana/program'
import { chainReportsOfChallenge, type ChainReportOfWallet } from '../db/chainReports'
import type { Db } from '../db/store'
import { newRpc, readChallenge } from './chain'
import { lastDayEnd, prepareFinal, sendReport, type FinalDeps, type FinalResult } from './final'

/**
 * Worker subrequests (RPC calls) of one run, against the free plan's 50 per
 * invocation. Fixed part: the player lookup (1), the challenge (1), the pool
 * (1) and, from `finalizeIfOver`, its own challenge read (1) = 4. Each send is
 * at most `SEND_SUBREQUESTS` = 10 (blockhash, send, 8 confirmation polls).
 * With 4 sends the worst case is 4 + 4 * 10 = 44. Players left over are
 * reported by the next call (`done` is false until none are).
 */
export const MAX_SENDS_PER_RUN = 4

export interface FinalizeSummary {
  reported: number
  skipped: number
  failed: number
  /**
   * Every player is reported, skipped or failed for good. False while a
   * retry can still change something (RPC trouble, a misconfigured oracle,
   * players beyond this run's budget): a claim must not settle yet then.
   */
  done: boolean
}

const nothing = (done: boolean): FinalizeSummary => ({ reported: 0, skipped: 0, failed: 0, done })

const bit = (mask: bigint, day: number) => ((mask >> BigInt(day)) & 1n) === 1n

/** A stored day the chain does not have yet. Without the chain's mask every stored day counts. */
function hasNewDays(reports: ChainReportOfWallet[], days: number, reportedDays: bigint | undefined): boolean {
  return reports.some((r) => r.day >= 0 && r.day < days && (reportedDays === undefined || !bit(reportedDays, r.day)))
}

function groupByWallet(rows: ChainReportOfWallet[]): Map<string, ChainReportOfWallet[]> {
  const byWallet = new Map<string, ChainReportOfWallet[]>()
  for (const row of rows) byWallet.set(row.wallet, [...(byWallet.get(row.wallet) ?? []), row])
  return byWallet
}

/** A result for the whole challenge (it cannot be reported now) as a summary. */
function challengeLevel(problem: FinalResult, players: number): FinalizeSummary {
  if (problem.ok) return { ...nothing(true), skipped: players }
  console.error('[oracle] cannot report the challenge', problem.reason, problem.error)
  return { ...nothing(problem.reason === 'final'), failed: players }
}

async function runFinalize(db: Db, challengeAddress: Address, deps: FinalDeps): Promise<FinalizeSummary> {
  const participants = await (deps.participants ?? findParticipantsOfChallenge)(challengeAddress)
  // A finished challenge always has players (the claimer is one): an empty list means the read
  // missed them (an index lagging, the wrong program or cluster), so a claim must not settle.
  if (participants.length === 0) return nothing(false)
  const ctx = await prepareFinal(challengeAddress, deps)
  if ('ok' in ctx) return challengeLevel(ctx, participants.length)

  const reports = groupByWallet(await chainReportsOfChallenge(db, challengeAddress))
  // Days are stored only for participants, so a stored wallet missing from the list is a stale read.
  const missing = [...reports.keys()].some((wallet) => !participants.some(({ data }) => data.user === wallet))
  const summary = nothing(!missing)
  let sends = 0
  for (const { data } of participants) {
    const own = reports.get(data.user) ?? []
    if (!hasNewDays(own, ctx.challenge.days, data.reportedDays)) {
      summary.skipped++
    } else if (sends >= MAX_SENDS_PER_RUN) {
      summary.done = false
    } else {
      sends++
      count(summary, await sendReport(ctx, data.user, own), challengeAddress, data.user)
    }
  }
  return summary
}

function count(summary: FinalizeSummary, result: FinalResult, challenge: Address, wallet: Address) {
  if (result.ok && result.signature) summary.reported++
  else if (result.ok) summary.skipped++
  else {
    summary.failed++
    // A retry-type failure leaves this player open; a final one is as done as it gets.
    if (result.reason === 'retry') summary.done = false
    console.error('[oracle] final report failed', challenge, wallet, result.reason, result.error)
  }
}

const inFlight = new Map<string, Promise<FinalizeSummary>>()

/**
 * Reports the players of a finished challenge who still have days to send,
 * up to `MAX_SENDS_PER_RUN`. Idempotent. Concurrent calls for a challenge
 * (Home and a claim, say) share one run and its result, so two never send
 * the same transaction (per Worker instance).
 */
export function finalizeChallenge(db: Db, challengeAddress: Address, deps: FinalDeps = {}): Promise<FinalizeSummary> {
  const running = inFlight.get(challengeAddress)
  if (running) return running
  const run = runFinalize(db, challengeAddress, deps).finally(() => inFlight.delete(challengeAddress))
  inFlight.set(challengeAddress, run)
  return run
}

/** The fire-and-forget Home call may repeat itself; once per this long is plenty. */
const COOLDOWN_MS = 10_000
const lastRun = new Map<string, { at: number; summary: FinalizeSummary }>()

/**
 * `finalizeChallenge` for a request from a page. Not Active any more:
 * nothing to wait for, done. Unknown or not over yet: not done. With
 * `cooldown`, a run within the last 10 s answers with that run's summary.
 */
export async function finalizeIfOver(
  db: Db,
  challengeAddress: Address,
  deps: FinalDeps = {},
  options: { cooldown?: boolean } = {},
): Promise<FinalizeSummary> {
  const nowMs = (deps.now ?? Date.now)()
  const last = lastRun.get(challengeAddress)
  if (options.cooldown && last && nowMs - last.at < COOLDOWN_MS) return last.summary
  const challenge = await readChallenge(deps.rpc ?? newRpc(), challengeAddress)
  // Unseen is not "nothing to wait for": the claimer's client just read it, so the server's read is off.
  if (!challenge) return nothing(false)
  if (challenge.state !== ChallengeState.Active) return nothing(true)
  if (BigInt(Math.floor(nowMs / 1000)) < lastDayEnd(challenge)) return nothing(false)
  const summary = await finalizeChallenge(db, challengeAddress, deps)
  lastRun.set(challengeAddress, { at: nowMs, summary })
  return summary
}
