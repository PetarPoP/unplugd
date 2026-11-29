// The order of a finished challenge's results (T46).
import type { Player } from './data/types'

/** Days over the limit, counting days never reported, as the claim does. */
export const daysOverAtEnd = (p: Player) => p.daysOver + p.unreportedDays

/** Fewest days over first; ties share a place (1, 2, 2, 4). */
export function placesByOver(players: Player[]): { player: Player; place: number }[] {
  const sorted = [...players].sort((a, b) => daysOverAtEnd(a) - daysOverAtEnd(b))
  return sorted.map((player) => ({
    player,
    place: 1 + sorted.filter((q) => daysOverAtEnd(q) < daysOverAtEnd(player)).length,
  }))
}
