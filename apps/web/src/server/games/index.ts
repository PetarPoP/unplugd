// Server side of every 1v1 duel game (T44, T47). The duel itself (who, which
// day, accept or decline) is the same for all games, in src/server/db/duels.ts;
// a game adds what happens around it here. Adding a game: src/lib/games/README.md.
import type { DuelGame } from '../../lib/games/types'
import { resolveSotDuels } from '../db/duels'
import type { ChallengeRow, Db, DuelRow, ReportRow } from '../db/store'
import { createRace, planRace, resolveWikiDuels } from '../wiki/races'
import { loadArticle } from '../wiki/wikipedia'

export interface NewGameDuel {
  id: string
  from: string
  to: string
  /** Unix seconds the duel's day ends. */
  deadline: number
}

/** Stores a game's own state once its duel row exists. */
export type OnCreated = (db: Db, duel: NewGameDuel) => Promise<void>

/** What a game's resolver can read: the challenge and its reported days. */
export interface ResolveContext {
  db: Db
  challenge: ChallengeRow
  reports: ReportRow[]
  now: number
}

export interface ServerGame {
  /** Checks the sender's options and prepares the game before the duel is stored; throws to refuse. */
  prepare(options: unknown): Promise<OnCreated>
  /** Decides the accepted duels of this game whose result is known (`setDuelResult`); skips other games. */
  resolve(duels: DuelRow[], ctx: ResolveContext): Promise<void>
}

export const SERVER_GAMES: Record<DuelGame, ServerGame> = {
  sot: {
    prepare: async () => async () => {},
    resolve: (duels, { db, reports, challenge, now }) => resolveSotDuels(db, duels, reports, challenge, now),
  },
  wiki: {
    prepare: async (options) => {
      const plan = await planRace(loadArticle, options)
      return (db, duel) => createRace(db, duel, plan)
    },
    resolve: (duels, { db, now }) => resolveWikiDuels(db, duels, now),
  },
}

/** Runs every game's resolver over the crew's duels. */
export async function resolveDuels(duels: DuelRow[], ctx: ResolveContext): Promise<void> {
  for (const game of Object.values(SERVER_GAMES)) await game.resolve(duels, ctx)
}
