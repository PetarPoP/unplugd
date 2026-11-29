// The one `report_days` per player (T45): which answers are done, which are final, which are retried.
import { generateKeyPairSigner, type Address, type KeyPairSigner, type ReadonlyUint8Array } from '@solana/kit'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ChallengeState } from '../../generated'
import { insertChainReport } from '../db/chainReports'
import { finalizeChallenge, finalizeIfOver, minutesVector, NO_REPORT, sendFinalReport, type FinalDeps } from './final'
import { challengeData, DAY_S, fakeChainDb, fakeRpc, NOW_S, poolData } from './test-helpers'

let oracle: KeyPairSigner
let pool: Address
let mint: Address
let creator: Address
let challenge: Address
let alice: Address
let bob: Address

const newAddress = async () => (await generateKeyPairSigner()).address

beforeAll(async () => {
  oracle = await generateKeyPairSigner()
  pool = await newAddress()
  mint = await newAddress()
  creator = await newAddress()
  challenge = await newAddress()
  alice = await newAddress()
  bob = await newAddress()
})

afterEach(() => vi.restoreAllMocks())

const now = () => NOW_S * 1000
/** A 3-day challenge that ended a day ago, unless said otherwise. */
function chain(opts: { start?: number; state?: ChallengeState; other?: Address; status?: unknown; sent?: unknown[] } = {}) {
  const accounts = new Map<string, ReadonlyUint8Array>([
    [challenge, challengeData({ pool, oracle: opts.other ?? oracle.address, start: opts.start ?? NOW_S - 4 * DAY_S, state: opts.state })],
    [pool, poolData(creator, mint)],
  ])
  return fakeRpc(accounts, { status: opts.status, sent: opts.sent })
}
const deps = (rpc: ReturnType<typeof chain>, extra: Partial<FinalDeps> = {}): FinalDeps => ({
  rpc,
  signer: oracle,
  oracleAddress: oracle.address,
  now,
  ...extra,
})
const withReports = async (wallet: Address, days: [number, number][]) => {
  const fake = fakeChainDb()
  for (const [day, minutes] of days) await insertChainReport(fake.db, { challenge, wallet, day, minutes, device: wallet, now: NOW_S })
  return fake.db
}

describe('minutesVector', () => {
  it('has one entry per day, 65535 where the phone sent nothing', () => {
    expect(minutesVector(4, [{ day: 2, minutes: 30 }, { day: 0, minutes: 5 }])).toEqual([5, NO_REPORT, 30, NO_REPORT])
    expect(NO_REPORT).toBe(65535)
  })

  it('ignores a day outside the challenge', () => {
    expect(minutesVector(2, [{ day: 5, minutes: 1 }])).toEqual([NO_REPORT, NO_REPORT])
  })
})

describe('sendFinalReport', () => {
  it('sends report_days once for the stored days', async () => {
    const sent: unknown[] = []
    const db = await withReports(alice, [[0, 10], [2, 90]])
    const result = await sendFinalReport(db, challenge, alice, deps(chain({ sent })))
    expect(result).toMatchObject({ ok: true, signature: expect.any(String) })
    expect(sent).toHaveLength(1)
  })

  it('does not send when the phone reported no day at all', async () => {
    const sent: unknown[] = []
    const result = await sendFinalReport(fakeChainDb().db, challenge, alice, deps(chain({ sent })))
    expect(result).toEqual({ ok: true, skipped: 'NothingToReport' })
    expect(sent).toHaveLength(0)
  })

  it('treats NothingToReport from the program as done', async () => {
    const status = { confirmationStatus: 'confirmed', err: { InstructionError: [0, { Custom: 6029 }] } }
    const db = await withReports(alice, [[0, 10]])
    expect(await sendFinalReport(db, challenge, alice, deps(chain({ status })))).toEqual({ ok: true, skipped: 'NothingToReport' })
  })

  it('does nothing for a settled challenge', async () => {
    const db = await withReports(alice, [[0, 10]])
    const result = await sendFinalReport(db, challenge, alice, deps(chain({ state: ChallengeState.Settled })))
    expect(result).toEqual({ ok: true, skipped: 'ChallengeSettled' })
  })

  it('waits for the last day to end', async () => {
    const db = await withReports(alice, [[0, 10]])
    const result = await sendFinalReport(db, challenge, alice, deps(chain({ start: NOW_S - 2 * DAY_S })))
    expect(result).toEqual({ ok: false, reason: 'retry', error: 'DayNotOver' })
  })

  it('stops for good on an error that cannot change, and retries the rest', async () => {
    const db = await withReports(alice, [[0, 10]])
    const final = { confirmationStatus: 'confirmed', err: { InstructionError: [0, { Custom: 6012 }] } }
    expect(await sendFinalReport(db, challenge, alice, deps(chain({ status: final })))).toEqual({ ok: false, reason: 'final', error: 'NotOracle' })
    const unknown = { confirmationStatus: 'confirmed', err: { InstructionError: [0, { Custom: 3005 }] } }
    expect(await sendFinalReport(db, challenge, alice, deps(chain({ status: unknown })))).toMatchObject({ ok: false, reason: 'retry' })
  })

  it('retries a transient RPC failure instead of dropping the days', async () => {
    const db = await withReports(alice, [[0, 10]])
    const rpc = chain()
    ;(rpc as unknown as { sendTransaction: () => unknown }).sendTransaction = () => ({ send: async () => Promise.reject(new Error('429')) })
    expect(await sendFinalReport(db, challenge, alice, deps(rpc))).toEqual({ ok: false, reason: 'retry', error: 'Error: 429' })
  })

  it('never drops days when our key is not the configured oracle', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const db = await withReports(alice, [[0, 10]])
    const other = await newAddress()
    const result = await sendFinalReport(db, challenge, alice, deps(chain({ other }), { oracleAddress: other }))
    expect(result).toEqual({ ok: false, reason: 'retry', error: 'oracle-misconfigured' })
  })
})

describe('finalizeChallenge', () => {
  it('reports every participant that sent days, and skips the rest', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const sent: unknown[] = []
    const fake = fakeChainDb()
    for (const wallet of [alice, bob]) await insertChainReport(fake.db, { challenge, wallet, day: 0, minutes: 10, device: wallet, now: NOW_S })
    const stranger = await newAddress()
    const participants = async () => [alice, stranger, bob].map((user) => ({ data: { user } }))
    const summary = await finalizeChallenge(fake.db, challenge, deps(chain({ sent }), { participants }))
    // alice and bob are sent, the stranger never reported a day.
    expect(summary).toEqual({ reported: 2, skipped: 1, failed: 0 })
    expect(sent).toHaveLength(2)
  })

  it('counts failures', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const db = await withReports(alice, [[0, 10]])
    const status = { confirmationStatus: 'confirmed', err: { InstructionError: [0, { Custom: 3005 }] } }
    const summary = await finalizeChallenge(db, challenge, deps(chain({ status }), { participants: async () => [{ data: { user: alice } }] }))
    expect(summary).toEqual({ reported: 0, skipped: 0, failed: 1 })
  })
})

describe('finalizeIfOver', () => {
  it('does nothing before the last day ends, and asks only once a minute', async () => {
    const participants = vi.fn(async () => [])
    const early = await finalizeIfOver(fakeChainDb().db, challenge, deps(chain({ start: NOW_S - DAY_S }), { participants }))
    expect(early).toBeNull()
    expect(participants).not.toHaveBeenCalled()

    const first = await finalizeIfOver(fakeChainDb().db, challenge, deps(chain(), { participants }))
    expect(first).toEqual({ reported: 0, skipped: 0, failed: 0 })
    expect(await finalizeIfOver(fakeChainDb().db, challenge, deps(chain(), { participants }))).toBeNull()
    expect(participants).toHaveBeenCalledTimes(1)
  })
})
