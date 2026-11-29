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
