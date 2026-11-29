import { address, type Address, getAddressEncoder, getProgramDerivedAddress, getU64Encoder, getUtf8Encoder } from '@solana/kit'
import { describe, expect, it } from 'vitest'
import { ChallengeState, DAY_REPORTED_EVENT_DISCRIMINATOR, getDayReportedEventEncoder, Mode, type Challenge, type Participant, type Payout } from '../../generated'
import { PROGRAM_ADDRESS } from './config'
import { findChallengePda, findPayoutPda } from './program'
import {
  approvalsNeeded,
  chartWindow,
  dayReportsFromTransaction,
  dayStart,
  dayIndex,
  history,
  longestStreak,
  mustAwaitResults,
  newestPayoutIds,
  payWithVote,
  pickCurrent,
  readChallenge,
  refundOf,
  SETTLE_ANYWAY_AFTER_S,
  streak,
  toChallenge,
  toPayout,
  toPlayer,
  toStats,
  toneFor,
  withPendingDays,
  withPendingMinutes,
} from './map'

const ME: Address = address('9Hzk9rpjBKRMDpcSVq4i5NGpd73jMAmyfYU63gFMNJLL')
const OTHER: Address = address('4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU')
const START = 1_800_000_000 // a fixed day boundary
const SECONDS_PER_DAY = 86_400

function challenge(days = 7, stake = 70_000_000n): Challenge {
  return {
    discriminator: new Uint8Array(8),
    pool: OTHER,
    challengeId: 1n,
    mode: Mode.Sot,
    dailyLimitMin: 180,
    stake,
    days,
    start: BigInt(START),
    oracle: OTHER,
    state: ChallengeState.Active,
    participants: 2,
    totalStaked: stake * 2n,
    bump: 255,
    vaultBump: 254,
    daySeconds: SECONDS_PER_DAY,
  }
}

/** Days are 0-based: reported and lost list the days whose bit is set. */
function participant(reported: number[], lost: number[], user = ME, perDay = 10_000_000n): Participant {
  const mask = (days: number[]) => days.reduce((m, d) => m | (1n << BigInt(d)), 0n)
  return {
    discriminator: new Uint8Array(8),
    challenge: OTHER,
    user,
    staked: 70_000_000n,
    lost: perDay * BigInt(lost.length),
    reportedDays: mask(reported),
    lostDays: mask(lost),
    refunded: false,
    bump: 255,
  }
}

const during = (day: number) => START + day * SECONDS_PER_DAY + 3600

describe('history', () => {
  it('marks reported days, today and the days ahead', () => {
    const days = history(challenge(), participant([0, 1, 2], [1]), during(4))
    expect(days).toEqual(['won', 'lost', 'won', 'future', 'today', 'future', 'future'])
  })

  it('is all future before the start, and has no today after the end', () => {
    expect(history(challenge(3), participant([], []), START - 100)).toEqual(['future', 'future', 'future'])
    expect(history(challenge(3), participant([0, 1, 2], [2]), during(5))).toEqual(['won', 'won', 'lost'])
  })

  it('shows a day lost at claim_refund even without a report', () => {
    expect(history(challenge(2), participant([0], [1]), during(3))).toEqual(['won', 'lost'])
  })
})

describe('streaks', () => {
  it('counts won days back from the last result, skipping days not reported yet', () => {
    expect(streak(['won', 'lost', 'won', 'won', 'future', 'today', 'future'])).toBe(2)
    expect(streak(['won', 'won', 'lost', 'today'])).toBe(0)
    expect(streak(['future', 'today'])).toBe(0)
  })

  it('finds the longest run', () => {
    expect(longestStreak(['won', 'won', 'lost', 'won', 'won', 'won', 'today'])).toBe(3)
  })
})

describe('toChallenge', () => {
  it('keeps the program rule for the daily loss and the balance', () => {
    const c = toChallenge(OTHER, challenge(7, 50_000_000n), participant([0, 1], [1], ME, 7_142_857n), during(2))
    expect(c.day).toBe(3)
    expect(c.perDay).toBe(7_142_857n) // 50 USDC / 7 days, rounded down like the program
    expect(c.lostByMe).toBe(7_142_857n)
    expect(c.myBalance).toBe(70_000_000n - 7_142_857n)
    expect(c.leftTodayMin).toBeNull()
    expect(c.inviteCode).toBe(OTHER)
  })

  it('clamps the day to the challenge', () => {
    expect(dayIndex(challenge(), START - 1)).toBe(-1)
    expect(toChallenge(OTHER, challenge(3), participant([], []), START - 1).day).toBe(1)
    expect(toChallenge(OTHER, challenge(3), participant([], []), during(9)).day).toBe(3)
  })

  it('is reportable until the oracle has had its extra day, and not once settled', () => {
    expect(toChallenge(OTHER, challenge(3), participant([], []), during(3)).reportable).toBe(true)
    expect(toChallenge(OTHER, challenge(3), participant([], []), during(4)).reportable).toBe(false)
    const settled = { ...challenge(3), state: ChallengeState.Settled }
    expect(toChallenge(OTHER, settled, participant([], []), during(1)).reportable).toBe(false)
  })

  it('knows when it starts, ends and can be settled', () => {
    const c = toChallenge(OTHER, challenge(3), participant([], []), START - 1)
    expect([c.startsAt, c.endsAt, c.settleAfter]).toEqual([START, START + 3 * SECONDS_PER_DAY, START + 4 * SECONDS_PER_DAY])
  })

  it('refunds like claim_refund: unreported days count as lost', () => {
    // 7 days at 10 USDC: day 1 lost (already taken), days 0 and 2–6 reported → 60 back.
    const all = [0, 1, 2, 3, 4, 5, 6]
    expect(refundOf(challenge(), participant(all, [1]))).toBe(60_000_000n)
    // Days 5 and 6 never reported → 2 more × 10 USDC go to the pool.
    expect(refundOf(challenge(), participant([0, 1, 2, 3, 4], [1]))).toBe(40_000_000n)
    expect(refundOf(challenge(), participant([], []))).toBe(0n)
  })

  it("counts days in the challenge's own day length", () => {
    const short = { ...challenge(3), daySeconds: 300 }
    expect(dayStart(short, 2)).toBe(START + 600)
    expect(dayIndex(short, START + 599)).toBe(1)
    expect(toChallenge(OTHER, short, participant([0], []), START + 610).history).toEqual(['won', 'future', 'today'])
  })
})

describe('pickCurrent', () => {
  const at = (start: number, days = 3) => ({ challenge: { data: { start: BigInt(start), days, daySeconds: SECONDS_PER_DAY } } })

  it('shows a finished challenge still to claim before a newer one', () => {
    const old = at(START - 10 * SECONDS_PER_DAY)
    const running = at(START)
    expect(pickCurrent([running, old], START + 3600)).toBe(old)
  })

  it('else shows the one that starts last', () => {
    const running = at(START)
    const upcoming = at(START + SECONDS_PER_DAY)
    expect(pickCurrent([running, upcoming], START + 3600)).toBe(upcoming)
    expect(pickCurrent([], START)).toBeUndefined()
  })
})

describe('readChallenge', () => {
  it('treats data in an older, shorter layout as no challenge', () => {
    const account = {
      address: OTHER,
      exists: true as const,
      data: new Uint8Array(114),
      executable: false,
      lamports: 1n as never,
      programAddress: PROGRAM_ADDRESS,
      space: 114n,
    }
    expect(readChallenge(account)).toBeNull()
  })
})

describe('payouts', () => {
  it('needs more than half of the members, like is_majority', () => {
    expect([1, 2, 3, 4, 5].map(approvalsNeeded)).toEqual([1, 2, 2, 3, 3])
  })

  it('counts the votes and knows if I voted', () => {
    const payout: Payout = {
      discriminator: new Uint8Array(8),
      pool: OTHER,
      payoutId: 0n,
      proposer: ME,
      recipient: OTHER,
      amount: 5_000_000n,
      approvals: [ME],
      executed: false,
      bump: 255,
    }
    expect(toPayout(OTHER, payout, 4, ME, ME)).toMatchObject({ approvals: 1, needed: 3, approvedByMe: true, executed: false, recipient: ME })
    expect(toPayout(OTHER, payout, 4, null, OTHER).approvedByMe).toBe(false)
  })

  it('reads only the newest 50 payouts', () => {
    expect(newestPayoutIds(3n)).toEqual([0n, 1n, 2n])
    const ids = newestPayoutIds(120n)
    expect([ids.length, ids[0], ids.at(-1)]).toEqual([50, 70n, 119n])
  })

  it('pays with the vote only when it cannot fail', () => {
    const ok = { approvalsAfterVote: 2, members: 3, inPool: 10n, amount: 5n, recipientExists: true }
    expect(payWithVote(ok)).toBe(true)
    expect(payWithVote({ ...ok, approvalsAfterVote: 1 })).toBe(false)
    expect(payWithVote({ ...ok, inPool: 4n })).toBe(false)
    expect(payWithVote({ ...ok, recipientExists: false })).toBe(false)
  })

  it('derives the payout PDA from the pool and the payout id', async () => {
    const [expected] = await getProgramDerivedAddress({
      programAddress: PROGRAM_ADDRESS,
      seeds: [getUtf8Encoder().encode('payout'), getAddressEncoder().encode(OTHER), getU64Encoder().encode(3n)],
    })
    expect(await findPayoutPda(OTHER, 3n)).toBe(expected)
  })
})

describe('toPlayer', () => {
  it('names a player by the address and lists the lost days (1-based), where its losses came from', () => {
    const p = toPlayer(participant([0, 1, 2], [0, 2]), ME)
    expect(p).toMatchObject({ id: ME, name: '9Hzk…NJLL', initial: '9', isMe: true, daysOver: 2, lostDays: [1, 3], leftTodayMin: null })
    expect(toPlayer(participant([], [], OTHER), ME).isMe).toBe(false)
  })

  it('counts days never reported against an unclaimed result, as the claim will', () => {
    // 7 days at 10 USDC: day 2 lost, days 6 and 7 never reported, so 30 lost, 40 back.
    const p = toPlayer(participant([0, 1, 2, 3, 4], [1]), ME, challenge())
    expect(p).toMatchObject({ daysOver: 1, unreportedDays: 2, getsBack: 40_000_000n })
  })

  it('takes a claimed result as it is', () => {
    const claimed = { ...participant([0, 1, 2, 3, 4], [1, 5, 6], ME), refunded: true }
    expect(toPlayer(claimed, ME, challenge())).toMatchObject({ unreportedDays: 0, getsBack: 40_000_000n })
  })

  it('gives an address the same colour every time', () => {
    expect(toneFor(ME)).toBe(toneFor(ME))
  })
})

describe('day reports', () => {
  const event = (challengeAddr: Address, user: Address, day: number, minutes: number) =>
    'Program data: ' +
    btoa(
      String.fromCharCode(
        ...getDayReportedEventEncoder().encode({ challenge: challengeAddr, user, day, minutes, overLimit: minutes > 180, loss: 0n }),
      ),
    )

  const ORACLE = address('B73t98zU5ZCe6pU5S22yBfbpFSpwtqk1N1GgKFjEWdPu')
  const FAKE = '11111111111111111111111111111111'
  const source = { challenge: OTHER, user: ME, oracle: ORACLE, program: PROGRAM_ADDRESS }
  const report = (...lines: string[]) => [`Program ${PROGRAM_ADDRESS} invoke [1]`, 'Program log: Instruction: ReportDay', ...lines, `Program ${PROGRAM_ADDRESS} success`]
  // The event's 8-byte prefix alone: a forged line that would fail to decode.
  const truncated = 'Program data: ' + btoa(String.fromCharCode(...DAY_REPORTED_EVENT_DISCRIMINATOR))

  it('reads the DayReported events of this player in this challenge', () => {
    const logs = report(
      event(OTHER, ME, 2, 150),
      event(OTHER, OTHER, 2, 999), // someone else
      event(ME, ME, 3, 999), // another challenge
      'Program data: not base64 ***',
      truncated,
    )
    expect([...dayReportsFromTransaction({ logs, signers: [ORACLE] }, source)]).toEqual([[2, 150]])
  })

  it('ignores events another program logs, or a transaction the oracle did not sign', () => {
    const forged = [`Program ${FAKE} invoke [1]`, event(OTHER, ME, 4, 1), `Program ${FAKE} success`]
    expect(dayReportsFromTransaction({ logs: forged, signers: [ORACLE] }, source).size).toBe(0)
    expect(dayReportsFromTransaction({ logs: report(event(OTHER, ME, 4, 1)), signers: [ME] }, source).size).toBe(0)
  })

  it('shows up to 14 days, ending today once past day 14', () => {
    expect(chartWindow(7, 3, 14)).toEqual({ from: 0, to: 7, moved: false })
    expect(chartWindow(30, 3, 14)).toEqual({ from: 0, to: 14, moved: false })
    expect(chartWindow(30, 20, 14)).toEqual({ from: 6, to: 20, moved: true })
    expect(chartWindow(30, 30, 14)).toEqual({ from: 16, to: 30, moved: true })
  })

  it('puts minutes and results per day and averages the reported days', () => {
    const stats = toStats(['won', 'lost', 'won', 'won', 'today', 'future'], new Map([[0, 100], [1, 200], [2, 120]]))
    expect(stats.days.slice(0, 2)).toEqual([
      { day: 1, result: 'won', minutes: 100 },
      { day: 2, result: 'lost', minutes: 200 },
    ])
    expect(stats.days[3]?.minutes).toBeNull()
    expect(stats).toMatchObject({ avgPerDayMin: 140, daysWithinLimit: 3, daysWithResult: 4, longestStreak: 2 })
    expect(toStats(['future'], new Map()).avgPerDayMin).toBeNull()
  })
})

describe('days the phone sent that are not on-chain yet (T45)', () => {
  // 7 days, 70 USDC stake, limit 180 min, so a lost day costs 10 USDC.
  const pending = [
    { day: 0, minutes: 120 },
    { day: 1, minutes: 300 },
    { day: 2, minutes: 180 },
  ]

  it('shows a stored day over the limit as lost and within it as won, with the daily loss paid', () => {
    const me = withPendingDays(challenge(), participant([], []), pending)
    expect(history(challenge(), me, during(3))).toEqual(['won', 'lost', 'won', 'today', 'future', 'future', 'future'])
    expect(me.lost).toBe(10_000_000n)
    const view = toChallenge('c', challenge(), me, during(3))
    expect(view).toMatchObject({ streak: 1, lostByMe: 10_000_000n, myBalance: 60_000_000n })
  })

  it('keeps the chain authoritative for days it already has', () => {
    // On-chain: day 0 lost (the phone says 120, but the oracle's word counts), day 1 won.
    const onChain = participant([0, 1], [0])
    const me = withPendingDays(challenge(), onChain, pending)
    expect(history(challenge(), me, during(3))).toEqual(['lost', 'won', 'won', 'today', 'future', 'future', 'future'])
    expect(me.lost).toBe(onChain.lost)
  })

  it('leaves a settled challenge and a refunded player alone', () => {
    const settled = { ...challenge(), state: ChallengeState.Settled }
    const player = participant([], [])
    expect(withPendingDays(settled, player, pending)).toBe(player)
    const refunded = { ...player, refunded: true }
    expect(withPendingDays(challenge(), refunded, pending)).toBe(refunded)
  })

  it('ignores days outside the challenge and never loses more than was staked', () => {
    const small = { ...participant([], []), staked: 7n }
    const me = withPendingDays(challenge(2, 10n), small, [{ day: 5, minutes: 1 }, { day: -1, minutes: 1 }, { day: 0, minutes: 999 }, { day: 1, minutes: 999 }])
    expect(me.reportedDays).toBe(0b11n)
    // Two lost days at 5 each, capped at the 7 staked.
    expect(me.lost).toBe(7n)
  })

  it('counts the crew players the same way and keeps the refund the claim would pay', () => {
    const view = toPlayer(withPendingDays(challenge(), participant([], [], OTHER), pending), ME, challenge())
    expect(view).toMatchObject({ daysOver: 1, lostDays: [2], paidToPool: 10_000_000n })
    // 4 days never reported still count as over the limit at the claim: 60 - 4 * 10.
    expect(view.getsBack).toBe(20_000_000n)
  })

  it('merges stored minutes into Stats only for days the chain does not have', () => {
    const minutes = withPendingMinutes(new Map([[0, 111]]), pending)
    expect([...minutes]).toEqual([[0, 111], [1, 300], [2, 180]])
  })
})

describe('mustAwaitResults', () => {
  const settleAfter = START + 8 * SECONDS_PER_DAY

  it('waits for the final reports while the challenge is Active', () => {
    expect(mustAwaitResults(challenge(), settleAfter + 1)).toBe(true)
  })

  it('settles anyway three days after settleAfter, so a lost oracle key cannot lock stakes', () => {
    expect(mustAwaitResults(challenge(), settleAfter + SETTLE_ANYWAY_AFTER_S)).toBe(true)
    expect(mustAwaitResults(challenge(), settleAfter + SETTLE_ANYWAY_AFTER_S + 1)).toBe(false)
  })

  it('has nothing to wait for once it is settled', () => {
    expect(mustAwaitResults({ ...challenge(), state: ChallengeState.Settled }, settleAfter + 1)).toBe(false)
  })
})

describe('findChallengePda', () => {
  it('uses the program seeds ["challenge", pool, challenge_id as u64 LE]', async () => {
    const [expected] = await getProgramDerivedAddress({
      programAddress: PROGRAM_ADDRESS,
      seeds: [getUtf8Encoder().encode('challenge'), getAddressEncoder().encode(OTHER), getU64Encoder().encode(42n)],
    })
    expect(await findChallengePda(OTHER, 42n)).toBe(expected)
  })
})
