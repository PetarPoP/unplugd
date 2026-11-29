// A whole challenge's final reports (T45): `done` is what a claim waits for.
import { generateKeyPairSigner, type Address, type KeyPairSigner, type ReadonlyUint8Array } from '@solana/kit'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ChallengeState } from '../../generated'
import { insertChainReport } from '../db/chainReports'
import type { FinalDeps } from './final'
import { finalizeChallenge, finalizeIfOver, MAX_SENDS_PER_RUN } from './finalize'
import { challengeData, DAY_S, fakeChainDb, fakeRpc, NOW_S, poolData } from './test-helpers'

let oracle: KeyPairSigner
let pool: Address
let mint: Address
let creator: Address

const newAddress = async () => (await generateKeyPairSigner()).address
/** A fresh challenge address per test: the runs and cooldowns are remembered per address. */
const freshChallenge = newAddress

beforeAll(async () => {
  oracle = await generateKeyPairSigner()
  pool = await newAddress()
  mint = await newAddress()
  creator = await newAddress()
})

afterEach(() => vi.restoreAllMocks())

const now = () => NOW_S * 1000
/** A 3-day challenge that ended a day ago, unless said otherwise. */
function chain(challenge: Address, opts: { start?: number; state?: ChallengeState; other?: Address; status?: unknown; sent?: unknown[] } = {}) {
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
const players = (users: Address[], reportedDays?: bigint) => async () => users.map((user) => ({ data: { user, reportedDays } }))
async function store(db: ReturnType<typeof fakeChainDb>['db'], challenge: Address, wallets: Address[], days = [0]) {
  for (const wallet of wallets) for (const day of days) await insertChainReport(db, { challenge, wallet, day, minutes: 10, device: wallet, now: NOW_S })
}
const quiet = () => vi.spyOn(console, 'error').mockImplementation(() => {})
const failing = (code: number) => ({ confirmationStatus: 'confirmed', err: { InstructionError: [0, { Custom: code }] } })

describe('finalizeChallenge', () => {
  it('reports every player that sent days, skips the rest, and is done', async () => {
    const challenge = await freshChallenge()
    const [alice, bob, stranger] = [await newAddress(), await newAddress(), await newAddress()]
    const sent: unknown[] = []
    const { db } = fakeChainDb()
    await store(db, challenge, [alice, bob])
    const summary = await finalizeChallenge(db, challenge, deps(chain(challenge, { sent }), { participants: players([alice, stranger, bob]) }))
    expect(summary).toEqual({ reported: 2, skipped: 1, failed: 0, done: true })
    expect(sent).toHaveLength(2)
  })

  it('skips a player whose stored days are already on-chain, without an RPC send', async () => {
    const challenge = await freshChallenge()
    const alice = await newAddress()
    const sent: unknown[] = []
    const { db } = fakeChainDb()
    await store(db, challenge, [alice], [0, 2])
    // Bits 0 and 2 are set on-chain.
    const summary = await finalizeChallenge(db, challenge, deps(chain(challenge, { sent }), { participants: players([alice], 0b101n) }))
    expect(summary).toEqual({ reported: 0, skipped: 1, failed: 0, done: true })
    expect(sent).toHaveLength(0)
  })

  it('stops at its send budget, is not done, and the next run finishes the rest', async () => {
    const challenge = await freshChallenge()
    const wallets = await Promise.all(Array.from({ length: MAX_SENDS_PER_RUN + 2 }, newAddress))
    const sent: unknown[] = []
    const { db } = fakeChainDb()
    await store(db, challenge, wallets)
    const first = await finalizeChallenge(db, challenge, deps(chain(challenge, { sent }), { participants: players(wallets) }))
    expect(first).toEqual({ reported: MAX_SENDS_PER_RUN, skipped: 0, failed: 0, done: false })

    // The chain now has the first ones' day 0.
    const participants = async () => wallets.map((user, i) => ({ data: { user, reportedDays: i < MAX_SENDS_PER_RUN ? 1n : 0n } }))
    const second = await finalizeChallenge(db, challenge, deps(chain(challenge, { sent }), { participants }))
    expect(second).toEqual({ reported: 2, skipped: MAX_SENDS_PER_RUN, failed: 0, done: true })
    expect(sent).toHaveLength(MAX_SENDS_PER_RUN + 2)
  })

  it('is not done after a failure that a retry can fix, and done after one that stays', async () => {
    quiet()
    const challenge = await freshChallenge()
    const alice = await newAddress()
    const { db } = fakeChainDb()
    await store(db, challenge, [alice])
    const unknown = await finalizeChallenge(db, challenge, deps(chain(challenge, { status: failing(3005) }), { participants: players([alice]) }))
    expect(unknown).toEqual({ reported: 0, skipped: 0, failed: 1, done: false })
    const notOracle = await finalizeChallenge(db, challenge, deps(chain(challenge, { status: failing(6012) }), { participants: players([alice]) }))
    expect(notOracle).toEqual({ reported: 0, skipped: 0, failed: 1, done: true })
  })

  it('is not done while our oracle key is not the configured one', async () => {
    quiet()
    const challenge = await freshChallenge()
    const alice = await newAddress()
    const other = await newAddress()
    const { db } = fakeChainDb()
    await store(db, challenge, [alice])
    const summary = await finalizeChallenge(db, challenge, deps(chain(challenge, { other }), { participants: players([alice]), oracleAddress: other }))
    expect(summary).toEqual({ reported: 0, skipped: 0, failed: 1, done: false })
  })

  it('is done for a challenge that is already settled', async () => {
    const challenge = await freshChallenge()
    const alice = await newAddress()
    const { db } = fakeChainDb()
    await store(db, challenge, [alice])
    const summary = await finalizeChallenge(db, challenge, deps(chain(challenge, { state: ChallengeState.Settled }), { participants: players([alice]) }))
    expect(summary).toEqual({ reported: 0, skipped: 1, failed: 0, done: true })
  })

  it('shares one run between concurrent callers, so nothing is sent twice', async () => {
    const challenge = await freshChallenge()
    const alice = await newAddress()
    const sent: unknown[] = []
    const { db } = fakeChainDb()
    await store(db, challenge, [alice])
    const participants = vi.fn(players([alice]))
    const d = deps(chain(challenge, { sent }), { participants })
    const [a, b] = await Promise.all([finalizeChallenge(db, challenge, d), finalizeChallenge(db, challenge, d)])
    expect(a).toBe(b)
    expect(participants).toHaveBeenCalledTimes(1)
    expect(sent).toHaveLength(1)
    // Finished runs are forgotten: a later call runs again.
    await finalizeChallenge(db, challenge, d)
    expect(participants).toHaveBeenCalledTimes(2)
  })
})

describe('finalizeIfOver', () => {
  it('is not done before the last day ends, and does not look at the players', async () => {
    const challenge = await freshChallenge()
    const participants = vi.fn(players([]))
    const early = await finalizeIfOver(fakeChainDb().db, challenge, deps(chain(challenge, { start: NOW_S - DAY_S }), { participants }))
    expect(early).toEqual({ reported: 0, skipped: 0, failed: 0, done: false })
    expect(participants).not.toHaveBeenCalled()
  })

  it('is done for a settled challenge, but not for one the server cannot see', async () => {
    const challenge = await freshChallenge()
    const settled = await finalizeIfOver(fakeChainDb().db, challenge, deps(chain(challenge, { state: ChallengeState.Settled })))
    expect(settled.done).toBe(true)
    const unknown = await finalizeIfOver(fakeChainDb().db, await freshChallenge(), deps(fakeRpc(new Map())))
    // The claimer just read it, so an unseen challenge is a bad read, not "nothing to wait for".
    expect(unknown.done).toBe(false)
  })

  it('answers a repeated Home call from the last run, but a claim always runs', async () => {
    const challenge = await freshChallenge()
    const participants = vi.fn(players([]))
    const d = deps(chain(challenge), { participants })
    const { db } = fakeChainDb()
    const first = await finalizeIfOver(db, challenge, d, { cooldown: true })
    expect(first).toEqual({ reported: 0, skipped: 0, failed: 0, done: false })
    expect(await finalizeIfOver(db, challenge, d, { cooldown: true })).toBe(first)
    expect(participants).toHaveBeenCalledTimes(1)

    await finalizeIfOver(db, challenge, d)
    expect(participants).toHaveBeenCalledTimes(2)
  })
})

describe('finalizeChallenge against a stale read', () => {
  it('is not done when the read sees no players (a claim must not settle on it)', async () => {
    const challenge = await freshChallenge()
    const empty = await finalizeChallenge(fakeChainDb().db, challenge, deps(chain(challenge), { participants: players([]) }))
    expect(empty.done).toBe(false)
  })
})
