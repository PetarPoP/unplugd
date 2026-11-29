import type { Player } from './data'

/** A phone sends its minutes every few minutes while the screen is on (T52); older ones may be behind. */
export const STALE_AFTER_S = 20 * 60

/** Someone else's live minutes that are too old to trust as "now". Mine come from the app and are always fresh. */
export function isStale(p: Pick<Player, 'isMe' | 'liveAt'>, nowSec: number): boolean {
  return !p.isMe && p.liveAt != null && nowSec - p.liveAt > STALE_AFTER_S
}

const group = (p: Player, nowSec: number) => (p.leftTodayMin === null ? 2 : isStale(p, nowSec) ? 1 : 0)

/** Fresh minutes first, then stale ones, then players without minutes; most minutes left first in each. */
export function rankCrew(crew: Player[], nowSec: number): Player[] {
  return [...crew].sort((a, b) => group(a, nowSec) - group(b, nowSec) || (b.leftTodayMin ?? 0) - (a.leftTodayMin ?? 0))
}
