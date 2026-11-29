import { address, type Address } from '@solana/kit'
import { describe, expect, it } from 'vitest'
import type { DayReport } from '../oracle/report'
import { storeFreeReport } from './reports'
import type { ChallengeRow, D1Statement, Db } from './store'

const PHONE: Address = address('9Xraswx9bNSiSNKxz8uwQ4BYMoL5p8ykUZELDxZeqdmQ')
const STRANGER: Address = address('4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU')
const CHALLENGE: Address = address('GeqLVQzBweDhCb63tRWSaHF2Eh1utug5ATFHArWwZ7tS')
const START = 1_800_000_000
const DAY = 600

const challenge: ChallengeRow = {
  id: CHALLENGE, creator: PHONE, goal_label: 'Hvar', team: 1, daily_limit_min: 5, days: 3, day_seconds: DAY, start: START, created_at: START,
}

/** Just the queries storeFreeReport makes: the challenge, membership, and the report insert. */
function fakeDb(members: string[]) {
  const reports = new Map<string, number>()
  const db: Db = {
    prepare(sql: string) {
      let args: unknown[] = []
      const statement: D1Statement = {
        bind: (...values) => ((args = values), statement),
        first: async <T,>() => {
          if (sql.startsWith('SELECT * FROM challenges')) return (args[0] === challenge.id ? challenge : null) as T | null
          if (sql.includes('FROM members')) return (members.includes(String(args[1])) ? { one: 1 } : null) as T | null
          throw new Error(`unexpected query: ${sql}`)
        },
        all: async () => ({ results: [] }),
        run: async () => {
          const key = `${String(args[1])}:${String(args[2])}`
          if (reports.has(key)) return { meta: { changes: 0 } }
          reports.set(key, Number(args[3]))
          return { meta: { changes: 1 } }
        },
      }
      return statement
    },
  }
  return { db, reports }
}

const report = (day: number, device = PHONE): DayReport => ({ user: device, device, challenge: CHALLENGE, day, minutes: 4 })
const afterDay = (day: number) => START + (day + 1) * DAY

describe('storeFreeReport', () => {
  it('stores a finished day once', async () => {
    const { db, reports } = fakeDb([PHONE])
    expect(await storeFreeReport(db, report(0), afterDay(0))).toEqual({ ok: true, stored: true })
    expect(await storeFreeReport(db, report(0), afterDay(0) + 5)).toEqual({ ok: true, stored: false })
    expect(reports.get(`${PHONE}:0`)).toBe(4)
  })

  it('leaves on-chain challenges to the oracle', async () => {
    const { db } = fakeDb([PHONE])
    expect(await storeFreeReport(db, { ...report(0), challenge: STRANGER }, afterDay(0))).toBeNull()
  })

  it('takes reports only from members', async () => {
    const { db } = fakeDb([PHONE])
    expect(await storeFreeReport(db, report(0, STRANGER), afterDay(0))).toEqual({ ok: false, reason: 'rejected', error: 'not-a-participant' })
  })

  it('asks to retry a day that is not over, and closes after the extra day', async () => {
    const { db } = fakeDb([PHONE])
    expect(await storeFreeReport(db, report(1), afterDay(1) - 10)).toEqual({ ok: false, reason: 'later', error: 'DayNotOver', retryAfter: 11 })
    expect(await storeFreeReport(db, report(2), afterDay(3))).toEqual({ ok: false, reason: 'rejected', error: 'ReportingClosed' })
    expect(await storeFreeReport(db, report(3), afterDay(3))).toEqual({ ok: false, reason: 'rejected', error: 'DayOutOfRange' })
  })
})
