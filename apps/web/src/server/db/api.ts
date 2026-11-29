// Server functions of the game database (T38): free play needs no wallet, the
// phone's session is the login. Every call checks the session itself.
import { createServerFn } from '@tanstack/react-start'
import { getAddressDecoder, type Address } from '@solana/kit'
import { MAX_DAYS, MIN_DAY_SECONDS, SECONDS_PER_DAY } from '../../lib/solana/limits'
import { verifySession } from './session'
import {
  addMember,
  challengesOf,
  getChallenge,
  insertChallenge,
  membersOf,
  reportsOf,
  upsertPlayer,
  type ChallengeRow,
  type Db,
  type MemberRow,
  type ReportRow,
} from './store'

const MAX_GOAL_BYTES = 40
/** A short-day challenge starts this soon, so the crew can join before day 1 ends. */
const SHORT_DAY_START_DELAY_S = 60

const nowSec = () => Math.floor(Date.now() / 1000)

/** The Worker's game database, imported here so the page's bundle never loads `cloudflare:workers`. */
async function db(): Promise<Db> {
  return (await import('cloudflare:workers')).env.DB
}
const bytes = (text: string) => new TextEncoder().encode(text).length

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
}

async function gameOf(challenge: ChallengeRow, me: string): Promise<DbGame> {
  const [members, reports] = await Promise.all([membersOf(await db(), challenge.id), reportsOf(await db(), challenge.id)])
  return { me, challenge, members, reports }
}

type WithSession<T = object> = T & { session: string }
/** Only checks the shape that every call needs; each handler checks its own fields. */
function withSession<T>(input: unknown): WithSession<T> {
  if (typeof input !== 'object' || input === null) throw new Error('Bad request.')
  return input as WithSession<T>
}

/** The player's running free challenge (until the extra reporting day ends), or null. A free challenge has nothing to claim, so once over it simply leaves Home. */
export const getMyGame = createServerFn({ method: 'POST' })
  .validator((input: unknown) => withSession(input))
  .handler(async ({ data }): Promise<DbGame | null> => {
    const id = await player(data.session)
    const all = await challengesOf(await db(), id)
    const now = nowSec()
    const current = all.find((c) => now < c.start + (c.days + 1) * c.day_seconds)
    return current ? gameOf(current, id) : null
  })

export interface NewFreeChallenge {
  goalLabel: string
  team: boolean
  dailyLimitMin: number
  days: number
  daySeconds: number
}

const isIntIn = (value: unknown, min: number, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max

/** The same rules as the program's `create_challenge` (T33), so a free challenge plays like a staked one. */
function checkSchedule({ days, daySeconds, dailyLimitMin }: NewFreeChallenge) {
  if (!isIntIn(days, 1, MAX_DAYS)) throw new Error(`A challenge lasts 1 to ${MAX_DAYS} days.`)
  const realDay = daySeconds === SECONDS_PER_DAY
  if (!realDay && (!isIntIn(daySeconds, MIN_DAY_SECONDS, SECONDS_PER_DAY) || daySeconds % 60 !== 0)) throw new Error('Invalid day length.')
  // A short day needs a limit it can go over.
  const maxLimit = realDay ? 1440 : daySeconds / 60 - 1
  if (!isIntIn(dailyLimitMin, 1, maxLimit)) throw new Error('The daily limit must fit in a day.')
}

function checkNew(input: NewFreeChallenge) {
  const goal = String(input.goalLabel ?? '').trim()
  if (bytes(goal) < 1 || bytes(goal) > MAX_GOAL_BYTES) throw new Error(`Name what you are saving for, in up to ${MAX_GOAL_BYTES} characters.`)
  checkSchedule(input)
  return goal
}

/** Day 1 of a real challenge starts at the player's next local midnight (sent by the page), a demo one a minute from now. */
function startOf(daySeconds: number, nextMidnight: number, now: number) {
  if (daySeconds !== SECONDS_PER_DAY) return now + SHORT_DAY_START_DELAY_S
  const valid = Number.isInteger(nextMidnight) && nextMidnight > now && nextMidnight <= now + SECONDS_PER_DAY
  return valid ? nextMidnight : now + SHORT_DAY_START_DELAY_S
}

/** A random id in the same base58 form as a Solana address, so the phone's checks accept it as a challenge. */
function newChallengeId(): string {
  return getAddressDecoder().decode(crypto.getRandomValues(new Uint8Array(32)))
}

export const createFreeChallenge = createServerFn({ method: 'POST' })
  .validator((input: unknown) => withSession<NewFreeChallenge & { nextMidnight: number }>(input))
  .handler(async ({ data }) => {
    const id = await player(data.session)
    const goal = checkNew(data)
    const now = nowSec()
    const challenge: ChallengeRow = {
      id: newChallengeId(),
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
    return { inviteCode: challenge.id }
  })

/** The challenge of an invite code while joining is open (until day 1 ends), else null. */
export const getFreeInvite = createServerFn({ method: 'POST' })
  .validator((input: unknown) => withSession<{ code: string }>(input))
  .handler(async ({ data }): Promise<DbGame | null> => {
    const challenge = await getChallenge(await db(), String(data.code ?? ''))
    if (!challenge || nowSec() >= challenge.start + challenge.day_seconds) return null
    const me = (await verifySession(data.session, nowSec())) ?? ''
    return gameOf(challenge, me)
  })

export const joinFreeChallenge = createServerFn({ method: 'POST' })
  .validator((input: unknown) => withSession<{ code: string }>(input))
  .handler(async ({ data }) => {
    const id = await player(data.session)
    const challenge = await getChallenge(await db(), String(data.code ?? ''))
    if (!challenge || nowSec() >= challenge.start + challenge.day_seconds) throw new Error('This invite has expired or does not exist.')
    await addMember(await db(), challenge.id, id, nowSec())
    return { ok: true }
  })
