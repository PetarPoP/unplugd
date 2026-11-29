import { describe, expect, it } from 'vitest'
import { isStale, rankCrew, STALE_AFTER_S } from './crewRank'
import type { Player } from './data'

const NOW = 1_700_000_000
const player = (id: string, leftTodayMin: number | null, liveAt: number | null, isMe = false): Player => ({
  id, name: id, accusative: id, initial: id, tone: 'lime', leftTodayMin, liveAt, isMe,
  daysOver: 0, lostDays: [], paidToPool: 0n, getsBack: 0n, unreportedDays: 0, stickers: 0, canDuel: false,
})

describe('isStale', () => {
  it('marks only someone else’s minutes older than the limit', () => {
    expect(isStale(player('a', 10, NOW - STALE_AFTER_S), NOW)).toBe(false)
    expect(isStale(player('a', 10, NOW - STALE_AFTER_S - 1), NOW)).toBe(true)
    expect(isStale(player('a', 10, NOW - 3600, true), NOW)).toBe(false)
    expect(isStale(player('a', null, null), NOW)).toBe(false)
  })
})

describe('rankCrew', () => {
  it('puts fresh minutes first, then stale ones, then players without minutes', () => {
    const crew = [
      player('none', null, null),
      player('stale', 200, NOW - 3600),
      player('fresh-low', 5, NOW - 60),
      player('me', 90, null, true),
      player('fresh-over', -10, NOW - 60),
    ]
    expect(rankCrew(crew, NOW).map((p) => p.id)).toEqual(['me', 'fresh-low', 'fresh-over', 'stale', 'none'])
  })
})
