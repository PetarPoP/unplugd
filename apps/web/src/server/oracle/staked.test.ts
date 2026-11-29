// A staked day goes to the database, never straight to the chain (T45).
// A 400 makes the phone drop the day, so only answers that cannot change are final.
import { generateKeyPairSigner, type Address, type ReadonlyUint8Array } from '@solana/kit'
import { beforeAll, describe, expect, it } from 'vitest'
import { ChallengeState, findParticipantPda } from '../../generated'
import { PROGRAM_ADDRESS } from '../../lib/solana/config'
import type { DayReport } from './report'
import { storeStakedReport } from './staked'
import { challengeData, DAY_S, fakeChainDb, fakeRpc, NOW_S } from './test-helpers'

let pool: Address
let wallet: Address
let challenge: Address
let participant: Address
let oracle: Address

const newAddress = async () => (await generateKeyPairSigner()).address

beforeAll(async () => {
  ;[pool, wallet, challenge, oracle] = await Promise.all([newAddress(), newAddress(), newAddress(), newAddress()])
  ;[participant] = await findParticipantPda({ challenge, user: wallet }, { programAddress: PROGRAM_ADDRESS })
})

const now = () => NOW_S * 1000
const report = (day: number, minutes = 30): DayReport => ({ user: wallet, device: wallet, challenge, day, minutes })

function chain(opts: { start?: number; state?: ChallengeState; joined?: boolean; days?: number } = {}) {
  const accounts = new Map<string, ReadonlyUint8Array>([
    [challenge, challengeData({ pool, oracle, start: opts.start ?? NOW_S - 2 * DAY_S, state: opts.state, days: opts.days })],
  ])
  if (opts.joined !== false) accounts.set(participant, new Uint8Array(8))
  return fakeRpc(accounts)
}

describe('storeStakedReport', () => {
  it('stores a finished day in the database, without sending anything', async () => {
    const { db, rows } = fakeChainDb()
    const sent: unknown[] = []
    const rpc = fakeRpc(new Map([[challenge, challengeData({ pool, oracle, start: NOW_S - 2 * DAY_S })], [participant, new Uint8Array(8)]]), { sent })
    const result = await storeStakedReport(db, report(0, 42), { rpc, now })
    expect(result).toEqual({ ok: true, stored: true, lastDayOver: false })
    expect([...rows.values()]).toEqual([{ challenge, wallet, day: 0, minutes: 42, device: wallet, at: NOW_S }])
    expect(sent).toHaveLength(0)
  })

  it('keeps the first report of a day', async () => {
    const { db, rows } = fakeChainDb()
    await storeStakedReport(db, report(0, 42), { rpc: chain(), now })
    const again = await storeStakedReport(db, report(0, 5), { rpc: chain(), now })
    expect(again).toMatchObject({ ok: true, stored: false })
    expect([...rows.values()].map((r) => r.minutes)).toEqual([42])
  })

  it('retries a day that is not over yet, by the chain clock', async () => {
    const { db, rows } = fakeChainDb()
    const result = await storeStakedReport(db, report(1), { rpc: chain({ start: NOW_S - DAY_S - DAY_S / 2 }), now })
    expect(result).toEqual({ ok: false, reason: 'later', error: 'DayNotOver', retryAfter: DAY_S / 2 + 1 })
    expect(rows.size).toBe(0)
  })

  it('rejects a day after the last one, an unknown challenge and a stranger', async () => {
    const { db } = fakeChainDb()
    expect(await storeStakedReport(db, report(3), { rpc: chain({ days: 3 }), now })).toEqual({ ok: false, reason: 'rejected', error: 'DayOutOfRange' })
    expect(await storeStakedReport(db, report(0), { rpc: fakeRpc(new Map()), now })).toEqual({ ok: false, reason: 'rejected', error: 'unknown-challenge' })
    expect(await storeStakedReport(db, report(0), { rpc: chain({ joined: false }), now })).toEqual({ ok: false, reason: 'rejected', error: 'not-a-participant' })
  })

  it('rejects a report for a settled challenge', async () => {
    const { db, rows } = fakeChainDb()
    const result = await storeStakedReport(db, report(0), { rpc: chain({ state: ChallengeState.Settled }), now })
    expect(result).toEqual({ ok: false, reason: 'rejected', error: 'ChallengeSettled' })
    expect(rows.size).toBe(0)
  })

  it('says when the last day is over, so the final report can follow', async () => {
    const { db } = fakeChainDb()
    const result = await storeStakedReport(db, report(2), { rpc: chain({ start: NOW_S - 3 * DAY_S, days: 3 }), now })
    expect(result).toEqual({ ok: true, stored: true, lastDayOver: true })
  })

  it('retries when the chain cannot be read', async () => {
    const { db } = fakeChainDb()
    const rpc = { getAccountInfo: () => ({ send: async () => Promise.reject(new Error('rpc down')) }) } as unknown as ReturnType<typeof fakeRpc>
    expect(await storeStakedReport(db, report(0), { rpc, now })).toMatchObject({ ok: false, reason: 'later' })
  })
})
