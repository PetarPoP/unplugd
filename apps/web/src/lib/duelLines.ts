// Which of my duels Home shows (T44).
import type { Duel } from './data/types'

/**
 * The duels sent to me to answer (`inbox`), and the other duels of mine to show
 * as lines: today's and yesterday's, since a day is decided only after it ends,
 * plus accepted ones still waiting for their result. `today` is 0-based.
 */
export function duelLines(duels: Duel[], today: number): { inbox: Duel[]; lines: Duel[] } {
  const mine = duels.filter((d) => d.mine !== null)
  const inbox = mine.filter((d) => d.mine === 'received' && d.status === 'pending')
  const lines = mine.filter((d) => !inbox.includes(d) && (d.day >= today - 1 || (d.status === 'accepted' && !d.result)))
  return { inbox, lines }
}
