// Server functions of the wiki race (T47). Each one checks the phone's session
// and that the player is in the duel; the rules are in races.ts.
import { createServerFn } from '@tanstack/react-start'
import type { GameResult, Side, WikiLang } from '../../lib/games/types'
import { clicksOf } from '../../lib/games/wiki'
import { verifySession } from '../db/session'
import { upsertPlayer, type Db, type DuelRow } from '../db/store'
import { currentArticle, followLink, markReady, noteHidden, raceOf, resolveWikiDuels, type RaceContext } from './races'
import { nameOf } from './store'
import { loadArticle, type Article } from './wikipedia'

const nowSec = () => Math.floor(Date.now() / 1000)

// As in src/server/db/api.ts: kept inside this file, so the page's bundle drops them with the handlers.
async function db(): Promise<Db> {
  return (await import('cloudflare:workers')).env.DB
}

async function player(session: unknown): Promise<string> {
  const id = await verifySession(session, nowSec())
  if (!id) throw new Error('Open unplugd from the app on your phone to play.')
  await upsertPlayer(await db(), id, nowSec())
  return id
}

type WithSession<T> = T & { session: string }
function withSession<T>(input: unknown): WithSession<T> {
  if (typeof input !== 'object' || input === null) throw new Error('Bad request.')
  return input as WithSession<T>
}

/** One race as the page shows it. The opponent's path stays hidden until the result. */
export interface WikiRaceView {
  duelId: string
  side: Side
  status: DuelRow['status']
  opponent: { id: string; name: string | null }
  lang: WikiLang
  start: string
  target: string
  startAt: number | null
  deadline: number
  /** Seconds the race runs once started; null for a race that runs to the end of the day. */
  lengthS: number | null
  /** The server's clock, so the countdown and the timer match on both phones. */
  now: number
  me: { ready: boolean; path: string[]; finishedAt: number | null; hidden: number }
  them: { ready: boolean; clicks: number; finished: boolean }
  result: GameResult | null
}

async function context(): Promise<RaceContext> {
  return { db: await db(), load: loadArticle, now: nowSec(), clock: nowSec }
}

type RaceInput = { duelId: string }
const duelIdOf = (data: RaceInput) => String(data.duelId ?? '')

export const getWikiRace = createServerFn({ method: 'POST' })
  .validator((input: unknown) => withSession<RaceInput>(input))
  .handler(async ({ data }): Promise<WikiRaceView> => {
    const me = await player(data.session)
    const ctx = await context()
    const { duel, race, side, me: mine, them } = await raceOf(ctx.db, duelIdOf(data), me)
    // Sets `duel.result` when the race was decided since the last call.
    await resolveWikiDuels(ctx.db, [duel], ctx.now)
    return {
      duelId: duel.id,
      side,
      status: duel.status,
      opponent: { id: them.player, name: await nameOf(ctx.db, them.player) },
      lang: race.lang,
      start: race.start,
      target: race.target,
      startAt: race.startAt,
      deadline: race.deadline,
      lengthS: race.lengthS,
      now: ctx.now,
      me: { ready: mine.ready, path: mine.path, finishedAt: mine.finishedAt, hidden: mine.hidden },
      them: { ready: them.ready, clicks: clicksOf(them), finished: them.finishedAt !== null },
      result: duel.result ? (JSON.parse(duel.result) as GameResult) : null,
    }
  })

export const readyWikiRace = createServerFn({ method: 'POST' })
  .validator((input: unknown) => withSession<RaceInput>(input))
  .handler(async ({ data }) => {
    const me = await player(data.session)
    await markReady(await context(), duelIdOf(data), me)
    return { ok: true }
  })

export const getWikiArticle = createServerFn({ method: 'POST' })
  .validator((input: unknown) => withSession<RaceInput>(input))
  .handler(async ({ data }): Promise<Article> => {
    const me = await player(data.session)
    return currentArticle(await context(), duelIdOf(data), me)
  })

export const clickWikiLink = createServerFn({ method: 'POST' })
  .validator((input: unknown) => withSession<RaceInput & { from: string; link: string }>(input))
  .handler(async ({ data }): Promise<Article> => {
    const me = await player(data.session)
    return followLink(await context(), duelIdOf(data), me, { from: String(data.from ?? ''), link: String(data.link ?? '') })
  })

export const reportWikiHidden = createServerFn({ method: 'POST' })
  .validator((input: unknown) => withSession<RaceInput>(input))
  .handler(async ({ data }) => {
    const me = await player(data.session)
    await noteHidden(await context(), duelIdOf(data), me)
    return { ok: true }
  })
