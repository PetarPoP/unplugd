// Daily 1v1 duels (T44): the rules, on top of the queries in store.ts. A duel
// belongs to a challenge day. Accepting only changes the status; a screen-time
// duel is decided once both phones reported that day, or when the challenge's
// reporting closes (a missing report then counts as the whole day).
import { resolveSot } from '../../lib/games/sot'
import { DUEL_GAMES, type DuelGame } from '../../lib/games/types'
import { reportingClosesAt } from './rules'
import { answerPending, getDuel, insertDuel, isMember, setDuelResult, type ChallengeRow, type Db, type DuelRow, type ReportRow } from './store'

export type DuelErrorCode = 'already-dueled-today' | 'not-a-member' | 'not-yours' | 'expired' | 'not-pending' | 'not-running' | 'bad-game' | 'not-found'

/** The page maps `code` to a translated message. */
export class DuelError extends Error {
  constructor(readonly code: DuelErrorCode) {
    super(code)
  }
}

const GAMES: readonly string[] = DUEL_GAMES
export const isDuelGame = (v: unknown): v is DuelGame => typeof v === 'string' && GAMES.includes(v)

/** The 0-based day running at `now`, or null before the start and after the last day. */
export function runningDay(c: ChallengeRow, now: number): number | null {
  const day = Math.floor((now - c.start) / c.day_seconds)
  return now >= c.start && day < c.days ? day : null
}

/** A pending duel can only be answered on the day it was sent. */
export const expiresAt = (c: ChallengeRow, duel: Pick<DuelRow, 'day'>) => c.start + (duel.day + 1) * c.day_seconds

export interface NewDuel {
  id: string
  challenge: ChallengeRow
  from: string
  to: string
  game: unknown
  now: number
}

export async function sendDuel(db: Db, d: NewDuel): Promise<void> {
  if (!isDuelGame(d.game)) throw new DuelError('bad-game')
  if (d.from === d.to || !(await isMember(db, d.challenge.id, d.from)) || !(await isMember(db, d.challenge.id, d.to))) throw new DuelError('not-a-member')
  const day = runningDay(d.challenge, d.now)
  if (day === null) throw new DuelError('not-running')
  const stored = await insertDuel(db, { id: d.id, challenge_id: d.challenge.id, day, from_player: d.from, to_player: d.to, game: d.game, created_at: d.now })
  if (!stored) throw new DuelError('already-dueled-today')
}

export interface Answer {
  duelId: string
  me: string
  accept: boolean
  challenge: ChallengeRow
  now: number
}

/** The duel the answer belongs to, checked against the challenge, the receiver and the day. */
async function pendingFor(db: Db, a: Answer): Promise<DuelRow> {
  const duel = await getDuel(db, a.duelId)
  if (!duel || duel.challenge_id !== a.challenge.id) throw new DuelError('not-found')
  if (duel.to_player !== a.me) throw new DuelError('not-yours')
  if (duel.status !== 'pending') throw new DuelError('not-pending')
  if (a.now >= expiresAt(a.challenge, duel)) throw new DuelError('expired')
  return duel
}

export async function answerDuel(db: Db, a: Answer): Promise<void> {
  const duel = await pendingFor(db, a)
  const done = await answerPending(db, duel.id, a.accept ? 'accepted' : 'declined', null, a.now)
  if (!done) throw new DuelError('not-pending')
}

/** A report checked just before reporting closes can still be written a moment after it. */
const CLOSE_SLACK_S = 60

/**
 * The minutes of both players on the duel's day: once both phones reported it,
 * or once the challenge's reporting closed (`reportingClosesAt`, as for day
 * reports, plus a little slack). Then a missing report counts as the whole day
 * on the phone, as a day never reported counts as over the limit (AGENTS.md
 * §6.3), so not reporting never dodges a loss.
 */
function minutesOf(duel: DuelRow, reports: ReportRow[], challenge: ChallengeRow, now: number): [number, number] | null {
  const of = (player: string) => reports.find((r) => r.player_id === player && r.day === duel.day)?.minutes
  const [from, to] = [of(duel.from_player), of(duel.to_player)]
  if (from !== undefined && to !== undefined) return [from, to]
  const reportingClosed = now >= reportingClosesAt(challenge) + CLOSE_SLACK_S
  if (!reportingClosed) return null
  const wholeDay = challenge.day_seconds / 60
  return [from ?? wholeDay, to ?? wholeDay]
}

/** Decides accepted duels whose result is known, and stores it once. Mutates the rows it decides. */
export async function resolveSotDuels(db: Db, duels: DuelRow[], reports: ReportRow[], challenge: ChallengeRow, now: number): Promise<void> {
  for (const duel of duels) {
    if (duel.game !== 'sot' || duel.status !== 'accepted' || duel.result !== null) continue
    const minutes = minutesOf(duel, reports, challenge, now)
    if (!minutes) continue
    duel.result = JSON.stringify(resolveSot(...minutes))
    await setDuelResult(db, duel.id, duel.result)
  }
}
