// Server functions of the game database (T38): free play needs no wallet, the
// phone's session is the login. Every call checks the session itself.
import { createServerFn } from '@tanstack/react-start'
import { getAddressDecoder, type Address } from '@solana/kit'
import { resolveDuels, SERVER_GAMES } from '../games'
import { answerDuel, DuelError, expiresAt, isDuelGame, runningDay, sendDuel } from './duels'
import { checkNew, reportingClosesAt, startOf, type NewFreeChallenge } from './rules'
import { verifySession } from './session'
import {
  addMember,
  challengesOf,
  copyMembers,
  deleteDuel,
  duelsOf,
  getChallenge,
  insertChallenge,
  isMember,
  membersOf,
  reportsOf,
  liveOf,
  setName,
  upsertPlayer,
  type ChallengeRow,
  type Db,
  type DuelRow,
  type MemberRow,
  type ReportRow,
  type LiveRow,
} from './store'


const nowSec = () => Math.floor(Date.now() / 1000)

/** The Worker's game database, imported here so the page's bundle never loads `cloudflare:workers`. */
async function db(): Promise<Db> {
  return (await import('cloudflare:workers')).env.DB
}

async function player(session: unknown): Promise<Address> {
  const id = await verifySession(session, nowSec())
  if (!id) throw new Error('Open unplugd from the app on your phone to play.')
  await upsertPlayer(await db(), id, nowSec())
  return id
}

/** A challenge, its crew and the reported days, as the page maps them (src/lib/db/map.ts). */
export interface DbGame {
  me: string
  challenge: ChallengeRow
  members: MemberRow[]
  reports: ReportRow[]
  /** Screen time so far in the running day, per player (T43). */
  live: LiveRow[]
  /** The crew's duels (T44); empty for someone who only looks at an invite. */
  duels: DuelRow[]
}

/** `withDuels` only for members: an invite's page must not show the crew's duels. */
async function gameOf(challenge: ChallengeRow, me: string, withDuels = false): Promise<DbGame> {
  const database = await db()
  const [members, reports, live, duels] = await Promise.all([
    membersOf(database, challenge.id),
    reportsOf(database, challenge.id),
    liveOf(database, challenge.id),
    withDuels ? duelsOf(database, challenge.id) : [],
  ])
  await resolveDuels(duels, { db: database, challenge, reports, now: nowSec() })
  return { me, challenge, members, reports, live, duels }
}

type WithSession<T = object> = T & { session: string }
/** Only checks the shape that every call needs; each handler checks its own fields. */
function withSession<T>(input: unknown): WithSession<T> {
  if (typeof input !== 'object' || input === null) throw new Error('Bad request.')
  return input as WithSession<T>
}

/** Free play can be joined until the last day ends; days that ended before someone joined do not count (src/lib/db/map.ts). */
const joinableUntil = (c: ChallengeRow) => c.start + c.days * c.day_seconds
/** Reports are taken one more day; after that a challenge is finished. */
const runsUntil = (c: ChallengeRow) => reportingClosesAt(c)

/**
 * The challenge Home shows: the one the player picked (`challengeId`, if they
 * are in it), else the newest running one. A finished one only when picked.
 */
export const getMyGame = createServerFn({ method: 'POST' })
  .validator((input: unknown) => withSession<{ challengeId?: string }>(input))
  .handler(async ({ data }): Promise<DbGame | null> => {
    const id = await player(data.session)
    const all = await challengesOf(await db(), id)
    const picked = all.find((c) => c.id === data.challengeId)
    const current = picked ?? all.find((c) => nowSec() < runsUntil(c))
    return current ? gameOf(current, id, true) : null
  })

/** One row of the switcher. */
export interface ChallengeSummary {
  id: string
  goalLabel: string
  days: number
  daySeconds: number
  start: number
  members: number
}

/** Every free challenge the player is in, newest first (the switcher on Home). */
export const getMyChallenges = createServerFn({ method: 'POST' })
  .validator((input: unknown) => withSession(input))
  .handler(async ({ data }): Promise<ChallengeSummary[]> => {
    const id = await player(data.session)
    return (await challengesOf(await db(), id)).map((c) => ({
      id: c.id,
      goalLabel: c.goal_label,
      days: c.days,
      daySeconds: c.day_seconds,
      start: c.start,
      members: c.member_count,
    }))
  })

/** A random id in the same base58 form as a Solana address; the phone's checks accept a challenge id only in that form. */
function newId(): string {
  return getAddressDecoder().decode(crypto.getRandomValues(new Uint8Array(32)))
}

export const createFreeChallenge = createServerFn({ method: 'POST' })
  .validator((input: unknown) => withSession<NewFreeChallenge & { nextMidnight: number; crewFrom?: string }>(input))
  .handler(async ({ data }) => {
    const id = await player(data.session)
    const goal = checkNew(data)
    // "Play again with this crew": only from a challenge the player is in.
    const crewFrom = data.crewFrom ? await getChallenge(await db(), String(data.crewFrom)) : null
    if (crewFrom && !(await isMember(await db(), crewFrom.id, id))) throw new Error('You are not in that crew.')
    const now = nowSec()
    const challenge: ChallengeRow = {
      id: newId(),
      creator: id,
      goal_label: goal,
      team: data.team ? 1 : 0,
      daily_limit_min: data.dailyLimitMin,
      days: data.days,
      day_seconds: data.daySeconds,
      start: startOf(data.daySeconds, data.nextMidnight, now),
      created_at: now,
    }
    await insertChallenge(await db(), challenge)
    await addMember(await db(), challenge.id, id, now)
    if (crewFrom) await copyMembers(await db(), crewFrom.id, challenge.id, now)
    return { inviteCode: challenge.id }
  })

/** The challenge of an invite code while it can be joined (until its last day ends), else null. */
export const getFreeInvite = createServerFn({ method: 'POST' })
  .validator((input: unknown) => withSession<{ code: string }>(input))
  .handler(async ({ data }): Promise<DbGame | null> => {
    const challenge = await getChallenge(await db(), String(data.code ?? ''))
    if (!challenge || nowSec() >= joinableUntil(challenge)) return null
    const me = (await verifySession(data.session, nowSec())) ?? ''
    return gameOf(challenge, me)
  })

export const joinFreeChallenge = createServerFn({ method: 'POST' })
  .validator((input: unknown) => withSession<{ code: string }>(input))
  .handler(async ({ data }) => {
    const id = await player(data.session)
    const challenge = await getChallenge(await db(), String(data.code ?? ''))
    if (!challenge || nowSec() >= joinableUntil(challenge)) throw new Error('This invite has expired or does not exist.')
    await addMember(await db(), challenge.id, id, nowSec())
    return { ok: true }
  })

/** Characters, as the input counts them (UTF-16 units), so Č or Đ fit the same as C. */
const MAX_NAME_LENGTH = 16

/** The player and the nickname the crew sees (null until set). */
export const getMe = createServerFn({ method: 'POST' })
  .validator((input: unknown) => withSession(input))
  .handler(async ({ data }) => {
    const id = await player(data.session)
    const name = await upsertPlayer(await db(), id, nowSec())
    return { id, name }
  })

export const saveName = createServerFn({ method: 'POST' })
  .validator((input: unknown) => withSession<{ name: string }>(input))
  .handler(async ({ data }) => {
    const id = await player(data.session)
    const name = String(data.name ?? '').trim()
    const length = name.length
    if (length < 1 || length > MAX_NAME_LENGTH) throw new Error(`A nickname is 1 to ${MAX_NAME_LENGTH} characters.`)
    await setName(await db(), id, name)
    return { id, name }
  })

/**
 * Challenges a friend to a game for today; the rules refuse with an error code
 * (src/server/db/duels.ts). `options` are the game's own (the wiki race's language).
 */
export const sendDuelRequest = createServerFn({ method: 'POST' })
  .validator((input: unknown) => withSession<{ challengeId: string; to: string; game: string; options?: unknown }>(input))
  .handler(async ({ data }) => {
    const me = await player(data.session)
    const challenge = await getChallenge(await db(), String(data.challengeId ?? ''))
    if (!challenge || !(await isMember(await db(), challenge.id, me))) throw new DuelError('not-a-member')
    if (!isDuelGame(data.game)) throw new DuelError('bad-game')
    const now = nowSec()
    // Before `prepare`, which may fetch from Wikipedia: a duel that cannot be sent costs nothing.
    if (runningDay(challenge, now) === null) throw new DuelError('not-running')
    const created = await SERVER_GAMES[data.game].prepare(data.options)
    const duel = { id: newId(), from: me, to: String(data.to ?? '') }
    await sendDuel(await db(), { ...duel, challenge, game: data.game, now })
    const deadline = expiresAt(challenge, { day: runningDay(challenge, now)! })
    try {
      await created(await db(), { ...duel, deadline })
    } catch (e) {
      await deleteDuel(await db(), duel.id)
      throw e
    }
    return { ok: true }
  })

/** Only the receiver answers, and only on the day the duel was sent. */
export const answerDuelRequest = createServerFn({ method: 'POST' })
  .validator((input: unknown) => withSession<{ challengeId: string; duelId: string; accept: boolean }>(input))
  .handler(async ({ data }) => {
    const me = await player(data.session)
    const challenge = await getChallenge(await db(), String(data.challengeId ?? ''))
    if (!challenge || !(await isMember(await db(), challenge.id, me))) throw new DuelError('not-a-member')
    await answerDuel(await db(), { duelId: String(data.duelId ?? ''), me, accept: data.accept === true, challenge, now: nowSec() })
    return { ok: true }
  })
