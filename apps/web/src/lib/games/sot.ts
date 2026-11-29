import type { GameResult } from './types'

/** The screen-time duel: fewer minutes that day wins, equal minutes is a draw. */
export function resolveSot(fromMinutes: number, toMinutes: number): GameResult {
  const winner = fromMinutes === toMinutes ? 'draw' : fromMinutes < toMinutes ? 'from' : 'to'
  return { game: 'sot', winner, from: fromMinutes, to: toMinutes }
}
