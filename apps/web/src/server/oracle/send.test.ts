// Which failures of report_day are final (400 to the phone) and which are
// ours to retry (503): a 400 makes the phone drop the day, and a dropped day
// counts as over the limit, so only answers that can never change are final.
import {
  address,
  generateKeyPairSigner,
  getBase64Decoder,
  SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM,
  SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR,
  SolanaError,
  type Address,
  type KeyPairSigner,
  type ReadonlyUint8Array,
} from '@solana/kit'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ChallengeState, getChallengeEncoder, getPoolEncoder, Mode } from '../../generated'
import { PROGRAM_ADDRESS } from '../../lib/solana/config'
import { programErrorName, sendReportDay, type SendDeps } from './send'

const custom = (code: number) => new SolanaError(SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM, { code, index: 0 })

describe('programErrorName', () => {
  it('names the program errors from the IDL', () => {
    expect(programErrorName(custom(6014))).toBe('DayAlreadyReported')
    expect(programErrorName(custom(6012))).toBe('NotOracle')
  })

  it('finds the program error inside the causes of a send failure', () => {
    expect(programErrorName(new Error('send failed', { cause: custom(6017) }))).toBe('ChallengeSettled')
  })

  it('treats a missing Participant as a user who never joined', () => {
    expect(programErrorName(custom(3012))).toBe('not-a-participant')
  })

  it('returns null for network and RPC failures', () => {
    const http = new SolanaError(SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR, { headers: new Headers(), message: '429', statusCode: 429 })
    expect(programErrorName(http)).toBeNull()
    expect(programErrorName(new Error('fetch failed'))).toBeNull()
  })
})

const NOW_S = 1_800_000_000
const DAY_S = 86_400
let oracle: KeyPairSigner
let pool: Address
let mint: Address
let user: Address
let challengeAddress: Address

const newAddress = async () => (await generateKeyPairSigner()).address

beforeAll(async () => {
  oracle = await generateKeyPairSigner()
  pool = await newAddress()
  mint = await newAddress()
  user = await newAddress()
  challengeAddress = await newAddress()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const b64 = (bytes: ReadonlyUint8Array) => getBase64Decoder().decode(bytes)

function challengeData(start: number, challengeOracle: Address, daySeconds = DAY_S) {
  return getChallengeEncoder().encode({
    pool, challengeId: 1, mode: Mode.Sot, dailyLimitMin: 60, stake: 1_000_000, days: 3, start,
    oracle: challengeOracle, state: ChallengeState.Active, participants: 1, totalStaked: 1_000_000, bump: 255, vaultBump: 255,
    daySeconds,
  })
}

function poolData() {
  return getPoolEncoder().encode({
    creator: user, poolId: 1, mint, name: 'Hvar', goal: 1, collected: 0, paidOut: 0, payoutCount: 0, members: [user], bump: 255, vaultBump: 255,
  })
}

interface FakeChain {
  challenge?: ReadonlyUint8Array | null
  owner?: Address
  status?: unknown
}

/** An RPC that answers just the calls sendReportDay makes. */
function fakeRpc({ challenge, owner = PROGRAM_ADDRESS, status }: FakeChain) {
  const accounts = new Map<string, ReadonlyUint8Array | null | undefined>([
    [challengeAddress, challenge],
    [pool, poolData()],
  ])
  const reply = (value: unknown) => ({ send: async () => value })
  return {
    getAccountInfo: (account: Address) => {
      const data = accounts.get(account)
      return reply({
        context: { slot: 1n },
        value: data ? { data: [b64(data), 'base64'], executable: false, lamports: 1n, owner, space: BigInt(data.length), rentEpoch: 0n } : null,
      })
    },
    getLatestBlockhash: () => reply({ value: { blockhash: '11111111111111111111111111111111', lastValidBlockHeight: 100n } }),
    sendTransaction: () => reply('sig'),
    getSignatureStatuses: () => reply({ value: [status] }),
  } as unknown as SendDeps['rpc']
}

const report = (day: number) => ({ user, device: user, challenge: challengeAddress, day, minutes: 30 })
const now = () => NOW_S * 1000
const finishedDay = (start: number) => ({ start, day: Math.floor((NOW_S - start) / DAY_S) - 1 })

describe('sendReportDay', () => {
  it('answers with the signature once report_day is confirmed', async () => {
    const { start, day } = finishedDay(NOW_S - 2 * DAY_S)
    const rpc = fakeRpc({ challenge: challengeData(start, oracle.address), status: { confirmationStatus: 'confirmed', err: null } })
    const result = await sendReportDay(report(day), { rpc, signer: oracle, oracleAddress: oracle.address, now })
    expect(result).toMatchObject({ ok: true })
  })

  it('rejects an unknown challenge or an account of another program', async () => {
    const missing = await sendReportDay(report(0), { rpc: fakeRpc({ challenge: null }), signer: oracle, now })
    expect(missing).toEqual({ ok: false, reason: 'rejected', error: 'unknown-challenge' })
    const foreign = fakeRpc({ challenge: challengeData(NOW_S - 2 * DAY_S, oracle.address), owner: address('11111111111111111111111111111111') })
    expect(await sendReportDay(report(0), { rpc: foreign, signer: oracle, now })).toEqual({ ok: false, reason: 'rejected', error: 'unknown-challenge' })
  })

  it('retries a day that is not over yet instead of dropping it', async () => {
    const rpc = fakeRpc({ challenge: challengeData(NOW_S - DAY_S / 2, oracle.address) })
    const result = await sendReportDay(report(0), { rpc, signer: oracle, oracleAddress: oracle.address, now })
    expect(result).toEqual({ ok: false, reason: 'unavailable', error: 'DayNotOver', retryAfter: DAY_S / 2 + 1 })
  })

  it("uses the challenge's own day length", async () => {
    const short = 300
    const rpc = fakeRpc({ challenge: challengeData(NOW_S - short - 100, oracle.address, short) })
    expect(await sendReportDay(report(1), { rpc, signer: oracle, oracleAddress: oracle.address, now })).toEqual({
      ok: false,
      reason: 'unavailable',
      error: 'DayNotOver',
      retryAfter: 201,
    })
  })

  it('rejects a challenge that names another oracle', async () => {
    const other = (await generateKeyPairSigner()).address
    const rpc = fakeRpc({ challenge: challengeData(NOW_S - 2 * DAY_S, other) })
    const result = await sendReportDay(report(0), { rpc, signer: oracle, oracleAddress: oracle.address, now })
    expect(result).toEqual({ ok: false, reason: 'rejected', error: 'NotOracle' })
  })

  it('never drops days when our own key is not the configured oracle', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const configured = (await generateKeyPairSigner()).address
    const rpc = fakeRpc({ challenge: challengeData(NOW_S - 2 * DAY_S, configured) })
    const result = await sendReportDay(report(0), { rpc, signer: oracle, oracleAddress: configured, now })
    expect(result).toEqual({ ok: false, reason: 'unavailable', error: 'oracle-misconfigured' })
  })

  it('retries an error that is not known to be final, e.g. after a program upgrade', async () => {
    const { start, day } = finishedDay(NOW_S - 2 * DAY_S)
    const status = { confirmationStatus: 'confirmed', err: { InstructionError: [0, { Custom: 3005 }] } }
    const rpc = fakeRpc({ challenge: challengeData(start, oracle.address), status })
    const result = await sendReportDay(report(day), { rpc, signer: oracle, oracleAddress: oracle.address, now })
    expect(result).toMatchObject({ ok: false, reason: 'unavailable' })
  })

  it('names a program error that comes back after sending', async () => {
    const { start, day } = finishedDay(NOW_S - 2 * DAY_S)
    const status = { confirmationStatus: 'confirmed', err: { InstructionError: [0, { Custom: 6014 }] } }
    const rpc = fakeRpc({ challenge: challengeData(start, oracle.address), status })
    const result = await sendReportDay(report(day), { rpc, signer: oracle, oracleAddress: oracle.address, now })
    expect(result).toEqual({ ok: false, reason: 'rejected', error: 'DayAlreadyReported' })
  })

  it('retries when the transaction is not confirmed in time', async () => {
    vi.useFakeTimers()
    const { start, day } = finishedDay(NOW_S - 2 * DAY_S)
    const rpc = fakeRpc({ challenge: challengeData(start, oracle.address), status: null })
    let settled = false
    const pending = sendReportDay(report(day), { rpc, signer: oracle, oracleAddress: oracle.address, now }).finally(() => {
      settled = true
    })
    // Signing runs on real async crypto, so step the clock until the polling loop gives up.
    while (!settled) await vi.advanceTimersByTimeAsync(1_000)
    expect(await pending).toEqual({ ok: false, reason: 'unavailable', error: 'not confirmed in time' })
  })

  it('reports a missing or broken key without its value', async () => {
    vi.stubEnv('ORACLE_SECRET_KEY', 'Kd3NBUAdUnSecret')
    const rpc = fakeRpc({ challenge: challengeData(NOW_S - 2 * DAY_S, oracle.address) })
    const result = await sendReportDay(report(0), { rpc, now })
    expect(result).toMatchObject({ ok: false, reason: 'unavailable' })
    expect(JSON.stringify(result)).not.toContain('Kd3NBUAdUn')
    vi.unstubAllEnvs()
  })
})
