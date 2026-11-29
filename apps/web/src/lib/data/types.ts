// Shapes the screens read. The on-chain client (T10, src/lib/solana/map.ts)
// maps program accounts to these types. Money is always bigint in USDC base units (AGENTS.md §6.1).

export type Tone = 'violet' | 'lime' | 'teal' | 'salmon'
export type DayResult = 'lost' | 'won' | 'today' | 'future'

export interface Player {
  /** Wallet address. */
  id: string
  /** Short wallet address until players have names. */
  name: string
  /** Name in the accusative case, for languages that need it ("Izazovi Marka"). */
  accusative: string
  initial: string
  tone: Tone
  isMe?: boolean
  /** Minutes left today; negative = over the limit; null until the phone reports them (T24). */
  leftTodayMin: number | null
  /** Unix seconds when the phone measured `leftTodayMin` (T43); null without a live measurement. */
  liveAt?: number | null
  daysOver: number
  /** The days (1-based) this player went over the limit or never reported: where their losses to the pool came from. */
  lostDays: number[]
  /** Staked play: the refund claimed, or the one claimable now (days never reported count as lost) (T46). */
  getsBack: bigint
  /** Days the phone never reported; they count as over the limit at the claim. */
  unreportedDays: number
  paidToPool: bigint
  /** Duels won minus duels lost in this challenge (T44); 0 where there are no duels. */
  stickers: number
  /** You can send this player a duel today: running challenge, no duel between you two yet today. */
  canDuel: boolean
}

import type { DuelGame, GameResult } from '../games/types'

/** A daily 1v1 duel (T44). */
export interface Duel {
  id: string
  game: DuelGame
  /** 0-based challenge day it was sent on. */
  day: number
  from: Player
  to: Player
  /** 'expired': nobody answered before the day ended. */
  status: 'pending' | 'accepted' | 'declined' | 'expired'
  /** Null until the game is resolved (a screen-time duel waits for both day reports). */
  result: GameResult | null
  mine: 'sent' | 'received' | null
}

export interface Challenge {
  mode: 'SOT'
  /** Current day, 1-based. */
  day: number
  days: number
  streak: number
  dailyLimitMin: number
  stake: bigint
  perDay: bigint
  lostByMe: bigint
  myBalance: bigint
  /** Null until the phone reports today's minutes (T24). */
  leftTodayMin: number | null
  /** One entry per day of the challenge; a finished day without a report yet is 'future'. */
  history: DayResult[]
  /** Code of the crew invite link (`/j/<code>`, see inviteUrl). */
  inviteCode: string
  /** Not settled and before the oracle's last report: the phone still reports this challenge. */
  reportable: boolean
  /** Unix seconds when day 1 starts. */
  startsAt: number
  /** Unix seconds when the last day ends. */
  endsAt: number
  /** Unix seconds from when the challenge can be settled and refunds claimed (one day after the end). */
  settleAfter: number
  /** What claiming pays out now: the stake minus losses, minus stake / days for every day never reported. */
  refund: bigint
  /** The key that signs the day reports (`report_day`). */
  oracle: string
  /** Length of one day in seconds (86 400, or shorter for demo challenges). */
  daySeconds: number
}

export interface Pool {
  /** The pool account's address. */
  address: string
  name: string
  goalLabel: string
  /** Everything lost stakes ever paid in. */
  collected: bigint
  goal: bigint
  /** Everything paid out through approved payouts. */
  paidOut: bigint
  /** Wallets of the crew; payouts need a majority of them. */
  members: string[]
}

/** A proposal to pay money out of the crew pool. */
export interface Payout {
  /** The payout account's address. */
  address: string
  /** Wallet that owns the receiving USDC account; null if that account is gone. */
  recipient: string | null
  amount: bigint
  approvals: number
  /** Approvals it needs: more than half of the members. */
  needed: number
  approvedByMe: boolean
  executed: boolean
}

/** One day of the challenge on Stats. */
export interface DayStat {
  /** 1-based. */
  day: number
  result: DayResult
  /** Screen time the oracle reported for the day; null before its report. */
  minutes: number | null
}

/** The connected wallet's challenge so far, from the chain and the oracle's `DayReported` events. */
export interface ChallengeStats {
  days: DayStat[]
  /** Average of the reported days; null before the first report. */
  avgPerDayMin: number | null
  daysWithinLimit: number
  /** Days that have a result (under or over the limit). */
  daysWithResult: number
  longestStreak: number
}

export interface NewChallenge {
  team: boolean
  dailyLimitMin: number
  stake: bigint
  days: number
  goalLabel: string
  /** Pool target in base units. */
  goal: bigint
  /** Length of one day in seconds: 86 400, or a short demo day (T33). */
  daySeconds: number
  /** "Play again with this crew": everyone in this free challenge joins the new one. */
  crewFrom?: string
}

export interface CreatedChallenge {
  /** Code for the crew invite link (`/j/<code>`). */
  inviteCode: string
}

/** A challenge someone was invited to, read by its invite code. */
export interface Invite {
  poolName: string
  goalLabel: string
  dailyLimitMin: number
  /** Stake every player pays when joining. */
  stake: bigint
  days: number
  /** Players who already joined. */
  members: Player[]
}
