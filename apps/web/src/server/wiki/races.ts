// Wiki race (T47), server side: picks the articles, starts both players
// together, checks every click against the links of the article the player is
// on, and decides the duel. The rules themselves are in src/lib/games/wiki.ts.
import type { GameResult, Side, WikiLang } from '../../lib/games/types'
import {
  applyClick,
  clickProblem,
  COUNTDOWN_S,
  deadlineAtStart,
  decideRace,
  isWikiLang,
  isWikiLength,
  stepProblem,
  type ClickError,
  type Race,
} from '../../lib/games/wiki'
import { getDuel, setDuelResult, type Db, type DuelRow } from '../db/store'
import { pickPair } from './pairs'
import { countHidden, getRace, insertRace, moveRunner, runnersOf, setReady, setStart, type StoredRunner } from './store'
import { WikiError, type Article } from './wikipedia'

export type RaceErrorCode = ClickError | 'not-found' | 'not-yours' | 'not-accepted' | 'bad-lang' | 'bad-length' | 'wiki-unavailable'

/** The page maps `code` to a translated message, as for duels. */
export class RaceError extends Error {
  constructor(readonly code: RaceErrorCode) {
    super(code)
  }
}

export type Loader = (lang: WikiLang, title: string) => Promise<Article>

export interface RaceContext {
  db: Db
  load: Loader
  /** When the request came in. */
  now: number
  /** The time now; a click is timed after its Wikipedia fetches, when it is stored. */
  clock: () => number
}

/** Start and target for a new race, as Wikipedia titles them now (after redirects), and how long it runs. */
export interface RacePlan {
  lang: WikiLang
  start: string
  target: string
  lengthS: number
}

async function loadOrFail(load: Loader, lang: WikiLang, title: string): Promise<Article> {
  try {
    return await load(lang, title)
  } catch (e) {
    if (e instanceof WikiError) throw new RaceError('wiki-unavailable')
    throw e
  }
}

/** Runs before the duel is stored, so a duel never exists without its articles. */
export async function planRace(load: Loader, options: unknown, random = Math.random): Promise<RacePlan> {
  const { lang, minutes } = (options ?? {}) as { lang?: unknown; minutes?: unknown }
  if (!isWikiLang(lang)) throw new RaceError('bad-lang')
  if (!isWikiLength(minutes)) throw new RaceError('bad-length')
  const [start, target] = pickPair(lang, random)
  const [a, b] = await Promise.all([loadOrFail(load, lang, start), loadOrFail(load, lang, target)])
  return { lang, start: a.title, target: b.title, lengthS: minutes * 60 }
}

export async function createRace(db: Db, duel: { id: string; from: string; to: string; deadline: number }, plan: RacePlan): Promise<void> {
  await insertRace(db, duel.id, { ...plan, startAt: null, deadline: duel.deadline }, [duel.from, duel.to])
}

/** A race as one player sees it, with both runners. */
export interface RaceState {
  duel: DuelRow
  race: Race
  side: Side
  me: StoredRunner
  them: StoredRunner
}

export async function raceOf(db: Db, duelId: string, player: string): Promise<RaceState> {
  const duel = await getDuel(db, duelId)
  const race = duel?.game === 'wiki' ? await getRace(db, duelId) : null
  if (!duel || !race) throw new RaceError('not-found')
  const side: Side | null = duel.from_player === player ? 'from' : duel.to_player === player ? 'to' : null
  if (!side) throw new RaceError('not-yours')
  const runners = await runnersOf(db, duelId)
  const me = runners.find((r) => r.player === player)
  const them = runners.find((r) => r.player !== player)
  if (!me || !them) throw new RaceError('not-found')
  return { duel, race, side, me, them }
}

async function acceptedRace(db: Db, duelId: string, player: string): Promise<RaceState> {
  const state = await raceOf(db, duelId, player)
  if (state.duel.status !== 'accepted') throw new RaceError('not-accepted')
  return state
}

/** Marks the player ready; once both are, the race starts a few seconds later for both. */
export async function markReady(ctx: RaceContext, duelId: string, player: string): Promise<void> {
  const { race } = await acceptedRace(ctx.db, duelId, player)
  if (ctx.now >= race.deadline) throw new RaceError('over')
  await setReady(ctx.db, duelId, player, ctx.now)
  const runners = await runnersOf(ctx.db, duelId)
  if (runners.length === 2 && runners.every((r) => r.ready)) {
    const startAt = ctx.now + COUNTDOWN_S
    await setStart(ctx.db, duelId, startAt, deadlineAtStart(race, startAt))
  }
}

/** The article the player is on; only once the race started, so nobody reads ahead. */
export async function currentArticle(ctx: RaceContext, duelId: string, player: string): Promise<Article> {
  const { race, me } = await acceptedRace(ctx.db, duelId, player)
  if (race.startAt === null || ctx.now < race.startAt) throw new RaceError('not-started')
  return loadOrFail(ctx.load, race.lang, me.path.at(-1)!)
}

/** Follows one link, checked on the server; returns the article the player lands on. */
export async function followLink(ctx: RaceContext, duelId: string, player: string, click: { from: string; link: string }): Promise<Article> {
  const { duel, race, me } = await acceptedRace(ctx.db, duelId, player)
  if (duel.result !== null) throw new RaceError('over')
  // Problems that need no article come first, so a replay costs no fetch.
  const early = stepProblem(race, me, click.from, ctx.now)
  if (early) throw new RaceError(early)
  const here = await loadOrFail(ctx.load, race.lang, me.path.at(-1)!)
  const problem = clickProblem(race, me, click, new Set(here.links), ctx.now)
  if (problem) throw new RaceError(problem)
  const arrived = await loadOrFail(ctx.load, race.lang, click.link)
  // Timed when stored, not when sent: the duel may have been decided while the
  // fetches ran, and a finish must never land before a decision that missed it.
  const at = ctx.clock()
  if (at >= race.deadline) throw new RaceError('over')
  const moved = await moveRunner(ctx.db, duelId, player, me.path, applyClick(race, me, arrived.title, at))
  if (!moved) throw new RaceError('out-of-step')
  await resolveWikiDuels(ctx.db, [duel], at)
  return arrived
}

/** Counts the page being hidden during the race; shown next to the result. */
export async function noteHidden(ctx: RaceContext, duelId: string, player: string): Promise<void> {
  const { race } = await acceptedRace(ctx.db, duelId, player)
  if (race.startAt === null || ctx.now < race.startAt || ctx.now >= race.deadline) return
  await countHidden(ctx.db, duelId, player)
}

async function decided(db: Db, duel: DuelRow, now: number): Promise<GameResult | null> {
  const race = await getRace(db, duel.id)
  if (!race) return null
  const runners = await runnersOf(db, duel.id)
  const from = runners.find((r) => r.player === duel.from_player)
  const to = runners.find((r) => r.player === duel.to_player)
  return from && to ? decideRace(race, from, to, now) : null
}

/** Decides accepted races whose result is known, and stores it once. Mutates the rows it decides. */
export async function resolveWikiDuels(db: Db, duels: DuelRow[], now: number): Promise<void> {
  for (const duel of duels) {
    if (duel.game !== 'wiki' || duel.status !== 'accepted' || duel.result !== null) continue
    const result = await decided(db, duel, now)
    if (!result) continue
    duel.result = JSON.stringify(result)
    await setDuelResult(db, duel.id, duel.result)
  }
}
