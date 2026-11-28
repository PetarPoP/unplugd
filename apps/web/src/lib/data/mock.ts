// Fake data for the design. Only ./index.ts reads it; T10 replaces it with
// on-chain data.
import { usdc } from '../solana/amount'
import type { Challenge, DayResult, Player, Pool, WeekStats } from './types'

export const challenge: Challenge = {
  mode: 'SOT',
  day: 6,
  days: 14,
  streak: 3,
  dailyLimitMin: 180,
  stake: usdc(50),
  perDay: usdc(3.57),
  lostByMe: usdc(7.14),
  myBalance: usdc(42.86),
  leftTodayMin: 46,
  history: ['lost', 'lost', 'won', 'won', 'won', 'today', ...Array<DayResult>(8).fill('future')],
  invite: 'unplugd.app/j/7KQ2-HVR',
}

export const pool: Pool = {
  name: 'Hvar crew',
  goalLabel: 'Weekend on Hvar',
  collected: usdc(185),
  goal: usdc(600),
}

export const players: Player[] = [
  { id: 'ana', name: 'Ana', accusative: 'Anu', initial: 'A', tone: 'violet', leftTodayMin: 80, daysOver: 4, paidToPool: usdc(57.14) },
  { id: 'me', name: 'Petar', accusative: 'Petra', initial: 'P', tone: 'lime', isMe: true, leftTodayMin: 46, daysOver: 2, paidToPool: usdc(7.14) },
  { id: 'luka', name: 'Luka', accusative: 'Luku', initial: 'L', tone: 'teal', leftTodayMin: 12, daysOver: 3, paidToPool: usdc(56.42) },
  { id: 'marko', name: 'Marko', accusative: 'Marka', initial: 'M', tone: 'salmon', leftTodayMin: -25, daysOver: 6, paidToPool: usdc(64.3) },
]

export const week: WeekStats = {
  minutes: [204, 216, 150, 126, 168, 114, 134],
  avgPerDayMin: 159,
  daysWithinLimit: 5,
  daysTotal: 7,
  longestStreak: 3,
}
