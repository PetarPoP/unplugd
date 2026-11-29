import { describe, expect, it } from 'vitest'
import { answerDuel, resolveSotDuels, sendDuel } from './duels'
import { reportingClosesAt } from './rules'
import type { ChallengeRow, D1Statement, Db, DuelRow } from './store'

const START = 1_800_000_000
const DAY = 600
const [A, B, C] = ['A', 'B', 'C']
const challenge: ChallengeRow = { id: 'X', creator: A, goal_label: 'Hvar', team: 1, daily_limit_min: 5, days: 3, day_seconds: DAY, start: START, created_at: START }
const during = (day: number) => START + day * DAY + 30

/** Just the queries the duel rules make, over rows kept in memory. */
function fakeDb(members = [A, B]) {
  const duels: (DuelRow & { pair_key: string })[] = []
  const db: Db = {
    prepare(sql: string) {
      let args: unknown[] = []
      const statement: D1Statement = {
        bind: (...values) => ((args = values), statement),
        first: async <T,>() => {
          if (sql.includes('FROM members')) return (members.includes(String(args[1])) ? { one: 1 } : null) as T | null
          if (sql.startsWith('SELECT * FROM duels')) return (duels.find((d) => d.id === args[0]) ?? null) as T | null
          throw new Error(`unexpected query: ${sql}`)
        },
        all: async () => ({ results: [] }),
        run: async () => {
          if (sql.startsWith('INSERT INTO duels')) {
            const [id, challenge_id, day, from_player, to_player, pair_key, game, created_at] = args as [string, string, number, string, string, string, string, number]
            if (duels.some((d) => d.challenge_id === challenge_id && d.day === day && d.pair_key === pair_key)) return { meta: { changes: 0 } }
            duels.push({ id, challenge_id, day, from_player, to_player, pair_key, game, status: 'pending', result: null, created_at, answered_at: null })
            return { meta: { changes: 1 } }
          }
          if (sql.startsWith('UPDATE duels SET status')) {
            const [status, result, answered_at, id] = args as [DuelRow['status'], string | null, number, string]
            const duel = duels.find((d) => d.id === id && d.status === 'pending')
            if (duel) Object.assign(duel, { status, result, answered_at })
            return { meta: { changes: duel ? 1 : 0 } }
          }
          if (sql.startsWith('UPDATE duels SET result')) {
            const duel = duels.find((d) => d.id === args[1] && d.status === 'accepted' && d.result === null)
            if (duel) duel.result = String(args[0])
            return { meta: { changes: duel ? 1 : 0 } }
          }
          throw new Error(`unexpected statement: ${sql}`)
        },
      }
      return statement
    },
  }
  return { db, duels }
}

const send = (db: Db, from: string, to: string, now: number, id = `${from}${to}${now}`, game: unknown = 'sot') =>
  sendDuel(db, { id, challenge, from, to, game, now })
const code = (p: Promise<unknown>) => p.then(() => 'ok', (e: Error) => e.message)

describe('sendDuel', () => {
  it('allows one duel per pair per day, whoever sent it', async () => {
    const { db } = fakeDb()
    await send(db, A, B, during(0))
    expect(await code(send(db, A, B, during(0) + 5, 'again'))).toBe('already-dueled-today')
    expect(await code(send(db, B, A, during(0) + 9, 'back'))).toBe('already-dueled-today')
    await send(db, B, A, during(1), 'next day')
  })

  it('counts a declined duel as the day’s duel', async () => {
    const { db, duels } = fakeDb()
    await send(db, A, B, during(0), 'd1')
    await answerDuel(db, { duelId: 'd1', me: B, accept: false, challenge, now: during(0) + 1 })
    expect(duels[0]?.status).toBe('declined')
    expect(await code(send(db, B, A, during(0) + 2, 'd2'))).toBe('already-dueled-today')
  })

  it('refuses people outside the crew, yourself, unknown games and times outside the challenge', async () => {
    const { db } = fakeDb()
    expect(await code(send(db, A, C, during(0)))).toBe('not-a-member')
    expect(await code(send(db, C, A, during(0)))).toBe('not-a-member')
    expect(await code(send(db, A, A, during(0)))).toBe('not-a-member')
    expect(await code(send(db, A, B, during(0), 'g', 'bliza'))).toBe('bad-game')
    expect(await code(send(db, A, B, START - 1))).toBe('not-running')
    expect(await code(send(db, A, B, during(3)))).toBe('not-running')
  })
})

describe('answerDuel', () => {
  it('lets only the receiver answer, once, and only on the day it was sent', async () => {
    const { db, duels } = fakeDb()
    await send(db, A, B, during(0), 'd')
    const answer = (me: string, accept: boolean, now: number) => answerDuel(db, { duelId: 'd', me, accept, challenge, now })
    expect(await code(answer(A, true, during(0) + 1))).toBe('not-yours')
    expect(await code(answer(C, true, during(0) + 1))).toBe('not-yours')
    expect(await code(answer(B, true, during(1)))).toBe('expired')
    expect(duels[0]?.status).toBe('pending')
    await answer(B, true, during(0) + 2)
    expect(duels[0]).toMatchObject({ status: 'accepted', result: null, answered_at: during(0) + 2 })
    expect(await code(answer(B, false, during(0) + 3))).toBe('not-pending')
    expect(duels[0]?.status).toBe('accepted')
  })

  it('does not find a duel of another challenge', async () => {
    const { db } = fakeDb()
    await send(db, A, B, during(0), 'd')
    expect(await code(answerDuel(db, { duelId: 'd', me: B, accept: true, challenge: { ...challenge, id: 'Y' }, now: during(0) }))).toBe('not-found')
  })
})

describe('resolveSotDuels', () => {
  const reports = (a?: number, b?: number) => [
    ...(a === undefined ? [] : [{ player_id: A, day: 0, minutes: a }]),
    ...(b === undefined ? [] : [{ player_id: B, day: 0, minutes: b }]),
  ]

  async function accepted() {
    const fake = fakeDb()
    await send(fake.db, A, B, during(0), 'd')
    await answerDuel(fake.db, { duelId: 'd', me: B, accept: true, challenge, now: during(0) + 1 })
    return fake
  }

  it('waits for both day reports, then stores the result once', async () => {
    const { db, duels } = await accepted()
    await resolveSotDuels(db, duels, reports(4), challenge, during(0))
    expect(duels[0]?.result).toBeNull()
    await resolveSotDuels(db, duels, reports(4, 9), challenge, during(0))
    expect(JSON.parse(duels[0]?.result ?? 'null')).toEqual({ game: 'sot', winner: 'from', from: 4, to: 9 })
    // A later, different report (it cannot happen, but the result is never re-decided).
    await resolveSotDuels(db, duels, reports(40, 9), challenge, during(0))
    expect(JSON.parse(duels[0]?.result ?? 'null')).toMatchObject({ from: 4 })
  })

  it('gives the receiver the win with fewer minutes, and a draw on equal minutes', async () => {
    const first = await accepted()
    await resolveSotDuels(first.db, first.duels, reports(9, 4), challenge, during(0))
    expect(JSON.parse(first.duels[0]?.result ?? 'null').winner).toBe('to')
    const second = await accepted()
    await resolveSotDuels(second.db, second.duels, reports(6, 6), challenge, during(0))
    expect(JSON.parse(second.duels[0]?.result ?? 'null').winner).toBe('draw')
  })

  it('counts a report still missing when reporting closes as the whole day, so not reporting loses', async () => {
    const { db, duels } = await accepted()
    // Only when reporting closes for the whole challenge: a late report for day 1 can still arrive before.
    const closed = reportingClosesAt(challenge) + 60
    await resolveSotDuels(db, duels, reports(4), challenge, closed - 1)
    expect(duels[0]?.result).toBeNull()
    await resolveSotDuels(db, duels, reports(4), challenge, closed)
    expect(JSON.parse(duels[0]?.result ?? 'null')).toEqual({ game: 'sot', winner: 'from', from: 4, to: challenge.day_seconds / 60 })
  })

  it('makes it a draw when neither phone reported the day', async () => {
    const { db, duels } = await accepted()
    await resolveSotDuels(db, duels, reports(), challenge, reportingClosesAt(challenge) + 60)
    expect(JSON.parse(duels[0]?.result ?? 'null').winner).toBe('draw')
  })

  it('leaves pending and declined duels alone', async () => {
    const { db, duels } = fakeDb()
    await send(db, A, B, during(0), 'd')
    await resolveSotDuels(db, duels, reports(1, 2), challenge, during(0))
    expect(duels[0]?.result).toBeNull()
  })
})
