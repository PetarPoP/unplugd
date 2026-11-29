// The oracle's one report per player (T45). Phones send their days to the
// database (staked.ts); once the challenge's last day is over, `report_days`
// puts them on-chain in one transaction with one transfer. Days the phone
// never sent stay unreported, so the program counts them as over the limit.
import { type Account, type Address, type KeyPairSigner } from '@solana/kit'
import { ChallengeState, decodePool, findParticipantPda, getReportDaysInstructionAsync, type Challenge, type Pool } from '../../generated'
import { PROGRAM_ADDRESS } from '../../lib/solana/config'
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
  /** Participants of a challenge; defaults to the chain lookup. `reportedDays` lets a run skip players already on-chain. */
  participants?: (challenge: Address) => Promise<{ data: { user: Address; reportedDays?: bigint } }[]>
  oracleAddress?: Address
  now?: () => number
}

/** Program errors that stay true: retrying cannot fix them. NothingToReport is not here, it means done. */
const FINAL = new Set(['ChallengeSettled', 'NotOracle', 'not-a-participant', 'TooManyDays'])

/** Unix seconds when the last day of the challenge ends. */
export const lastDayEnd = (c: Pick<Challenge,'start' | 'days' | 'daySeconds'>): bigint =>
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
function checkChallenge(challenge: Challenge, signer: KeyPairSigner, deps: FinalDeps): FinalResult | null {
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

/** What the oracle needs to report in a challenge: read once, shared by every player's report. */
export interface FinalContext {
  rpc: Rpc
  signer: KeyPairSigner
  challengeAddress: Address
  challenge: Challenge
  /** The pool is read on the first send only (one RPC call), then reused. */
  pool: () => Promise<Account<Pool> | null>
}

/** The challenge ready to be reported, or why not (a result). Costs 1 RPC call. */
export async function prepareFinal(challengeAddress: Address, deps: FinalDeps): Promise<FinalContext | FinalResult> {
  const rpc = deps.rpc ?? newRpc()
  const signer = deps.signer ?? (await oracleSigner())
  const challenge = await readChallenge(rpc, challengeAddress)
  if (!challenge) return { ok: false, reason: 'final', error: 'unknown-challenge' }
  const problem = checkChallenge(challenge, signer, deps)
  if (problem) return problem
  let pool: Promise<Account<Pool> | null> | undefined
  const readPool = async () => {
    const encoded = await programAccount(rpc, challenge.pool)
    return encoded ? decodePool(encoded) : null
  }
  return { rpc, signer, challengeAddress, challenge, pool: () => (pool ??= readPool()) }
}

/** Sends `report_days` for one player: at most `SEND_SUBREQUESTS` RPC calls (+1 for the first pool read). */
export async function sendReport(ctx: FinalContext, wallet: Address, reports: { day: number; minutes: number }[]): Promise<FinalResult> {
  try {
    const pool = await ctx.pool()
    if (!pool) return { ok: false, reason: 'final', error: 'unknown-pool' }
    const config = { programAddress: PROGRAM_ADDRESS }
    const [participant] = await findParticipantPda({ challenge: ctx.challengeAddress, user: wallet }, config)
    const instruction = await getReportDaysInstructionAsync(
      {
        oracle: ctx.signer,
        pool: pool.address,
        challenge: ctx.challengeAddress,
        participant,
        mint: pool.data.mint,
        minutes: minutesVector(ctx.challenge.days, reports),
      },
      config,
    )
    return { ok: true, signature: await sendAndConfirm(ctx.rpc, ctx.signer, instruction) }
  } catch (error) {
    return failure(error)
  }
}

/** Sends the stored days of one participant with `report_days`. Safe to call again and again. */
export async function sendFinalReport(db: Db, challengeAddress: Address, wallet: Address, deps: FinalDeps = {}): Promise<FinalResult> {
  try {
    const ctx = await prepareFinal(challengeAddress, deps)
    if ('ok' in ctx) return ctx
    const reports = await chainReportsOf(db, challengeAddress, wallet)
    if (reports.length === 0) return { ok: true, skipped: 'NothingToReport' }
    return await sendReport(ctx, wallet, reports)
  } catch (error) {
    return failure(error)
  }
}
