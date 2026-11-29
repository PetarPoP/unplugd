// A free challenge from the game database (T38) -> the shapes the screens read
// (src/lib/data/types.ts), the same ones the on-chain client makes. No money:
// every amount is 0.
import type { DbGame } from '../../server/db/api'
import { expiresAt, runningDay } from '../../server/db/duels'
import { reportingClosesAt } from '../../server/db/rules'
import type { DuelRow } from '../../server/db/store'
import type { DuelGame, GameResult } from '../games/types'
import type { Challenge, DayResult, Duel, Invite, Player, Pool } from '../data/types'
import { streak, toneFor } from '../solana/map'
import { shortAddress } from '../solana/wallet'

export interface FreeGame {
  challenge: Challenge
  pool: Pool
  crew: Player[]
  duels: Duel[]
  /** My reported minutes by day (0-based), for Stats. */
  minutes: Map<number, number>
}

/** One entry per day for one player: reported days by their minutes; unreported ones count as lost once reporting closed. */
export function freeHistory(game: DbGame, playerId: string, nowSec: number): DayResult[] {
  const { challenge, reports } = game
  const current = Math.floor((nowSec - challenge.start) / challenge.day_seconds)
  const closed = nowSec >= reportingClosesAt(challenge)
  const mine = new Map(reports.filter((r) => r.player_id === playerId).map((r) => [r.day, r.minutes]))
  const joinedAt = game.members.find((m) => m.player_id === playerId)?.joined_at ?? 0
  return Array.from({ length: challenge.days }, (_, d) => {
    if (d === current) return 'today'
    if (d > current) return 'future'
    const minutes = mine.get(d)
    // A day that was over before the player joined does not count either way.
    const beforeJoining = challenge.start + (d + 1) * challenge.day_seconds <= joinedAt
    if (minutes === undefined) return closed && !beforeJoining ? 'lost' : 'future'
    return minutes > challenge.daily_limit_min ? 'lost' : 'won'
  })
}

/** A player's live minutes for the day running now (T43), or null if their phone has not sent any today. */
export function liveToday(game: DbGame, playerId: string, nowSec: number): DbGame['live'][number] | null {
  const today = Math.floor((nowSec - game.challenge.start) / game.challenge.day_seconds)
  return game.live.find((l) => l.player_id === playerId && l.day === today) ?? null
}

/** Duels won minus duels lost, per player: the winner takes the loser's sticker; a draw moves none. */
export function stickerCounts(duels: DuelRow[]): Map<string, number> {
  const counts = new Map<string, number>()
  const add = (id: string, by: number) => counts.set(id, (counts.get(id) ?? 0) + by)
  for (const row of duels) {
    const result = parseResult(row)
    if (!result || result.winner === 'draw') continue
    const [winner, loser] = result.winner === 'from' ? [row.from_player, row.to_player] : [row.to_player, row.from_player]
    add(winner, 1)
    add(loser, -1)
  }
  return counts
}

function parseResult(row: DuelRow): GameResult | null {
  if (row.status !== 'accepted' || row.result === null) return null
  try {
    return JSON.parse(row.result) as GameResult
  } catch {
    return null
  }
}

/** Nobody answered before the day ended: expired. */
function statusOf(game: DbGame, row: DuelRow, nowSec: number): Duel['status'] {
  return row.status === 'pending' && nowSec >= expiresAt(game.challenge, row) ? 'expired' : row.status
}

/** I can send `other` a duel: the challenge is running and the two of us have no duel on today's day yet. */
function canDuelWith(game: DbGame, other: string, nowSec: number): boolean {
  const today = runningDay(game.challenge, nowSec)
  if (today === null || other === game.me) return false
  return !game.duels.some((d) => d.day === today && [d.from_player, d.to_player].includes(other) && [d.from_player, d.to_player].includes(game.me))
}

export function toDuels(game: DbGame, crew: Player[], nowSec: number): Duel[] {
  const byId = new Map(crew.map((p) => [p.id, p]))
  return game.duels.flatMap((row) => {
    const [from, to] = [byId.get(row.from_player), byId.get(row.to_player)]
    if (!from || !to) return []
    return [
      {
        id: row.id,
        game: row.game as DuelGame,
        day: row.day,
        from,
        to,
        status: statusOf(game, row, nowSec),
        result: parseResult(row),
        mine: from.isMe ? 'sent' : to.isMe ? 'received' : null,
      } satisfies Duel,
    ]
  })
}

function toPlayer(game: DbGame, member: DbGame['members'][number], nowSec: number, stickers: Map<string, number>): Player {
  const id = member.player_id
  const name = member.name ?? shortAddress(id)
  const live = liveToday(game, id, nowSec)
  const lostDays = freeHistory(game, id, nowSec).flatMap((d, i) => (d === 'lost' ? [i + 1] : []))
  return {
    id,
    name,
    accusative: name,
    initial: name.charAt(0).toUpperCase(),
    tone: toneFor(id),
    isMe: id === game.me,
    leftTodayMin: live ? game.challenge.daily_limit_min - live.minutes : null,
    liveAt: live?.updated_at ?? null,
    daysOver: lostDays.length,
    lostDays,
    // Free play has no money, and freeHistory already counts unreported days as lost.
    getsBack: 0n,
    unreportedDays: 0,
    paidToPool: 0n,
    stickers: stickers.get(id) ?? 0,
    canDuel: canDuelWith(game, id, nowSec),
  }
}

export function toFreeGame(game: DbGame, nowSec: number): FreeGame {
  const { challenge: c } = game
  const days = freeHistory(game, game.me, nowSec)
  const current = Math.floor((nowSec - c.start) / c.day_seconds)
  const endsAt = c.start + c.days * c.day_seconds
  const settleAfter = endsAt + c.day_seconds
  const myLive = liveToday(game, game.me, nowSec)
  const challenge: Challenge = {
    mode: 'SOT',
    day: Math.min(Math.max(current + 1, 1), c.days),
    days: c.days,
    streak: streak(days),
    dailyLimitMin: c.daily_limit_min,
    stake: 0n,
    perDay: 0n,
    lostByMe: 0n,
    myBalance: 0n,
    leftTodayMin: myLive ? c.daily_limit_min - myLive.minutes : null,
    history: days,
    inviteCode: c.id,
    reportable: nowSec < settleAfter,
    startsAt: c.start,
    endsAt,
    settleAfter,
    refund: 0n,
    oracle: '',
    daySeconds: c.day_seconds,
  }
  const pool: Pool = { address: '', name: c.goal_label, goalLabel: c.goal_label, collected: 0n, goal: 0n, paidOut: 0n, members: [] }
  const minutes = new Map(game.reports.filter((r) => r.player_id === game.me).map((r) => [r.day, r.minutes]))
  const stickers = stickerCounts(game.duels)
  const crew = game.members.map((m) => toPlayer(game, m, nowSec, stickers))
  return { challenge, pool, crew, duels: toDuels(game, crew, nowSec), minutes }
}

export function toFreeInvite(game: DbGame, nowSec: number): Invite {
  const { challenge: c } = game
  return {
    poolName: c.goal_label,
    goalLabel: c.goal_label,
    dailyLimitMin: c.daily_limit_min,
    stake: 0n,
    days: c.days,
    members: game.members.map((m) => toPlayer(game, m, nowSec, new Map())),
  }
}
