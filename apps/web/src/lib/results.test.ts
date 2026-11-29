import { describe, expect, it } from 'vitest'
import type { Player } from './data/types'
import { placesByOver } from './results'

const player = (id: string, daysOver: number, unreportedDays = 0): Player => ({
  id, name: id, accusative: id, initial: id, tone: 'lime', leftTodayMin: null,
  daysOver, lostDays: [], paidToPool: 0n, getsBack: 0n, unreportedDays, stickers: 0, canDuel: false,
})

describe('placesByOver', () => {
  it('puts the fewest days over first and lets ties share a place', () => {
    const places = placesByOver([player('d', 3), player('b', 1), player('a', 0), player('c', 0, 1)])
    expect(places.map(({ player: p, place }) => [p.id, place])).toEqual([
      ['a', 1],
      ['b', 2],
      ['c', 2],
      ['d', 4],
    ])
  })
})
