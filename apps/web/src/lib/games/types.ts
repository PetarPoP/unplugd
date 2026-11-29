// The 1v1 duel games (T44). Pure data, shared by the server (which decides a
// duel) and the screens (which show it). More games, such as Pop's wiki race,
// are added here: a new name in `DuelGame` and a new member of `GameResult`.
export type DuelGame = 'sot'
/** Who sent the duel ('from') and who got it ('to'). */
export type Side = 'from' | 'to'

export type GameResult = { game: 'sot'; winner: Side | 'draw'; from: number; to: number }
