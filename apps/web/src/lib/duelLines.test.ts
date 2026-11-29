import { describe, expect, it } from 'vitest'
import type { Duel, Player } from './data/types'
import { duelLines } from './duelLines'

const player = (id: string): Player => ({
  id, name: id, accusative: id, initial: id, tone: 'lime', leftTodayMin: null,
  daysOver: 0, lostDays: [], paidToPool: 0n, getsBack: 0n, unreportedDays: 0, stickers: 0, canDuel: false,
})
const duel = (id: string, day: number, over: Partial<Duel> = {}): Duel => ({
  id, game: 'sot', day, from: player('a'), to: player('b'), status: 'accepted', result: null, mine: 'sent', ...over,
})
const won = { game: 'sot', winner: 'from', from: 3, to: 8 } as const

describe('duelLines', () => {
  it('shows a duel decided the next day, since a day is decided only after it ends', () => {
    const { lines } = duelLines([duel('d', 2, { result: won })], 3)
    expect(lines.map((d) => d.id)).toEqual(['d'])
  })

  it('drops decided duels older than yesterday but keeps undecided ones', () => {
    const { lines } = duelLines([duel('old', 0, { result: won }), duel('waiting', 0)], 3)
    expect(lines.map((d) => d.id)).toEqual(['waiting'])
  })

  it('puts pending duels sent to me in the inbox, and leaves out other players’ duels', () => {
    const { inbox, lines } = duelLines([duel('ask', 3, { status: 'pending', mine: 'received' }), duel('theirs', 3, { mine: null })], 3)
    expect([inbox.map((d) => d.id), lines]).toEqual([['ask'], []])
  })
})
