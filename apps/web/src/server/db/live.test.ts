import { generateKeyPairSigner, type KeyPairSigner } from '@solana/kit'
import { beforeAll, describe, expect, it } from 'vitest'
import { liveMessage } from '../../lib/oracle/messages'
import { handleLiveRequest } from './live'
import type { ChallengeRow, D1Statement, Db } from './store'

const START = 1_800_000_000
const DAY = 600
const CHALLENGE = 'GeqLVQzBweDhCb63tRWSaHF2Eh1utug5ATFHArWwZ7tS'

const challenge: ChallengeRow = {
  id: CHALLENGE, creator: 'x', goal_label: 'Hvar', team: 1, daily_limit_min: 5, days: 3, day_seconds: DAY, start: START, created_at: START,
}

/** Just the queries handleLiveRequest makes: the challenge, membership, and the upsert. */
function fakeDb(members: string[]) {
  const stored: unknown[][] = []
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
          stored.push(args)
          return { meta: { changes: 1 } }
        },
      }
      return statement
    },
  }
  return { db, stored }
}

let phone: KeyPairSigner

beforeAll(async () => {
  phone = await generateKeyPairSigner()
})

async function request(day: number, minutes: number, at: number, signer = phone) {
  const message = new TextEncoder().encode(liveMessage(phone.address, CHALLENGE, day, minutes, at))
  const [signatures] = await signer.signMessages([{ content: message, signatures: {} }])
  const signature = Buffer.from(Object.values(signatures ?? {})[0] ?? new Uint8Array()).toString('base64')
  const body = { device: phone.address, challenge: CHALLENGE, day, minutes, at, signature }
  return new Request('https://x/api/sot/live', { method: 'POST', body: JSON.stringify(body) })
}

const during = (day: number) => START + day * DAY + 120

describe('handleLiveRequest', () => {
  it('stores a member’s minutes for the running day', async () => {
    const { db, stored } = fakeDb([phone.address])
    const response = await handleLiveRequest(await request(1, 3, during(1)), db, during(1) + 5)
    expect(response.status).toBe(200)
    expect(stored).toEqual([[CHALLENGE, phone.address, 1, 3, during(1)]])
  })

  it('refuses minutes signed by another key', async () => {
    const { db, stored } = fakeDb([phone.address])
    const other = await generateKeyPairSigner()
    const response = await handleLiveRequest(await request(1, 3, during(1), other), db, during(1))
    expect(response.status).toBe(401)
    expect(stored).toEqual([])
  })

  it('refuses minutes for a day that is not running at their time', async () => {
    const { db } = fakeDb([phone.address])
    expect((await handleLiveRequest(await request(0, 3, during(1)), db, during(1))).status).toBe(400)
  })

  it('refuses an old measurement and a player outside the crew', async () => {
    const { db } = fakeDb([])
    expect((await handleLiveRequest(await request(1, 3, during(1)), db, during(1) + 3600)).status).toBe(400)
    expect(await (await handleLiveRequest(await request(1, 3, during(1)), db, during(1))).json()).toEqual({ error: 'not-a-participant' })
  })
})
