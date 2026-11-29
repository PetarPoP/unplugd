// The 1v1 duel games (T44). Pure data, shared by the server (which decides a
// duel) and the screens (which show it). A new game gets a name in
// `DUEL_GAMES` and a member of `GameResult` here.
// Then register it in src/lib/games/registry.tsx (screens) and
// src/server/games/index.ts (server); see src/lib/games/README.md.
export const DUEL_GAMES = ['sot', 'wiki'] as const
export type DuelGame = (typeof DUEL_GAMES)[number]
/** Who sent the duel ('from') and who got it ('to'). */
export type Side = 'from' | 'to'

/** Wikipedia editions a wiki race can be played in (T47). */
export type WikiLang = 'en' | 'hr'

/** One player's wiki race: the articles from start to where they stopped. */
export interface WikiScore {
  /** Articles visited, start first; ends at the target when `finished`. */
  path: string[]
  /** Seconds from the start to reaching the target; null when they did not get there. */
  seconds: number | null
  /** Times the page was hidden (another tab or app) during the race. */
  hidden: number
}

export type GameResult =
  | { game: 'sot'; winner: Side | 'draw'; from: number; to: number }
  | { game: 'wiki'; winner: Side | 'draw'; lang: WikiLang; start: string; target: string; from: WikiScore; to: WikiScore }
