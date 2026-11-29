// Wiki race rows (T47, migrations/0005_wiki_races.sql). Queries only; the rules
// are in src/lib/games/wiki.ts and races.ts.
import type { WikiLang } from '../../lib/games/types'
import type { Race, Runner } from '../../lib/games/wiki'
import type { Db } from '../db/store'

interface RaceRow {
  duel_id: string
  lang: WikiLang
  start_title: string
  target_title: string
  start_at: number | null
  deadline: number
  length_s: number | null
}

interface RunnerRow {
  player_id: string
  ready_at: number | null
  path: string
  finished_at: number | null
  hidden: number
}

export interface StoredRunner extends Runner {
  player: string
  ready: boolean
}

const toRace = (r: RaceRow): Race => ({
  lang: r.lang,
  start: r.start_title,
  target: r.target_title,
  startAt: r.start_at,
  deadline: r.deadline,
  lengthS: r.length_s,
})

const toRunner = (r: RunnerRow): StoredRunner => ({
  player: r.player_id,
  ready: r.ready_at !== null,
  path: JSON.parse(r.path) as string[],
  finishedAt: r.finished_at,
  hidden: r.hidden,
})

/** All rows or none: on a failed write the ones already stored are removed again. */
export async function insertRace(db: Db, duelId: string, race: Race, players: [string, string]): Promise<void> {
  try {
    await db
      .prepare('INSERT INTO wiki_races (duel_id, lang, start_title, target_title, start_at, deadline, length_s) VALUES (?, ?, ?, ?, NULL, ?, ?)')
      .bind(duelId, race.lang, race.start, race.target, race.deadline, race.lengthS)
      .run()
    for (const player of players) {
      await db.prepare('INSERT INTO wiki_runners (duel_id, player_id, path) VALUES (?, ?, ?)').bind(duelId, player, JSON.stringify([race.start])).run()
    }
  } catch (e) {
    await db.prepare('DELETE FROM wiki_runners WHERE duel_id = ?').bind(duelId).run()
    await db.prepare('DELETE FROM wiki_races WHERE duel_id = ?').bind(duelId).run()
    throw e
  }
}

export async function getRace(db: Db, duelId: string): Promise<Race | null> {
  const row = await db.prepare('SELECT * FROM wiki_races WHERE duel_id = ?').bind(duelId).first<RaceRow>()
  return row ? toRace(row) : null
}

export async function runnersOf(db: Db, duelId: string): Promise<StoredRunner[]> {
  const { results } = await db.prepare('SELECT * FROM wiki_runners WHERE duel_id = ?').bind(duelId).all<RunnerRow>()
  return results.map(toRunner)
}

export async function setReady(db: Db, duelId: string, player: string, now: number): Promise<void> {
  await db.prepare('UPDATE wiki_runners SET ready_at = ? WHERE duel_id = ? AND player_id = ? AND ready_at IS NULL').bind(now, duelId, player).run()
}

/** Sets the start and the race's own deadline once; a second call (the other player at the same moment) keeps the first. */
export async function setStart(db: Db, duelId: string, startAt: number, deadline: number): Promise<void> {
  await db.prepare('UPDATE wiki_races SET start_at = ?, deadline = ? WHERE duel_id = ? AND start_at IS NULL').bind(startAt, deadline, duelId).run()
}

/**
 * Moves a runner on, only from the path it had: two clicks at once (two tabs,
 * a replayed request) cannot both land. False when the path changed meanwhile.
 */
export async function moveRunner(db: Db, duelId: string, player: string, before: string[], after: Runner): Promise<boolean> {
  const done = await db
    .prepare('UPDATE wiki_runners SET path = ?, finished_at = ? WHERE duel_id = ? AND player_id = ? AND path = ?')
    .bind(JSON.stringify(after.path), after.finishedAt, duelId, player, JSON.stringify(before))
    .run()
  return (done.meta?.changes ?? 0) > 0
}

export async function nameOf(db: Db, player: string): Promise<string | null> {
  const row = await db.prepare('SELECT name FROM players WHERE id = ?').bind(player).first<{ name: string | null }>()
  return row?.name ?? null
}

export async function countHidden(db: Db, duelId: string, player: string): Promise<void> {
  await db.prepare('UPDATE wiki_runners SET hidden = hidden + 1 WHERE duel_id = ? AND player_id = ? AND finished_at IS NULL').bind(duelId, player).run()
}
