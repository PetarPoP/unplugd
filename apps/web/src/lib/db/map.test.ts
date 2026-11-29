import { describe, expect, it } from 'vitest'
import type { DbGame } from '../../server/db/api'
import { freeHistory, toFreeGame } from './map'

const START = 1_800_000_000
const DAY = 600
const ME = '9Xraswx9bNSiSNKxz8uwQ4BYMoL5p8ykUZELDxZeqdmQ'
const ANA = '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU'

const game: DbGame = {
  me: ME,
  challenge: { id: 'C', creator: ME, goal_label: 'Hvar', team: 1, daily_limit_min: 5, days: 4, day_seconds: DAY, start: START, created_at: START },
  members: [
    { player_id: ME, name: null, joined_at: START },
    { player_id: ANA, name: 'Ana', joined_at: START + 2 * DAY + 5 },
  ],
  live: [{ player_id: ANA, day: 3, minutes: 4, updated_at: START + 3 * DAY + 20 }],
  reports: [
    { player_id: ME, day: 0, minutes: 3 },
    { player_id: ME, day: 1, minutes: 9 },
    { player_id: ANA, day: 0, minutes: 8 },
  ],
  duels: [],
}
const during = (day: number) => START + day * DAY + 30

describe('freeHistory', () => {
  it('marks reported days by the limit, the running day as today, and waits for the rest', () => {
    expect(freeHistory(game, ME, during(3))).toEqual(['won', 'lost', 'future', 'today'])
  })

  it('counts unreported days as lost once reporting has closed', () => {
    expect(freeHistory(game, ME, during(5))).toEqual(['won', 'lost', 'lost', 'lost'])
  })

  it('does not count the days that ended before a late joiner joined', () => {
    // Ana joined during day 3: her unreported days 1 and 2 are not lost, day 4 is.
    expect(freeHistory(game, ANA, during(5))).toEqual(['lost', 'future', 'lost', 'lost'])
  })
})

describe('toFreeGame', () => {
  it('maps a free challenge to the screens, with no money', () => {
    const { challenge, pool, crew, minutes } = toFreeGame(game, during(3))
    expect(challenge).toMatchObject({ day: 4, days: 4, dailyLimitMin: 5, stake: 0n, inviteCode: 'C', reportable: true, daySeconds: DAY })
    expect(pool).toMatchObject({ address: '', goalLabel: 'Hvar', collected: 0n })
    expect(crew.map((p) => [p.name, p.isMe, p.daysOver, p.lostDays])).toEqual([
      [crew[0]?.name, true, 1, [2]],
      ['Ana', false, 1, [1]],
    ])
    expect([...minutes]).toEqual([
      [0, 3],
      [1, 9],
    ])
  })

  it('stops being reportable after the extra day', () => {
    expect(toFreeGame(game, during(5)).challenge.reportable).toBe(false)
  })
})

describe('duels in the game', () => {
  const duel = (id: string, day: number, status: 'pending' | 'accepted' | 'declined', result: object | null, from = ME, to = ANA) => ({
    id, challenge_id: 'C', day, from_player: from, to_player: to, game: 'sot', status,
    result: result && JSON.stringify(result), created_at: START, answered_at: null,
  })
  const won = { game: 'sot', winner: 'from', from: 3, to: 8 }

  it('counts won minus lost duels as stickers, and a draw moves none', () => {
    const crew = toFreeGame(
      { ...game, duels: [duel('1', 0, 'accepted', won), duel('2', 1, 'accepted', won, ANA, ME), duel('3', 2, 'accepted', { ...won, winner: 'draw' }), duel('4', 2, 'declined', null)] },
      during(3),
    ).crew
    // ME won duel 1 and lost duel 2.
    expect(crew.map((p) => p.stickers)).toEqual([0, 0])
    const more = toFreeGame({ ...game, duels: [duel('1', 0, 'accepted', won), duel('5', 1, 'accepted', won)] }, during(3)).crew
    expect(more.map((p) => p.stickers)).toEqual([2, -2])
  })

  it('lets me duel someone once per day, in both directions, while the challenge runs', () => {
    const none = toFreeGame(game, during(3)).crew
    expect(none.map((p) => p.canDuel)).toEqual([false, true])
    const sent = toFreeGame({ ...game, duels: [duel('1', 3, 'pending', null)] }, during(3)).crew
    expect(sent[1]?.canDuel).toBe(false)
    const received = toFreeGame({ ...game, duels: [duel('1', 3, 'declined', null, ANA, ME)] }, during(3)).crew
    expect(received[1]?.canDuel).toBe(false)
    // Yesterday's duel does not block today, and a finished challenge allows none.
    expect(toFreeGame({ ...game, duels: [duel('1', 2, 'pending', null)] }, during(3)).crew[1]?.canDuel).toBe(true)
    expect(toFreeGame(game, during(5)).crew[1]?.canDuel).toBe(false)
  })

  it('shows a pending duel as expired once its day ended', () => {
    const { duels } = toFreeGame({ ...game, duels: [duel('1', 1, 'pending', null, ANA, ME)] }, during(2))
    expect(duels[0]).toMatchObject({ status: 'expired', mine: 'received', result: null })
  })
})
