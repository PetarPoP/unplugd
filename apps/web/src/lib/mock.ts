// Lažni podaci za dizajn. Zamjenjuju se podacima s lanca kroz T10.
import { usdc } from './solana/amount'

export type Tone = 'violet' | 'lime' | 'teal' | 'salmon'

export interface Player {
  id: string
  name: string
  initial: string
  tone: Tone
  isMe?: boolean
  /** minute preostale danas; negativno = preko limita */
  leftTodayMin: number
  daysOver: number
  paidToPool: bigint
}

export const challenge = {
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
  /** po danu: 'lost' | 'won' | 'today' | 'future' */
  history: ['lost', 'lost', 'won', 'won', 'won', 'today', ...Array(8).fill('future')] as const,
  invite: 'unplugd.app/j/7KQ2-HVR',
}

export const pool = {
  name: 'Ekipa za Hvar',
  goalLabel: 'Vikend na Hvaru',
  collected: usdc(185),
  goal: usdc(600),
}

export const players: Player[] = [
  { id: 'ana', name: 'Ana', initial: 'A', tone: 'violet', leftTodayMin: 80, daysOver: 4, paidToPool: usdc(57.14) },
  { id: 'me', name: 'Ti', initial: 'P', tone: 'lime', isMe: true, leftTodayMin: 46, daysOver: 2, paidToPool: usdc(7.14) },
  { id: 'luka', name: 'Luka', initial: 'L', tone: 'teal', leftTodayMin: 12, daysOver: 3, paidToPool: usdc(56.42) },
  { id: 'marko', name: 'Marko', initial: 'M', tone: 'salmon', leftTodayMin: -25, daysOver: 6, paidToPool: usdc(64.3) },
]

/** minute po danu ovaj tjedan (Pon..Ned) */
export const week = [204, 216, 150, 126, 168, 114, 134]

export const stats = {
  avgPerDay: '2h 39m',
  daysWithinLimit: '5 / 7',
  longestStreak: '3 dana',
}

// Akuzativ imena za "Izazovi Anu"
export const accusative: Record<string, string> = {
  ana: 'Anu',
  luka: 'Luku',
  marko: 'Marka',
}
