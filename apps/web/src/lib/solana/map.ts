// Program accounts -> the shapes the screens read (src/lib/data/types.ts).
// Pure functions of the decoded accounts and the current time, so they are
// easy to test. Nothing here is made up: what the chain does not know (today's
// minutes, names) is null or derived from the wallet address.
import { containsBytes, type MaybeAccount, type MaybeEncodedAccount } from '@solana/kit'
import {
  ChallengeState,
  DAY_REPORTED_EVENT_DISCRIMINATOR,
  decodeChallenge,
  parseDayReportedEvent,
  type Challenge as ChallengeAccount,
  type Participant,
  type Payout as PayoutAccount,
  type Pool as PoolAccount,
} from '../../generated'
import type { Challenge, ChallengeStats, DayResult, DayStat, Invite, Payout, Player, Pool, Tone } from '../data/types'
import { shortAddress } from './wallet'

/** Unix time when day `day` (0-based) starts; day `days` is the oracle's extra day after the last one. */
export function dayStart(challenge: Pick<ChallengeAccount, 'start' | 'daySeconds'>, day: number): number {
  return Number(challenge.start) + day * challenge.daySeconds
}

const tones: Tone[] = ['violet', 'lime', 'teal', 'salmon']

/** The same address always gets the same colour. */
export function toneFor(address: string): Tone {
  let hash = 0
  for (const char of address) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return tones[hash % tones.length] ?? 'violet'
}

const bit = (mask: bigint, day: number) => ((mask >> BigInt(day)) & 1n) === 1n

function countBits(mask: bigint): number {
  let count = 0
  for (let m = mask; m > 0n; m >>= 1n) count += Number(m & 1n)
  return count
}

/** Index of the day running at `nowSec` (0-based); negative before the start. */
export function dayIndex(challenge: Pick<ChallengeAccount, 'start' | 'daySeconds'>, nowSec: number): number {
  return Math.floor((nowSec - Number(challenge.start)) / challenge.daySeconds)
}

/**
 * One entry per day. A finished day is 'lost' or 'won' once the oracle
 * reported it; until then it stays 'future' (no result yet). An unreported day
 * counts as lost only at `claim_refund` (T07), which sets its lost bit.
 */
export function history(challenge: ChallengeAccount, me: Participant, nowSec: number): DayResult[] {
  const current = dayIndex(challenge, nowSec)
  return Array.from({ length: challenge.days }, (_, d) => {
    if (d === current) return 'today'
    if (d > current) return 'future'
    if (bit(me.lostDays, d)) return 'lost'
    if (bit(me.reportedDays, d)) return 'won'
    return 'future'
  })
}

/** Won days in a row, counted back from the last day that has a result. */
export function streak(days: DayResult[]): number {
  let count = 0
  let seenResult = false
  for (let d = days.length - 1; d >= 0; d--) {
    const result = days[d]
    if (result === 'won') {
      count++
      seenResult = true
    } else if (result === 'lost') {
      break
    } else if (seenResult) {
      break
    }
  }
  return count
}

export function longestStreak(days: DayResult[]): number {
  let best = 0
  let run = 0
  for (const result of days) {
    run = result === 'won' ? run + 1 : 0
    best = Math.max(best, run)
  }
  return best
}

/**
 * What a player ends up with (T46): the refund they claimed, or the one they
 * would claim now, where days never reported still count as lost (`refundOf`).
 * Without the challenge (an invite) there is no result yet.
 */
/** Days of the challenge the oracle never reported for this player. */
function unreportedOf(challenge: ChallengeAccount, participant: Participant): number {
  let unreported = 0
  for (let d = 0; d < challenge.days; d++) if (!bit(participant.reportedDays, d)) unreported++
  return unreported
}

function resultOf(participant: Participant, challenge: ChallengeAccount | undefined): Pick<Player, 'getsBack' | 'unreportedDays'> {
  if (!challenge || participant.refunded) return { getsBack: participant.staked - participant.lost, unreportedDays: 0 }
  return { getsBack: refundOf(challenge, participant), unreportedDays: unreportedOf(challenge, participant) }
}

export function toPlayer(participant: Participant, me: string | null, challenge?: ChallengeAccount): Player {
  const id = participant.user
  const name = shortAddress(id)
  return {
    ...resultOf(participant, challenge),
    id,
    name,
    // No names on-chain yet, so there is no grammatical case to build.
    accusative: name,
    initial: id.charAt(0).toUpperCase(),
    tone: toneFor(id),
    isMe: id === me,
    // Today's minutes come from the phone (T24), not from the chain.
    leftTodayMin: null,
    daysOver: countBits(participant.lostDays),
    lostDays: Array.from({ length: 64 }, (_, d) => d).filter((d) => bit(participant.lostDays, d)).map((d) => d + 1),
    paidToPool: participant.lost,
    // Duels live in the game database, not on-chain (T44).
    stickers: 0,
    canDuel: false,
  }
}

export function toChallenge(address: string, challenge: ChallengeAccount, me: Participant, nowSec: number): Challenge {
  const days = history(challenge, me, nowSec)
  const current = dayIndex(challenge, nowSec)
  return {
    mode: 'SOT',
    day: Math.min(Math.max(current + 1, 1), challenge.days),
    days: challenge.days,
    streak: streak(days),
    dailyLimitMin: challenge.dailyLimitMin,
    stake: challenge.stake,
    // The program's rule: every day over the limit costs stake / days.
    perDay: challenge.stake / BigInt(challenge.days),
    lostByMe: me.lost,
    myBalance: me.staked - me.lost,
    leftTodayMin: null,
    history: days,
    inviteCode: address,
    // The oracle can report until one day after the last day; then anyone can settle.
    reportable: challenge.state === ChallengeState.Active && current <= challenge.days,
    startsAt: dayStart(challenge, 0),
    endsAt: dayStart(challenge, challenge.days),
    settleAfter: dayStart(challenge, challenge.days + 1),
    refund: refundOf(challenge, me),
    oracle: challenge.oracle,
    daySeconds: challenge.daySeconds,
  }
}

/** After this long past `settleAfter` a claim settles even if the oracle's reports are missing, so a lost oracle key cannot lock stakes forever. */
export const SETTLE_ANYWAY_AFTER_S = 3 * 86_400

/**
 * Whether a claim has to wait for the oracle's final reports first: settling
 * (by anyone) ends `report_days`, and every day not on-chain by then counts as
 * over the limit. Only an Active challenge can still receive them.
 */
export function mustAwaitResults(challenge: Pick<ChallengeAccount, 'state' | 'start' | 'days' | 'daySeconds'>, nowSec: number): boolean {
  return challenge.state === ChallengeState.Active && nowSec <= dayStart(challenge, challenge.days + 1) + SETTLE_ANYWAY_AFTER_S
}

/** A day the phone sent (minutes) that is not on-chain yet. */
export interface PendingDay {
  day: number
  minutes: number
}

/**
 * The player as the final report will leave them. The oracle puts the days
 * on-chain once, after the last day (T45), so during the challenge the chain
 * knows nothing: a stored day over the limit shows as lost (and its daily
 * loss as paid), within it as won. On-chain days stay as they are, and a
 * challenge that is no longer Active is already final.
 */
export function withPendingDays(challenge: ChallengeAccount, participant: Participant, pending: readonly PendingDay[]): Participant {
  if (challenge.state !== ChallengeState.Active || participant.refunded) return participant
  const perDay = challenge.stake / BigInt(challenge.days)
  let { reportedDays, lostDays, lost } = participant
  for (const { day, minutes } of pending) {
    if (day < 0 || day >= challenge.days || bit(reportedDays, day)) continue
    reportedDays |= 1n << BigInt(day)
    if (minutes > challenge.dailyLimitMin) {
      lostDays |= 1n << BigInt(day)
      lost = lost + perDay > participant.staked ? participant.staked : lost + perDay
    }
  }
  return { ...participant, reportedDays, lostDays, lost }
}

/** Minutes per day for Stats: what the chain reported, plus stored days the chain does not have yet. */
export function withPendingMinutes(onChain: ReadonlyMap<number, number>, pending: readonly PendingDay[]): Map<number, number> {
  const minutes = new Map(onChain)
  for (const { day, minutes: m } of pending) if (!minutes.has(day)) minutes.set(day, m)
  return minutes
}

/** The same sum `claim_refund` pays: unreported days count as over the limit. */
export function refundOf(challenge: ChallengeAccount, me: Participant): bigint {
  const remaining = me.staked - me.lost
  const penalty = BigInt(unreportedOf(challenge, me)) * (challenge.stake / BigInt(challenge.days))
  return penalty >= remaining ? 0n : remaining - penalty
}

export function toPool(address: string, pool: PoolAccount): Pool {
  return {
    address,
    // The program keeps one text per pool: what the crew saves for.
    name: pool.name,
    goalLabel: pool.name,
    collected: pool.collected,
    goal: pool.goal,
    paidOut: pool.paidOut,
    members: [...pool.members],
  }
}

/** Approvals a payout needs, as the program's `is_majority`: more than half of the members. */
export function approvalsNeeded(members: number): number {
  return Math.floor(members / 2) + 1
}

export function toPayout(
  address: string,
  payout: PayoutAccount,
  members: number,
  recipientOwner: string | null,
  me: string | null,
): Payout {
  return {
    address,
    recipient: recipientOwner,
    amount: payout.amount,
    approvals: payout.approvals.length,
    needed: approvalsNeeded(members),
    approvedByMe: me !== null && payout.approvals.includes(me as PayoutAccount['approvals'][number]),
    executed: payout.executed,
  }
}

const PROGRAM_DATA = 'Program data: '

/** A transaction as Stats reads it: its log lines and the addresses that signed it. */
export interface ReportTransaction {
  logs: readonly string[]
  signers: readonly string[]
}

/** Who may have written a report: the challenge, the player, the challenge's oracle and the unplugd program. */
export interface ReportSource {
  challenge: string
  user: string
  oracle: string
  program: string
}

const INVOKE = /^Program (\w+) invoke \[\d+\]$/
const DONE = /^Program (\w+) (success|failed)/

function decodeEvent(line: string) {
  try {
    const bytes = Uint8Array.from(atob(line.slice(PROGRAM_DATA.length)), (c) => c.charCodeAt(0))
    return containsBytes(bytes, DAY_REPORTED_EVENT_DISCRIMINATOR, 0) ? parseDayReportedEvent(bytes) : null
  } catch {
    return null
  }
}

/**
 * The days the oracle reported for the player, from one transaction: every
 * `report_day` emits `DayReported` (T30) as a `Program data:` line. Anyone can
 * send a transaction that lists the player's account and logs anything, so
 * only events logged while the unplugd program runs, in a transaction the
 * challenge's oracle signed, count. Returns day (0-based) -> minutes.
 */
export function dayReportsFromTransaction(tx: ReportTransaction, source: ReportSource): Map<number, number> {
  const days = new Map<number, number>()
  if (!tx.signers.includes(source.oracle)) return days
  for (const line of dataLinesOf(tx.logs, source.program)) {
    const event = decodeEvent(line)
    if (event?.challenge === source.challenge && event.user === source.user) days.set(event.day, event.minutes)
  }
  return days
}

/** The `Program data:` lines logged while `program` itself runs (not a program it calls, nor another one). */
function dataLinesOf(logs: readonly string[], program: string): string[] {
  const running: string[] = []
  const lines: string[] = []
  for (const line of logs) {
    const invoke = INVOKE.exec(line)
    if (invoke?.[1]) running.push(invoke[1])
    else if (DONE.test(line)) running.pop()
    else if (line.startsWith(PROGRAM_DATA) && running.at(-1) === program) lines.push(line)
  }
  return lines
}

/** Per challenge day: the result and the reported minutes, plus the totals Stats shows. */
export function toStats(days: DayResult[], minutes: ReadonlyMap<number, number>): ChallengeStats {
  const stats: DayStat[] = days.map((result, d) => ({ day: d + 1, result, minutes: minutes.get(d) ?? null }))
  const reported = stats.flatMap((s) => (s.minutes === null ? [] : [s.minutes]))
  return {
    days: stats,
    avgPerDayMin: reported.length ? Math.round(reported.reduce((a, b) => a + b, 0) / reported.length) : null,
    daysWithinLimit: days.filter((d) => d === 'won').length,
    daysWithResult: days.filter((d) => d === 'won' || d === 'lost').length,
    longestStreak: longestStreak(days),
  }
}

export function toInvite(pool: PoolAccount, challenge: ChallengeAccount, members: Participant[], me: string | null): Invite {
  return {
    poolName: pool.name,
    goalLabel: pool.name,
    dailyLimitMin: challenge.dailyLimitMin,
    stake: challenge.stake,
    days: challenge.days,
    members: members.map((p) => toPlayer(p, me)),
  }
}

/** A Challenge account, or null when its data is in an older layout (made before a program upgrade, e.g. T33's `day_seconds`). */
export function readChallenge<T extends string>(account: MaybeEncodedAccount<T>): MaybeAccount<ChallengeAccount, T> | null {
  try {
    return decodeChallenge(account)
  } catch {
    return null
  }
}

interface Candidate {
  challenge: { data: Pick<ChallengeAccount, 'start' | 'days' | 'daySeconds'> }
}

/**
 * Which of the wallet's unrefunded challenges Home shows: one that is over
 * comes first (earliest end first), so its refund cannot get lost behind a
 * newer challenge; else the one that started (or starts) last.
 */
export function pickCurrent<T extends Candidate>(candidates: T[], nowSec: number): T | undefined {
  const end = (c: T) => dayStart(c.challenge.data, c.challenge.data.days)
  const over = candidates.filter((c) => end(c) <= nowSec).sort((a, b) => end(a) - end(b))
  if (over[0]) return over[0]
  return [...candidates].sort((a, b) => Number(b.challenge.data.start - a.challenge.data.start))[0]
}

/** How many payouts the Pool screen reads: one RPC call takes at most 100 accounts. */
export const PAYOUTS_SHOWN = 50

/** Ids of the newest payouts: payouts are never closed, so a pool can have more than one call can read. */
export function newestPayoutIds(payoutCount: bigint): bigint[] {
  const count = Number(payoutCount)
  const first = Math.max(0, count - PAYOUTS_SHOWN)
  return Array.from({ length: count - first }, (_, i) => BigInt(first + i))
}

/**
 * Whether a vote should also pay out, in the same transaction: only when it
 * makes the majority and the payment cannot fail for lack of money or a
 * missing receiving account (a failed payment would undo the vote).
 */
export function payWithVote(p: { approvalsAfterVote: number; members: number; inPool: bigint; amount: bigint; recipientExists: boolean }): boolean {
  return p.approvalsAfterVote >= approvalsNeeded(p.members) && p.inPool >= p.amount && p.recipientExists
}

/**
 * Which days the Stats chart shows: up to `size`, ending at the current day
 * (1-based), or the first `size` days early in the challenge. `moved` is true
 * once the window no longer starts at day 1.
 */
export function chartWindow(total: number, day: number, size: number): { from: number; to: number; moved: boolean } {
  const to = Math.min(total, Math.max(day, size))
  const from = Math.max(0, to - size)
  return { from, to, moved: from > 0 }
}
