import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import { SETTLE_SLACK_S } from '../../lib/games/wiki'
import type { D1Statement, Db } from '../db/store'
import { createRace, currentArticle, followLink, markReady, noteHidden, planRace, raceOf, resolveWikiDuels, type Loader, type RaceContext } from './races'
import { WikiError, type Article } from './wikipedia'

const MIGRATIONS = join(__dirname, '../../../migrations')
const T0 = 1_800_000_000
/** The end of the duel's day. */
const DEADLINE = T0 + 3600
/** The race in `setup` lasts 10 minutes once it starts. */
const LENGTH_S = 600
const [A, B, C] = ['A', 'B', 'C']

/** The real schema in an in-memory SQLite, behind the same small interface as D1. */
function sqliteDb(): Db {
  const sqlite = new DatabaseSync(':memory:')
  for (const file of readdirSync(MIGRATIONS).sort()) sqlite.exec(readFileSync(join(MIGRATIONS, file), 'utf8'))
  return {
    prepare(sql) {
      let args: (string | number | null)[] = []
      const statement: D1Statement = {
        bind: (...values) => ((args = values as typeof args), statement),
        first: async <T,>() => (sqlite.prepare(sql).get(...args) ?? null) as T | null,
        all: async <T,>() => ({ results: sqlite.prepare(sql).all(...args) as T[] }),
        run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...args).changes) } }),
      }
      return statement
    },
  }
}

/** A tiny Wikipedia: Hvar → Croatia → Nikola Tesla, and "Tesla" redirects to him. */
const PAGES: Record<string, string[]> = {
  Hvar: ['Croatia', 'Adriatic Sea'],
  Croatia: ['Nikola Tesla', 'Hvar'],
  'Adriatic Sea': ['Croatia', 'Tesla'],
  'Nikola Tesla': ['Croatia'],
}
const REDIRECTS: Record<string, string> = { Tesla: 'Nikola Tesla' }
const load: Loader = async (_lang, raw) => {
  const title = REDIRECTS[raw] ?? raw
  const links = PAGES[title]
  if (!links) throw new WikiError('missing')
  return { title, html: `<p>${title}</p>`, links } satisfies Article
}

async function setup(status: 'pending' | 'accepted' = 'accepted') {
  const db = sqliteDb()
  for (const id of [A, B, C]) await db.prepare('INSERT INTO players (id, created_at) VALUES (?, ?)').bind(id, T0).run()
  await db
    .prepare('INSERT INTO challenges (id, creator, goal_label, team, daily_limit_min, days, day_seconds, start, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind('X', A, 'Hvar', 1, 60, 3, 86_400, T0, T0)
    .run()
  await db
    .prepare('INSERT INTO duels (id, challenge_id, day, from_player, to_player, pair_key, game, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind('D', 'X', 0, A, B, 'A:B', 'wiki', status, T0)
    .run()
  await createRace(db, { id: 'D', from: A, to: B, deadline: DEADLINE }, { lang: 'en', start: 'Hvar', target: 'Nikola Tesla', lengthS: LENGTH_S })
  const at = (now: number): RaceContext => ({ db, load, now, clock: () => now })
  return { db, at }
}

/** Both players ready at T0, so the race starts at T0 + 5. */
async function started() {
  const s = await setup()
  await markReady(s.at(T0), 'D', A)
  await markReady(s.at(T0), 'D', B)
  return s
}
const START = T0 + 5
const code = (p: Promise<unknown>) => p.then(() => 'ok', (e: Error) => e.message)

describe('planRace', () => {
  it('takes en or hr only, and stores the titles as Wikipedia has them', async () => {
    expect(await code(planRace(load, { lang: 'de', minutes: 5 }))).toBe('bad-lang')
    // The first pair is Hvar → Nikola Tesla; a renamed article keeps its new title.
    const renamed: Loader = async (lang, title) => ({ ...(await load(lang, title)), title: `${title} (moved)` })
    expect(await planRace(renamed, { lang: 'en', minutes: 5 }, () => 0)).toEqual({ lang: 'en', start: 'Hvar (moved)', target: 'Nikola Tesla (moved)', lengthS: 300 })
  })

  it('takes only the offered lengths, up to 10 minutes', async () => {
    for (const minutes of [undefined, 0, 4, 11, 60, '5']) expect(await code(planRace(load, { lang: 'en', minutes }))).toBe('bad-length')
    expect((await planRace(load, { lang: 'en', minutes: 10 }, () => 0)).lengthS).toBe(600)
  })

  it('refuses the duel when Wikipedia cannot be reached', async () => {
    const down: Loader = async () => {
      throw new WikiError('unavailable')
    }
    expect(await code(planRace(down, { lang: 'hr', minutes: 3 }))).toBe('wiki-unavailable')
  })
})

describe('createRace', () => {
  it('stores nothing when one of its rows cannot be written', async () => {
    const { db } = await setup()
    // The second runner row clashes with the first, after the race row is written.
    expect(await code(createRace(db, { id: 'E', from: A, to: A, deadline: DEADLINE }, { lang: 'en', start: 'Hvar', target: 'Moon', lengthS: LENGTH_S }))).not.toBe('ok')
    expect(await db.prepare("SELECT count(*) AS n FROM wiki_races WHERE duel_id = 'E'").first()).toEqual({ n: 0 })
    expect(await db.prepare("SELECT count(*) AS n FROM wiki_runners WHERE duel_id = 'E'").first()).toEqual({ n: 0 })
  })
})

describe('start', () => {
  it('starts a few seconds after both are ready, the same moment for both', async () => {
    const { db, at } = await setup()
    await markReady(at(T0), 'D', A)
    expect((await raceOf(db, 'D', A)).race.startAt).toBeNull()
    await markReady(at(T0 + 2), 'D', B)
    await markReady(at(T0 + 3), 'D', A)
    expect((await raceOf(db, 'D', B)).race.startAt).toBe(T0 + 2 + 5)
  })

  it('runs for its length from the start, then takes no more clicks and decides', async () => {
    const { db, at } = await started()
    expect((await raceOf(db, 'D', A)).race.deadline).toBe(START + LENGTH_S)
    await followLink(at(START + 1), 'D', A, { from: 'Hvar', link: 'Croatia' })
    expect(await code(followLink(at(START + LENGTH_S), 'D', A, { from: 'Croatia', link: 'Nikola Tesla' }))).toBe('over')
    const { duel } = await raceOf(db, 'D', A)
    await resolveWikiDuels(db, [duel], START + LENGTH_S + SETTLE_SLACK_S)
    expect(JSON.parse(duel.result!)).toMatchObject({ winner: 'draw' })
  })

  it("never runs past the end of the duel's day", async () => {
    const { db, at } = await setup()
    await markReady(at(DEADLINE - 60), 'D', A)
    await markReady(at(DEADLINE - 60), 'D', B)
    expect((await raceOf(db, 'D', A)).race.deadline).toBe(DEADLINE)
  })

  it('shows no article before the start', async () => {
    const { at } = await started()
    expect(await code(currentArticle(at(START - 1), 'D', A))).toBe('not-started')
    expect((await currentArticle(at(START), 'D', A)).title).toBe('Hvar')
  })

  it('is only for the two players, once the duel is accepted', async () => {
    expect(await code(markReady((await setup()).at(T0), 'D', C))).toBe('not-yours')
    expect(await code(markReady((await setup('pending')).at(T0), 'D', A))).toBe('not-accepted')
  })
})

describe('followLink', () => {
  it('records a valid path, following redirects, up to the target', async () => {
    const { db, at } = await started()
    expect(await code(followLink(at(START - 1), 'D', A, { from: 'Hvar', link: 'Croatia' }))).toBe('not-started')
    await followLink(at(START + 3), 'D', A, { from: 'Hvar', link: 'Adriatic Sea' })
    const arrived = await followLink(at(START + 9), 'D', A, { from: 'Adriatic Sea', link: 'Tesla' })
    expect(arrived.title).toBe('Nikola Tesla')
    const { me } = await raceOf(db, 'D', A)
    expect(me).toMatchObject({ path: ['Hvar', 'Adriatic Sea', 'Nikola Tesla'], finishedAt: START + 9 })
  })

  it('refuses a link that is not on the article', async () => {
    const { at } = await started()
    expect(await code(followLink(at(START + 1), 'D', A, { from: 'Hvar', link: 'Nikola Tesla' }))).toBe('not-a-link')
  })

  it('refuses a click from an article the player is not on (wrong start)', async () => {
    const { at } = await started()
    expect(await code(followLink(at(START + 1), 'D', A, { from: 'Croatia', link: 'Nikola Tesla' }))).toBe('out-of-step')
  })

  it('takes a replayed click once, also when both arrive together', async () => {
    const { db, at } = await started()
    const click = { from: 'Hvar', link: 'Croatia' }
    const both = await Promise.all([code(followLink(at(START + 1), 'D', A, click)), code(followLink(at(START + 1), 'D', A, click))])
    expect(both.sort()).toEqual(['ok', 'out-of-step'])
    expect(await code(followLink(at(START + 2), 'D', A, click))).toBe('out-of-step')
    expect((await raceOf(db, 'D', A)).me.path).toEqual(['Hvar', 'Croatia'])
  })

  it('refuses clicks after the deadline', async () => {
    const { at } = await started()
    expect(await code(followLink(at(DEADLINE), 'D', A, { from: 'Hvar', link: 'Croatia' }))).toBe('over')
  })
})

describe('finish', () => {
  it('decides the duel a few seconds after the first one there has their second, and stops the race', async () => {
    const { db, at } = await started()
    await followLink(at(START + 4), 'D', B, { from: 'Hvar', link: 'Croatia' })
    await followLink(at(START + 10), 'D', A, { from: 'Hvar', link: 'Croatia' })
    await followLink(at(START + 20), 'D', A, { from: 'Croatia', link: 'Nikola Tesla' })
    // B could still tie within the same second.
    expect((await raceOf(db, 'D', A)).duel.result).toBeNull()
    const { duel } = await raceOf(db, 'D', A)
    await resolveWikiDuels(db, [duel], START + 20 + SETTLE_SLACK_S)
    expect(duel.result).toBeNull()
    await resolveWikiDuels(db, [duel], START + 21 + SETTLE_SLACK_S)
    const result = JSON.parse((await raceOf(db, 'D', A)).duel.result!)
    expect(result).toMatchObject({ game: 'wiki', winner: 'from', from: { seconds: 20, path: ['Hvar', 'Croatia', 'Nikola Tesla'] }, to: { seconds: null } })
    expect(await code(followLink(at(START + 22 + SETTLE_SLACK_S), 'D', B, { from: 'Croatia', link: 'Nikola Tesla' }))).toBe('over')
  })

  it('still counts a finish from the same second that is stored after the next poll', async () => {
    const { db, at } = await started()
    await followLink(at(START + 1), 'D', A, { from: 'Hvar', link: 'Croatia' })
    await followLink(at(START + 1), 'D', B, { from: 'Hvar', link: 'Croatia' })
    await followLink(at(START + 20), 'D', A, { from: 'Croatia', link: 'Nikola Tesla' })
    const { duel } = await raceOf(db, 'D', A)
    // B's finish is timed at +20 but written only after a poll at +21.
    await resolveWikiDuels(db, [duel], START + 21)
    await followLink(at(START + 20), 'D', B, { from: 'Croatia', link: 'Nikola Tesla' })
    expect(JSON.parse((await raceOf(db, 'D', A)).duel.result!)).toMatchObject({ winner: 'draw', from: { seconds: 20 }, to: { seconds: 20 } })
  })

  it('times a click when it is stored, so a slow fetch cannot finish before a decision that missed it', async () => {
    const { db, at } = await started()
    await followLink(at(START + 1), 'D', A, { from: 'Hvar', link: 'Croatia' })
    await followLink(at(START + 1), 'D', B, { from: 'Hvar', link: 'Croatia' })
    // B clicks the target at +19, but Wikipedia answers only after A (there at +20) has been decided.
    const late = START + 22 + SETTLE_SLACK_S
    let now = START + 19
    const slow = followLink({ db, load: async (l, t) => ((now = late), load(l, t)), now, clock: () => now }, 'D', B, { from: 'Croatia', link: 'Nikola Tesla' })
    await followLink(at(START + 20), 'D', A, { from: 'Croatia', link: 'Nikola Tesla' })
    const { duel } = await raceOf(db, 'D', A)
    await resolveWikiDuels(db, [duel], START + 21 + SETTLE_SLACK_S)
    await slow
    const result = JSON.parse((await raceOf(db, 'D', A)).duel.result!)
    expect(result).toMatchObject({ winner: 'from', from: { seconds: 20 } })
    expect((await raceOf(db, 'D', B)).me.finishedAt).toBe(late)
  })

  it('is a draw when nobody gets there by the deadline, also when the race never started', async () => {
    const { db } = await setup()
    const { duel } = await raceOf(db, 'D', A)
    await resolveWikiDuels(db, [duel], DEADLINE + SETTLE_SLACK_S - 1)
    expect(duel.result).toBeNull()
    await resolveWikiDuels(db, [duel], DEADLINE + SETTLE_SLACK_S)
    expect(JSON.parse(duel.result!)).toMatchObject({ winner: 'draw' })
  })

  it('counts a hidden page only during the race', async () => {
    const { db, at } = await started()
    await noteHidden(at(START - 1), 'D', A)
    await noteHidden(at(START + 1), 'D', A)
    await noteHidden(at(START + 2), 'D', A)
    expect((await raceOf(db, 'D', A)).me.hidden).toBe(2)
  })
})
