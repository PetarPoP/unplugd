// Shapes the screens read. The on-chain client (T10) maps program accounts
// to these types. Money is always bigint in USDC base units (AGENTS.md §6.1).

export type Tone = 'violet' | 'lime' | 'teal' | 'salmon'
export type DayResult = 'lost' | 'won' | 'today' | 'future'

export interface Player {
  /** Wallet address. */
  id: string
  name: string
  /** Name in the accusative case, for languages that need it ("Izazovi Marka"). */
  accusative: string
  initial: string
  tone: Tone
  isMe?: boolean
  /** Minutes left today; negative = over the limit. */
  leftTodayMin: number
  daysOver: number
  paidToPool: bigint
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
  leftTodayMin: number
  /** One entry per day of the challenge. */
  history: DayResult[]
  /** Code of the crew invite link (`/j/<code>`, see inviteUrl). */
  inviteCode: string
}

export interface Pool {
  name: string
  goalLabel: string
  collected: bigint
  goal: bigint
}

export interface WeekStats {
  /** Minutes per day this week, Monday to Sunday. */
  minutes: number[]
  avgPerDayMin: number
  daysWithinLimit: number
  daysTotal: number
  longestStreak: number
}

export interface NewChallenge {
  team: boolean
  dailyLimitMin: number
  stake: bigint
  days: number
  goalLabel: string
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
