// The oracle's one report per player (T45). Phones send their days to the
// database (staked.ts); once the challenge's last day is over, `report_days`
// puts them on-chain in one transaction with one transfer. Days the phone
// never sent stay unreported, so the program counts them as over the limit.
import { type Address, type KeyPairSigner } from '@solana/kit'
import { ChallengeState, decodePool, findParticipantPda, getReportDaysInstructionAsync } from '../../generated'
import { PROGRAM_ADDRESS } from '../../lib/solana/config'
import { findParticipantsOfChallenge } from '../../lib/solana/program'
import { chainReportsOf } from '../db/chainReports'
import type { Db } from '../db/store'
import {
  configuredOracle,
  newRpc,
  oracleSigner,
  programAccount,
  programErrorName,
  readChallenge,
  sendAndConfirm,
  type ChainChallenge,
  type Rpc,
} from './chain'

/** `report_days` entry for a day the phone never reported (the program's `NO_REPORT`). */
export const NO_REPORT = 65535

export type FinalResult =
  /** Reported on-chain. */
  | { ok: true; signature: string }
  /** Nothing to do: no new days to report, or the challenge is already settled. */
  | { ok: true; signature?: undefined; skipped: string }
  /** Cannot change (not a participant, another oracle's challenge...): do not retry. */
  | { ok: false; reason: 'final'; error: string }
  /** Our side, the network, or not yet: try again later. */
  | { ok: false; reason: 'retry'; error: string }

export interface FinalDeps {
  rpc?: Rpc
  signer?: KeyPairSigner
  /** Participants of a challenge; defaults to the chain lookup. */
  participants?: (challenge: Address) => Promise<{ data: { user: Address } }[]>
  oracleAddress?: Address
  now?: () => number
}

/** Program errors that stay true: retrying cannot fix them. NothingToReport is not here, it means done. */
const FINAL = new Set(['ChallengeSettled', 'NotOracle', 'not-a-participant', 'TooManyDays'])

/** Unix seconds when the last day of the challenge ends. */
export const lastDayEnd = (c: Pick<ChainChallenge, 'start' | 'days' | 'daySeconds'>): bigint =>
  c.start + BigInt(c.days) * BigInt(c.daySeconds)

/** One entry per day; days without a report are `NO_REPORT`. */
export function minutesVector(days: number, reports: { day: number; minutes: number }[]): number[] {
  const minutes = new Array<number>(days).fill(NO_REPORT)
  for (const r of reports) if (r.day >= 0 && r.day < days) minutes[r.day] = r.minutes
  return minutes
}

function failure(error: unknown): FinalResult {
  const name = programErrorName(error)
  if (name === 'NothingToReport') return { ok: true, skipped: name }
  if (name && FINAL.has(name)) return { ok: false, reason: 'final', error: name }
  return { ok: false, reason: 'retry', error: name ?? String(error) }
}

/** Why the oracle cannot report this challenge now, or null. */
function checkChallenge(challenge: ChainChallenge, signer: KeyPairSigner, deps: FinalDeps): FinalResult | null {
  if (challenge.state !== ChallengeState.Active) return { ok: true, skipped: 'ChallengeSettled' }
  if (challenge.oracle !== signer.address) {
    // Our key is not the oracle challenges are created with: our fault, so keep the reports.
    if (signer.address !== (deps.oracleAddress ?? configuredOracle())) {
      console.error('[oracle] ORACLE_SECRET_KEY does not match VITE_ORACLE_ADDRESS')
      return { ok: false, reason: 'retry', error: 'oracle-misconfigured' }
    }
    return { ok: false, reason: 'final', error: 'NotOracle' }
  }
  const now = BigInt(Math.floor((deps.now ?? Date.now)() / 1000))
  if (now < lastDayEnd(challenge)) return { ok: false, reason: 'retry', error: 'DayNotOver' }
  return null
}

/** Sends the stored days of one participant with `report_days`. Safe to call again and again. */
export async function sendFinalReport(db: Db, challengeAddress: Address, wallet: Address, deps: FinalDeps = {}): Promise<FinalResult> {
  try {
    const rpc = deps.rpc ?? newRpc()
    const signer = deps.signer ?? (await oracleSigner())
    const challenge = await readChallenge(rpc, challengeAddress)
    if (!challenge) return { ok: false, reason: 'final', error: 'unknown-challenge' }
    const problem = checkChallenge(challenge, signer, deps)
    if (problem) return problem

    const reports = await chainReportsOf(db, challengeAddress, wallet)
    if (reports.length === 0) return { ok: true, skipped: 'NothingToReport' }
    const encodedPool = await programAccount(rpc, challenge.pool)
    if (!encodedPool) return { ok: false, reason: 'final', error: 'unknown-pool' }
    const pool = decodePool(encodedPool)

    const config = { programAddress: PROGRAM_ADDRESS }
    const [participant] = await findParticipantPda({ challenge: challengeAddress, user: wallet }, config)
    const instruction = await getReportDaysInstructionAsync(
      { oracle: signer, pool: pool.address, challenge: challengeAddress, participant, mint: pool.data.mint, minutes: minutesVector(challenge.days, reports) },
      config,
    )
    return { ok: true, signature: await sendAndConfirm(rpc, signer, instruction) }
  } catch (error) {
    return failure(error)
  }
}

export interface FinalizeSummary {
  reported: number
  skipped: number
  failed: number
}

/** Anyone may ask for a finalize; one per challenge per minute is plenty (per Worker instance). */
const COOLDOWN_MS = 60_000
const lastAsked = new Map<string, number>()

/**
 * `finalizeChallenge` for a request from a page: only for a challenge that is
 * Active with its last day over, and not again within a minute. Null when
 * there was nothing to do.
 */
export async function finalizeIfOver(db: Db, challengeAddress: Address, deps: FinalDeps = {}): Promise<FinalizeSummary | null> {
  const nowMs = (deps.now ?? Date.now)()
  if (nowMs - (lastAsked.get(challengeAddress) ?? 0) < COOLDOWN_MS) return null
  const challenge = await readChallenge(deps.rpc ?? newRpc(), challengeAddress)
  if (!challenge || challenge.state !== ChallengeState.Active || BigInt(Math.floor(nowMs / 1000)) < lastDayEnd(challenge)) return null
  lastAsked.set(challengeAddress, nowMs)
  return finalizeChallenge(db, challengeAddress, deps)
}

/** Reports every participant of a finished challenge, one after the other. Idempotent. */
export async function finalizeChallenge(db: Db, challengeAddress: Address, deps: FinalDeps = {}): Promise<FinalizeSummary> {
  const participants = await (deps.participants ?? findParticipantsOfChallenge)(challengeAddress)
  const summary: FinalizeSummary = { reported: 0, skipped: 0, failed: 0 }
  for (const { data } of participants) {
    const result = await sendFinalReport(db, challengeAddress, data.user, deps)
    if (result.ok && result.signature) summary.reported++
    else if (result.ok) summary.skipped++
    else {
      summary.failed++
      console.error('[oracle] final report failed', challengeAddress, data.user, result.reason, result.error)
    }
  }
  return summary
}
